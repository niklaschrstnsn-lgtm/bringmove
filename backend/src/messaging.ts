/* SMS, Push und In-App-Benachrichtigungen */
import { config } from './config.ts';
import { all, one, run, id, now } from './db.ts';
import { notifyEmail, appUrl } from './email.ts';
import { sendWebPush } from './webpush.ts';

/* ---------- SMS ---------- */
/** Ist ein echter SMS-Dienst eingerichtet? (sonst Entwicklungs-Postausgang) */
export function smsConfigured() {
  const p = config.sms.provider;
  if (p === 'brevo') return !!config.email.brevoKey;
  if (p === 'twilio') return !!(config.twilio.sid && config.twilio.token && config.twilio.from);
  return false;
}

/** SMS senden. Rückgabe: 'sent', 'dev-outbox' oder 'error …' (wird im Postausgang protokolliert). */
export async function sendSms(to: string, body: string) {
  const live = smsConfigured();
  let status = live ? 'queued' : 'dev-outbox';
  if (live) {
    try {
      if (config.sms.provider === 'brevo') {
        // Brevo: Transaktions-SMS, Empfänger mit Ländervorwahl ohne „+“
        const res = await fetch('https://api.brevo.com/v3/transactionalSMS/sms', {
          method: 'POST',
          headers: { 'api-key': config.email.brevoKey, 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ type: 'transactional', sender: config.sms.sender, recipient: to.replace(/^\+/, ''), content: body, tag: 'bringmove' }),
        });
        status = res.ok ? 'sent' : `error ${res.status}`;
        if (!res.ok) console.error(`SMS-Versand (Brevo) fehlgeschlagen: ${res.status} ${(await res.text().catch(() => '')).slice(0, 300)}`);
      } else {
        const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${config.twilio.sid}/Messages.json`, {
          method: 'POST',
          headers: { Authorization: 'Basic ' + Buffer.from(`${config.twilio.sid}:${config.twilio.token}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ To: to, From: config.twilio.from, Body: body }),
        });
        status = res.ok ? 'sent' : `error ${res.status}`;
        if (!res.ok) console.error(`SMS-Versand (Twilio) fehlgeschlagen: ${res.status} ${(await res.text().catch(() => '')).slice(0, 300)}`);
      }
    } catch (e) { status = 'error ' + (e as Error).message; console.error('SMS-Versand fehlgeschlagen: ' + (e as Error).message); }
  } else if (config.dev && !process.env.NODE_TEST_CONTEXT) {
    console.log(`[SMS an ${to}] ${body}`);
  }
  run('INSERT INTO sms_outbox (to_phone, body, status, created_at) VALUES (?,?,?,?)', to, body, status, now());
  return status;
}

/* ---------- Expo Push ---------- */
/** Knöpfe in der Mitteilung: Kategorie je Benachrichtigungstyp (die App registriert dieselben IDs, app/src/lib/push.ts) */
export const PUSH_CATEGORY: Record<string, string> = {
  message: 'reply', new_offer: 'offer', direct_booking: 'direct', delay: 'delay', at_dropoff: 'code', new_request: 'job',
};
/** Nachricht an den Expo-Push-Dienst: Foto des Gegenstands (Android direkt, iOS mit Notification-Service-Extension) und Knöpfe */
export function pushMessage(to: string, type: string, title: string, body: string, data: { image?: string | null } & Record<string, unknown>) {
  const categoryId = PUSH_CATEGORY[type];
  const image = data.image && /^https?:\/\//.test(data.image) ? data.image : undefined;
  return {
    to, title, body, data: { ...data, type }, sound: 'default', channelId: 'default',
    ...(categoryId ? { categoryId } : {}),
    ...(image ? { richContent: { image }, mutableContent: true } : {}),
  };
}
async function sendPush(userId: string, type: string, title: string, body: string, data: { image?: string | null } & Record<string, unknown>) {
  if (!config.pushEnabled || process.env.NODE_TEST_CONTEXT) return;
  const rows = all('SELECT token, platform FROM push_tokens WHERE user_id = ?', userId) as { token: string; platform: string | null }[];
  const web = rows.filter(r => r.platform === 'webpush');
  if (web.length) void sendWebPush(web, { title, body, url: appUrl(data.link as any), image: data.image && /^https?:\/\//.test(data.image) ? data.image : undefined, tag: (data.notificationId as string) ?? undefined, important: !!data.important });
  const tokens = rows.filter(r => r.platform !== 'webpush').map(r => r.token);
  if (!tokens.length) return;
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(config.expoAccessToken ? { Authorization: `Bearer ${config.expoAccessToken}` } : {}) },
      body: JSON.stringify(tokens.map(to => pushMessage(to, type, title, body, data))),
    });
    const json: any = await res.json().catch(() => ({}));
    // ungültige Tokens entfernen
    (json.data || []).forEach((r: any, i: number) => { if (r?.details?.error === 'DeviceNotRegistered') run('DELETE FROM push_tokens WHERE token = ?', tokens[i]); });
  } catch { /* Push ist best effort */ }
}

/* ---------- Benachrichtigungen ---------- */
export type NotifyLink = { screen: string; params?: Record<string, string> };
/**
 * important = Probleme, Stornierungen, sicherheitsrelevante Schritte → immer per Push.
 * Sonst entscheidet die Einstellung „Auftrags- und Angebotsupdates“ bzw. „Zeitkritische Erinnerungen“.
 */
export function notify(userId: string, n: { type: string; title: string; body: string; link?: NotifyLink; image?: string; important?: boolean; reminder?: boolean; orderId?: string | null }) {
  const nid = id('n');
  const data = { link: n.link, image: n.image };
  run('INSERT INTO notifications (id,user_id,type,title,body,data,important,created_at) VALUES (?,?,?,?,?,?,?,?)', nid, userId, n.type, n.title, n.body, JSON.stringify(data), n.important ? 1 : 0, now());
  const u = one('SELECT settings FROM users WHERE id = ?', userId);
  const s = u ? JSON.parse(u.settings) : {};
  if (n.important || (n.reminder ? s.reminders !== false : s.updates !== false)) void sendPush(userId, n.type, n.title, n.body, { ...data, notificationId: nid, orderId: n.orderId ?? null, important: !!n.important });
  try { notifyEmail(userId, n); } catch { /* E-Mail darf eine Aktion nie scheitern lassen */ }
  return nid;
}

/* ---------- Chat ---------- */
export function postMessage(thread: string, senderId: string | null, body: string, system = false) {
  const mid = id('m');
  run('INSERT INTO messages (id,thread,sender_id,body,system,created_at) VALUES (?,?,?,?,?,?)', mid, thread, senderId, body, system ? 1 : 0, now());
  return mid;
}

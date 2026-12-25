/* Support-Assistent ohne KI (Roadmap „KI-freie Support-Hilfe“, Freigabe Eigentümer 23.12.2026).
 * Feste Regeln: Thema wählen oder kurz schreiben → Antwort mit echten Daten aus dem eigenen Auftrag bzw. Konto
 * und passenden Knöpfen in die App. Der Assistent ändert nie etwas (kein Stornieren, kein Buchen, keine Zahlung) –
 * Knöpfe öffnen nur die Seite, auf der das mit der gewohnten Rückfrage geht.
 * Übergabe an einen Mitarbeiter: jederzeit per Knopf, automatisch bei Schaden, Zahlungsproblem, Betrug, Unfall,
 * Gefahr. Die Übergabe landet als Nachricht im Support-Chat (`support:<uid>`), die Konsole zeigt Thema und Dringlichkeit
 * (Tabelle `support_handovers`). Keine Nicht-ASCII-Zeichen in Regex (Browser-Demo): Umlaute als \u00e4 usw. */
import type { FastifyInstance } from 'fastify';
import { all, one, run, id, now, tx, type Row } from './db.ts';
import { dayLabel, fail, money, str } from './domain.ts';
import { isShopAccount } from './shopaccount.ts';
import { requireAuth } from './auth.ts';
import { postMessage } from './messaging.ts';
import { throttle } from './ratelimit.ts';
import { canDrive } from './team.ts';
import { serviceCents } from './pricing.ts';
import { balance } from './payouts.ts';
import { classifyCase } from './triage.ts';
import { config } from './config.ts';
import { isDirect } from './directpay.ts';
import { pickupIssueOpen } from './issues.ts';

export type BotAction = { label: string; kind: 'open' | 'topic' | 'human'; to?: string; topic?: string; orderId?: string };
export type BotOrder = { id: string; title: string; label: string };
export type BotReply = { topic: string; text: string[]; actions: BotAction[]; orders?: BotOrder[]; handover?: boolean; urgent?: boolean; done?: boolean };
type Priority = 'urgent' | 'high' | 'normal';

/** Themen je Rolle, in der Reihenfolge der Knöpfe. `handover` = sofort an einen Mitarbeiter (mit Dringlichkeit). */
const TOPICS: Record<string, { label: string; roles: ('customer' | 'driver' | 'shop')[]; handover?: Priority }> = {
  where: { label: 'Wo ist mein Kurier?', roles: ['customer'] },
  cancel: { label: 'Auftrag stornieren', roles: ['customer'] },
  payment: { label: 'Bezahlung & Gebühren', roles: ['customer'] },
  ride: { label: 'Meine Lieferfahrt', roles: ['driver'] },
  payout: { label: 'Verdienst & Auszahlung', roles: ['driver'] },
  verification: { label: 'Prüfung meines Kontos', roles: ['driver'] },
  account: { label: 'Anmeldung & Konto', roles: ['customer', 'driver', 'shop'] },
  damage: { label: 'Schaden oder Problem bei der Übergabe', roles: ['customer', 'driver'], handover: 'high' },
  payment_problem: { label: 'Problem mit einer Zahlung', roles: ['customer', 'driver'], handover: 'high' },
  safety: { label: 'Betrug, Unfall oder Gefahr', roles: ['customer', 'driver', 'shop'], handover: 'urgent' },
  other: { label: 'Etwas anderes', roles: ['customer', 'driver', 'shop'], handover: 'normal' },
};
export const topicLabel = (t: string | null | undefined) => (t && TOPICS[t]?.label) || 'Allgemeines Anliegen';
const roleOf = (role: string): 'customer' | 'driver' | 'shop' => (role === 'driver' || role === 'shop' ? role : 'customer');
const topicsFor = (role: string) => Object.entries(TOPICS).filter(([, t]) => t.roles.includes(roleOf(role)));
const topicButtons = (role: string, skip?: string): BotAction[] => topicsFor(role).filter(([k]) => k !== skip).map(([k, t]) => ({ label: t.label, kind: 'topic', topic: k }));
const HUMAN: BotAction = { label: 'Mit einem Mitarbeiter sprechen', kind: 'human' };

/** Freitext → Thema. Gefahr zuerst, dann der Wunsch nach einem Menschen, dann die Themen (spezielle vor allgemeinen). */
const WORDS: [string, RegExp][] = [
  ['safety', /(betrug|betrogen|bedroh|polizei|gestohlen|diebstahl|unfall|verletz|gewalt|bel\u00e4stig|notfall)/i],
  ['human', /(mitarbeiter|mensch|echte[nr]? person|jemand(en)? sprechen|anruf|telefon)/i],
  ['damage', /(besch\u00e4digt|kaputt|schaden|zerkratzt|zerbrochen|fehlt|verloren|falsch geliefert|nicht angekommen)/i],
  ['payment_problem', /(doppelt|abgebucht|falsch berechnet|erstatt|geld zur\u00fcck|zahlung (ist )?fehlgeschlagen|zu viel bezahlt)/i],
  ['cancel', /(storn|absagen|zur\u00fcckziehen|abbrechen|nicht mehr brauch)/i],
  ['payout', /(auszahl|verdienst|iban|bankkonto|mein geld)/i],
  ['verification', /(pr\u00fcfung|ausweis|selfie|f\u00fchrerschein|freigabe|freigeschaltet|gewerbe)/i],
  ['where', /(wo ist|wann kommt|kommt (der|mein)|status|unterwegs|ankunft|versp\u00e4t|zu sp\u00e4t|lieferung|abholung)/i],
  ['ride', /(lieferfahrt|fahrt|navigation|abholcode|\u00fcbergabe-?pin)/i],
  ['payment', /(bezahl|zahlung|kost|preis|geb\u00fchr|rechnung|beleg|trinkgeld)/i],
  ['account', /(passwort|anmeld|login|einloggen|konto|e-?mail|handynummer|sms|code|gesperrt|l\u00f6sch)/i],
];
export function topicFromText(text: string, role: string): string | null {
  for (const [k, re] of WORDS) {
    if (!re.test(text)) continue;
    if (k === 'human') return 'human';
    if (TOPICS[k].roles.includes(roleOf(role))) return k;
    if (roleOf(role) !== 'shop' && (k === 'ride' || k === 'where')) return roleOf(role) === 'driver' ? 'ride' : 'where';
  }
  return null;
}

const ACTIVE = `('open','confirmed','at_pickup','in_transit','at_dropoff')`;
const orderLabel = (o: Row) => `${o.title} · ${o.win_date ? dayLabel(o.win_date) : ''}${o.win_slot ? `, ${o.win_slot} Uhr` : ''}`.replace(/ · $/, '');
const firstName = (uid: string | null) => (uid ? one('SELECT first_name FROM users WHERE id = ?', uid)?.first_name ?? 'Dein Kurier' : 'Dein Kurier');
function myOrders(uid: string, role: string) {
  return roleOf(role) === 'driver'
    ? all(`SELECT * FROM orders WHERE (driver_id = ? OR assigned_driver_id = ?) AND status IN ('confirmed','at_pickup','in_transit','at_dropoff') ORDER BY win_date, win_slot`, uid, uid)
    : all(`SELECT * FROM orders WHERE customer_id = ? AND status IN ${ACTIVE} ORDER BY CASE status WHEN 'open' THEN 1 ELSE 0 END, win_date, win_slot`, uid);
}
function ownOrder(uid: string, orderId: string) {
  const o = one('SELECT * FROM orders WHERE id = ?', orderId);
  if (!o || (o.customer_id !== uid && !canDrive(o, uid))) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  return o!;
}
const testNote = () => (!config.directPay && config.paymentProvider !== 'stripe' ? ['Hinweis: Zurzeit läuft alles als Testzahlung, es fließt kein echtes Geld.'] : []);

/** Stand eines Auftrags in einfachen Sätzen, für Kunde und Kurier. */
function orderState(o: Row, forDriver: boolean): { text: string[]; actions: BotAction[] } {
  const who = firstName(o.assigned_driver_id ?? o.driver_id);
  const when = o.win_date ? `${dayLabel(o.win_date)} zwischen ${o.win_slot} Uhr` : 'zum vereinbarten Termin';
  const delay = one(`SELECT new_time, status FROM delays WHERE order_id = ? AND status != 'declined' ORDER BY created_at DESC LIMIT 1`, o.id);
  const delayText = delay ? [`Der Kurier hat eine Verspätung gemeldet: neue Zeit ca. ${delay.new_time} Uhr.`] : [];
  const open = forDriver ? { label: 'Lieferfahrt öffnen', kind: 'open' as const, to: '/driver/ride' } : { label: 'Auftrag öffnen', kind: 'open' as const, to: `/customer/order/${o.id}` };
  switch (o.status) {
    case 'open': {
      const n = one(`SELECT COUNT(*) n FROM offers WHERE order_id = ? AND status = 'pending'`, o.id)!.n as number;
      return { text: [`„${o.title}“ ist noch eine offene Anfrage – es ist noch kein Kurier gebucht.`, n ? `Du hast ${n === 1 ? 'ein Angebot' : `${n} Angebote`}. Wähle eins aus, dann steht dein Kurier fest.` : 'Bisher gibt es noch keine Angebote. Sobald ein Kurier ein Angebot macht, bekommst du eine Benachrichtigung.'],
        actions: [n ? { label: 'Angebote ansehen', kind: 'open', to: `/customer/offers/${o.id}` } : open] };
    }
    case 'confirmed': return { text: [forDriver ? `Abholung von „${o.title}“: ${when}.` : `${who} holt „${o.title}“ ${when} ab.`, ...delayText], actions: [open] };
    case 'at_pickup': return { text: [forDriver ? 'Du bist am Abholort. Lass dir den Abholcode nennen.' : `${who} ist gerade am Abholort von „${o.title}“.`, ...delayText], actions: [open] };
    case 'in_transit': return { text: [forDriver ? `„${o.title}“ ist unterwegs zum Lieferort.` : `„${o.title}“ ist unterwegs zu dir. ${who} fährt gerade zum Lieferort.`, ...delayText],
      actions: forDriver ? [open] : [{ label: 'Lieferung verfolgen', kind: 'open', to: `/customer/track/${o.id}` }, open] };
    case 'at_dropoff': return { text: forDriver ? ['Du bist am Lieferort. Der Kunde nennt dir den Übergabe-Code.'] : [`${who} ist am Lieferort. Nenne bei der Übergabe deinen 4-stelligen Übergabe-Code.`],
      actions: forDriver ? [open] : [{ label: 'Übergabe-Code anzeigen', kind: 'open', to: `/customer/code/${o.id}` }, open] };
    default: return { text: [`„${o.title}“ ist abgeschlossen.`], actions: [open] };
  }
}

function cancelState(o: Row): { text: string[]; actions: BotAction[] } {
  const open = { label: 'Zum Auftrag (dort stornieren)', kind: 'open' as const, to: `/customer/order/${o.id}` };
  if (o.status === 'open') return { text: [`Deine Anfrage „${o.title}“ ist noch nicht gebucht. Du kannst sie jederzeit kostenlos zurückziehen.`], actions: [open] };
  if (o.status === 'confirmed') return { text: [`„${o.title}“ kannst du bis zur Abholung kostenlos stornieren.${isDirect(o.id) ? '' : ' Du bekommst den vollen Betrag zurück.'}`, 'Auf der Auftragsseite unten auf „Auftrag stornieren“ tippen – du wirst vorher noch einmal gefragt.'], actions: [open] };
  if (o.status === 'at_pickup' && pickupIssueOpen(o)) return { text: ['Die Abholung war nicht möglich. Du kannst jetzt kostenlos stornieren oder einen neuen Termin wählen.'], actions: [open] };
  return { text: [`„${o.title}“ wurde schon abgeholt. Ab der Abholung ist keine Stornierung mehr möglich.`, 'Gibt es ein Problem? Dann hilft dir ein Mitarbeiter persönlich weiter.'], actions: [HUMAN] };
}

/** Antwort des Assistenten. `topic` aus einem Knopf, `text` aus dem Eingabefeld, `orderId` nach der Auftragswahl. */
export function botReply(uid: string, role: string, input: { topic?: string; text?: string; orderId?: string }): BotReply {
  const u = one('SELECT first_name FROM users WHERE id = ?', uid);
  let topic = input.topic ?? '';
  if (!topic && input.text) {
    const t = topicFromText(input.text, role);
    if (!t) return { topic: 'unknown', text: ['Dazu habe ich leider keine passende Antwort.', 'Wähle ein Thema – oder sprich direkt mit einem Mitarbeiter.'], actions: [...topicButtons(role), HUMAN] };
    if (t === 'human') return { topic: 'other', text: ['Gern verbinde ich dich mit einem Mitarbeiter.', 'Schreib kurz, worum es geht – unser Team antwortet dir im Support-Chat.'], actions: [], handover: true };
    topic = t;
  }
  if (topic === 'start') return { topic, text: [`Hallo${u?.first_name ? ` ${u.first_name}` : ''}! Ich bin der BringMove-Assistent.`, 'Wobei kann ich dir helfen? Wähle ein Thema oder schreib kurz dein Anliegen.'], actions: topicButtons(role) };
  const def = TOPICS[topic];
  if (!def || !def.roles.includes(roleOf(role))) fail(400, 'topic', 'Dieses Thema gibt es nicht.');
  if (def.handover) {
    const intro: Record<string, string[]> = {
      damage: ['Das tut mir leid! Ein Schaden oder ein Problem bei der Übergabe klärt bei uns immer ein Mitarbeiter persönlich.', 'Schreib kurz, was passiert ist. Fotos kannst du danach im Support-Chat oder über „Problem melden“ am Auftrag schicken.'],
      payment_problem: ['Probleme mit einer Zahlung klärt bei uns immer ein Mitarbeiter persönlich.', 'Schreib kurz, was nicht stimmt – zum Beispiel welcher Betrag und wann.'],
      safety: ['Bei Gefahr bitte sofort die 110 (Polizei) oder 112 (Notruf) wählen.', 'Ich gebe dein Anliegen sofort und als dringend an unser Team weiter. Schreib kurz, was passiert ist.'],
      other: ['Gern verbinde ich dich mit einem Mitarbeiter.', 'Schreib kurz, worum es geht – unser Team antwortet dir im Support-Chat.'],
    };
    return { topic, text: intro[topic], actions: [], handover: true, urgent: def.handover === 'urgent' };
  }

  // Themen mit Auftrag: erst den Auftrag wählen, wenn es mehrere gibt
  if (['where', 'cancel', 'ride'].includes(topic)) {
    const orders = myOrders(uid, role);
    if (input.orderId) {
      const o = ownOrder(uid, input.orderId);
      const r = topic === 'cancel' ? cancelState(o) : orderState(o, roleOf(role) === 'driver');
      return { topic, ...r, done: true };
    }
    if (!orders.length) return { topic, done: true,
      text: roleOf(role) === 'driver' ? ['Du hast gerade keine gebuchte Lieferfahrt.', 'Neue Aufträge findest du unter „Aufträge“, sobald du online bist.'] : ['Du hast gerade keinen laufenden Auftrag.', 'Frühere Aufträge findest du unter „Aufträge“ → „Vergangen“.'],
      actions: [roleOf(role) === 'driver' ? { label: 'Aufträge ansehen', kind: 'open', to: '/driver/orders' } : { label: 'Transport anfragen', kind: 'open', to: '/customer/request' }] };
    if (orders.length === 1) { const r = topic === 'cancel' ? cancelState(orders[0]) : orderState(orders[0], roleOf(role) === 'driver'); return { topic, ...r, done: true }; }
    return { topic, text: ['Um welchen Auftrag geht es?'], actions: [], orders: orders.slice(0, 6).map(o => ({ id: o.id, title: o.title, label: orderLabel(o) })) };
  }
  if (topic === 'payment' && config.directPay) return { topic, done: true, text: [
    'BringMove kostet dich nichts. Du zahlst nur den Lieferpreis, und zwar direkt an den Kurier.',
    'Bezahlt wird bei der Übergabe. Wie der Kurier bezahlt werden kann, zum Beispiel bar, steht beim Angebot und im Auftrag. Gib ihm danach deinen Übergabe-Code.',
    'Zahle nichts im Voraus. BringMove nimmt kein Geld an und kann deshalb auch nichts erstatten.'],
    actions: [{ label: 'Meine Aufträge', kind: 'open', to: '/customer/orders' }, { label: 'Problem mit einer Zahlung', kind: 'topic', topic: 'payment_problem' }] };
  if (topic === 'payment') return { topic, done: true, text: [
    `So bezahlst du: Beim Buchen zahlst du den Lieferpreis des Kuriers plus ${money(serviceCents())} Servicegebühr – alles in einer Zahlung über BringMove.`,
    'Der Kurier bekommt sein Geld erst, wenn du die Übergabe mit deinem Übergabe-Code bestätigt hast. Stornierst du vor der Abholung, bekommst du den vollen Betrag zurück.',
    'Belege findest du am abgeschlossenen Auftrag.', ...testNote()],
    actions: [{ label: 'Meine Aufträge', kind: 'open', to: '/customer/orders' }, { label: 'Problem mit einer Zahlung', kind: 'topic', topic: 'payment_problem' }] };
  if (topic === 'payout' && config.directPay) return { topic, done: true, text: [
    'Der Kunde bezahlt dich direkt bei der Übergabe. Du bekommst den ganzen Lieferpreis, BringMove zieht nichts ab.',
    'Lass dir das Geld geben, bevor du den Übergabe-Code eingibst. Womit Kunden dich bezahlen können, stellst du unter „Verdienst“ ein.'],
    actions: [{ label: 'Verdienst öffnen', kind: 'open', to: '/driver/earnings' }, { label: 'Problem mit einer Zahlung', kind: 'topic', topic: 'payment_problem' }] };
  if (topic === 'payout') {
    const b = balance(uid);
    return { topic, done: true, text: [
      `Dein Verdienst, der jetzt ausgezahlt werden kann: ${money(b.available)}.`,
      ...(b.held > 0 ? [`${money(b.held)} sind noch zurückgehalten, weil zu diesen Fahrten ein Fall offen ist.`] : []),
      'Dein Verdienst wird freigegeben, sobald die Übergabe mit dem Übergabe-Code bestätigt ist. Die Auszahlung beantragst du unter „Verdienst“.', ...testNote()],
      actions: [{ label: 'Verdienst öffnen', kind: 'open', to: '/driver/earnings' }, { label: 'Problem mit einer Zahlung', kind: 'topic', topic: 'payment_problem' }] };
  }
  if (topic === 'verification') {
    const d = one('SELECT verification, reject_reason FROM drivers WHERE user_id = ?', uid);
    const v = d?.verification ?? 'incomplete';
    const text = v === 'verified' ? ['Dein Konto ist geprüft und freigeschaltet. Du kannst Aufträge annehmen.']
      : v === 'pending' ? ['Deine Unterlagen sind eingereicht und werden gerade von unserem Team geprüft. Du bekommst eine Benachrichtigung, sobald die Prüfung fertig ist.']
      : v === 'rejected' ? ['Deine Prüfung wurde leider nicht freigegeben.', ...(d?.reject_reason ? [`Grund: ${d.reject_reason}`] : []), 'Du kannst deine Unterlagen korrigieren und neu einreichen.']
      : ['Deine Anmeldung als Kurier ist noch nicht vollständig. Geprüft werden Ausweis und Selfie, mit Auto auch das Fahrzeug.'];
    return { topic, done: true, text, actions: v === 'verified' ? [{ label: 'Profil öffnen', kind: 'open', to: '/driver/profile' }] : [{ label: v === 'pending' ? 'Stand ansehen' : 'Anmeldung fortsetzen', kind: 'open', to: '/driver/onboarding' }] };
  }
  // account
  return { topic, done: true, text: [
    'Passwort vergessen? Über „Passwort vergessen?“ bekommst du einen Link per E-Mail.',
    'E-Mail oder Handynummer bestätigen, Passwort ändern und deine Daten findest du im Profil.'],
    actions: [{ label: 'Passwort vergessen', kind: 'open', to: '/forgot' }, { label: 'Passwort ändern', kind: 'open', to: '/password' }, { label: 'Datenschutz & meine Daten', kind: 'open', to: '/privacy' }] };
}

/** Übergabe an einen Mitarbeiter: Nachricht in den Support-Chat + Eintrag mit Thema und Dringlichkeit für die Konsole. */
export function handover(uid: string, role: string, b: { topic?: string; orderId?: string; note?: string; steps?: unknown }) {
  const topic = b.topic && TOPICS[b.topic]?.roles.includes(roleOf(role)) ? b.topic : 'other';
  const o = b.orderId ? ownOrder(uid, b.orderId) : null;
  const note = b.note ? str(b as any, 'note', { max: 1000 }) : '';
  throttle('handover:' + uid, 5, 60 * 60_000, 'Du hast schon mehrere Anfragen an unser Team geschickt. Wir melden uns im Support-Chat bei dir.');
  const steps = (Array.isArray(b.steps) ? b.steps : []).filter(s => typeof s === 'string').slice(-8).map(s => String(s).slice(0, 80));
  const order: Priority[] = ['normal', 'high', 'urgent'];
  const base = TOPICS[topic].handover ?? 'normal', tri = note ? classifyCase(topicLabel(topic), note).priority : 'normal';
  const priority = order[Math.max(order.indexOf(base), order.indexOf(tri))];
  const lines = [`Ich möchte mit einem Mitarbeiter sprechen.`, `Thema: ${topicLabel(topic)}`, ...(o ? [`Auftrag: ${o.title} (${o.id})`] : []), ...(note ? [`Nachricht: ${note}`] : []), ...(steps.length ? [`Beim Assistenten angesehen: ${steps.join(', ')}`] : [])];
  const thread = `support:${uid}`;
  tx(() => {
    run('UPDATE support_handovers SET answered_at = ? WHERE user_id = ? AND answered_at IS NULL', now(), uid); // ältere offene Übergabe ersetzt
    run('INSERT INTO support_handovers (id, user_id, topic, order_id, priority, created_at) VALUES (?,?,?,?,?,?)', id('ho'), uid, topic, o?.id ?? null, priority, now());
    postMessage(thread, uid, lines.join('\n'));
    postMessage(thread, null, priority === 'urgent' ? 'Dein Anliegen ist als dringend an unser Team weitergegeben. Bei Gefahr bitte sofort 110 oder 112 wählen.' : 'Dein Anliegen ist an unser Team weitergegeben. Ein Mitarbeiter antwortet dir hier im Chat.', true);
  });
  return { thread, priority };
}

/** Offene Übergabe eines Nutzers für die Konsole (null = keine oder schon beantwortet) */
export function openHandover(uid: string) {
  const h = one('SELECT * FROM support_handovers WHERE user_id = ? AND answered_at IS NULL ORDER BY created_at DESC LIMIT 1', uid);
  return h ? { topic: h.topic, topicLabel: topicLabel(h.topic), priority: h.priority as Priority, orderId: h.order_id, at: h.created_at } : null;
}
/** Ein Mitarbeiter hat im Support-Chat geantwortet → Übergabe ist angenommen */
export const answerHandover = (uid: string) => run('UPDATE support_handovers SET answered_at = ? WHERE user_id = ? AND answered_at IS NULL', now(), uid);
export const handoversOf = (uid: string) => all('SELECT topic, order_id, priority, created_at, answered_at FROM support_handovers WHERE user_id = ? ORDER BY created_at', uid);

export function registerSupportBotRoutes(app: FastifyInstance) {
  app.post('/api/support/assistant', async req => {
    const a = requireAuth(req); const b = (req.body ?? {}) as Record<string, any>;
    throttle('assistant:' + a.userId, 120, 60 * 60_000, 'Bitte warte einen Moment und versuche es dann erneut.');
    const text = typeof b.text === 'string' ? b.text.trim().slice(0, 500) : '';
    return botReply(a.userId, isShopAccount(a.userId) ? 'shop' : a.role, { topic: typeof b.topic === 'string' ? b.topic : text ? undefined : 'start', text, orderId: typeof b.orderId === 'string' ? b.orderId : undefined });
  });
  app.post('/api/support/handover', async req => {
    const a = requireAuth(req);
    return handover(a.userId, isShopAccount(a.userId) ? 'shop' : a.role, (req.body ?? {}) as Record<string, any>);
  });
}

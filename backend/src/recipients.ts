/* Lieferungen von Geschäften an Kunden (Stufe 1, Freigabe Eigentümer 22.12.2026)
 *
 *  - Nur freigegebene Händlerkonten (business.ts) können beim Anlegen einen Empfänger angeben: Name und E-Mail.
 *    Telefon wird bewusst nicht erfasst – es gibt keine SMS an Empfänger (Datenminimierung).
 *  - Der Empfänger braucht kein Konto. Sobald die Lieferung gebucht ist, bekommt er eine E-Mail mit Übergabe-Code und einem
 *    Link zur Sendungsverfolgung (ohne Anmeldung, nur mit dem geheimen Link). Bei Zustellung und Stornierung folgt je eine kurze E-Mail.
 *  - Der Kurier sieht den Namen des Empfängers erst nach bestätigter Zahlung und Abholung (wie die genaue Lieferadresse), nie die E-Mail.
 *  - Die Verfolgungsseite zeigt nur Geschäft, Gegenstand, Status, Zeitfenster, Stadtteil und den Vornamen des Kuriers.
 *  Rechtliches (Datenschutzerklärung zur Weitergabe von Empfängerdaten, Bedingungen für Geschäftskunden) klärt der Eigentümer.
 *
 * Gespeichert in der eigenen Tabelle order_recipients (Migration 2026-12-22-06): keine Zeile = normale Lieferung.
 */
import type { FastifyInstance } from 'fastify';
import { randomBytes } from 'node:crypto';
import { one, run, now, type Row } from './db.ts';
import { fail, isEmail, dayLabel } from './domain.ts';
import { config } from './config.ts';
import { isApprovedBusiness, businessPublic } from './business.ts';
import { sendSafe, type Mail } from './email.ts';
import { throttle } from './ratelimit.ts';

const STATUS: Record<string, string> = { open: 'Kurier wird gesucht', confirmed: 'Kurier gebucht', at_pickup: 'Kurier holt die Ware ab', in_transit: 'Unterwegs zu dir', at_dropoff: 'Kurier ist da', delivered: 'Zugestellt', cancelled: 'Storniert', expired: 'Nicht zustande gekommen' };

/** Empfänger aus der Anfrage lesen und prüfen; null = keine Lieferung an einen Kunden */
export function recipientFrom(b: Record<string, any>, uid: string, direct: boolean) {
  const r = b.recipient;
  if (r === undefined || r === null || r === false) return null;
  if (!isApprovedBusiness(uid)) fail(403, 'recipient_business', 'Lieferungen an Kunden sind für freigegebene Händlerkonten möglich.');
  if (direct) fail(400, 'recipient_direct', 'Lieferungen an Kunden gehen vorerst nur als normale Anfrage.');
  const name = String(r?.name ?? '').trim().replace(/\s+/g, ' ');
  const email = String(r?.email ?? '').trim().toLowerCase();
  if (name.length < 2 || name.length > 80) fail(400, 'recipient_name', 'Bitte gib den Namen des Empfängers an.');
  if (!isEmail(email) || email.length > 120) fail(400, 'recipient_email', 'Bitte gib eine gültige E-Mail-Adresse des Empfängers an.');
  return { name, email };
}
export function saveRecipient(orderId: string, r: { name: string; email: string }) {
  run('INSERT INTO order_recipients (order_id, name, email, token, created_at) VALUES (?,?,?,?,?)', orderId, r.name, r.email, randomBytes(18).toString('base64url'), now());
}
export const recipientOf = (orderId: string): Row | undefined => one('SELECT * FROM order_recipients WHERE order_id = ?', orderId);
export const trackUrl = (token: string) => `${config.publicUrl}/sendung/${token}`;

/** Für das Geschäft (Auftraggeber), die Konsole und die Datenauskunft */
export function recipientOut(orderId: string) {
  const r = recipientOf(orderId);
  return r ? { name: r.name, email: r.email, notifiedAt: r.notified_at ?? null } : null;
}
/** Für den Kurier: nur der Name, und erst wenn er die Lieferadresse sieht */
export function recipientForDriver(orderId: string) {
  const r = recipientOf(orderId);
  return r ? { name: r.name } : null;
}

/* ---------- E-Mails an den Empfänger ---------- */
function shopName(o: Row) { return businessPublic(o.customer_id)?.name ?? 'Ein Geschäft'; }
function mailFor(o: Row, r: Row, what: 'confirmed' | 'delivered' | 'cancelled'): Mail {
  return { ...mailBody(o, r, what), footer: `Du erhältst diese E-Mail, weil ${shopName(o)} dich als Empfänger einer Lieferung angegeben hat.` };
}
function mailBody(o: Row, r: Row, what: 'confirmed' | 'delivered' | 'cancelled'): Mail {
  const shop = shopName(o);
  const track = { label: 'Lieferung verfolgen', url: trackUrl(r.token) };
  if (what === 'delivered') return { subject: `Zugestellt: ${o.title}`, name: r.name.split(' ')[0], heading: 'Deine Lieferung ist angekommen', kicker: `Lieferung von ${shop}`, tone: 'green', icon: '✓',
    lines: [`„${o.title}“ von ${shop} wurde zugestellt.`, `Bei Fragen zur Ware wende dich bitte direkt an ${shop}.`], help: false };
  if (what === 'cancelled') return { subject: `Lieferung storniert: ${o.title}`, name: r.name.split(' ')[0], heading: 'Die Lieferung wurde storniert', kicker: `Lieferung von ${shop}`, tone: 'orange', icon: '!',
    lines: [`Die Lieferung von „${o.title}“ durch BringMove findet nicht statt.`, `Bitte wende dich an ${shop}, um einen neuen Termin zu vereinbaren.`], help: false };
  return {
    subject: `${shop} liefert dir „${o.title}“`, name: r.name.split(' ')[0], preheader: `Übergabe-Code und Sendungsverfolgung`,
    heading: 'Deine Lieferung ist gebucht', kicker: `Lieferung von ${shop}`, tone: 'blue', icon: '🚚',
    lines: [`${shop} lässt dir „${o.title}“ über BringMove liefern. Ein geprüfter Kurier bringt die Ware im angegebenen Zeitfenster.`],
    details: [['Gegenstand', o.title], ['Zeitfenster', `${dayLabel(o.win_date)}, ${o.win_slot} Uhr`], ['Übergabe-Code', String(o.delivery_code)]],
    note: { tone: 'warn', text: 'Gib den Übergabe-Code erst an den Kurier weiter, wenn du die Ware erhalten und angesehen hast. Mit dem Code bestätigst du die Übergabe.' },
    button: track,
    after: [`Fragen zur Ware klärst du bitte mit ${shop}.`],
    help: false,
  };
}
/** Wird in orders.ts bei Buchung, Zustellung und Stornierung aufgerufen (orderListeners) */
export function onRecipientOrderEvent(o: Row, what: string) {
  if (what !== 'confirmed' && what !== 'delivered' && what !== 'cancelled') return;
  const r = recipientOf(o.id);
  if (!r) return;
  if (what === 'cancelled' && !r.notified_at) return; // nie informiert → keine Storno-Mail
  if (what === 'confirmed') run('UPDATE order_recipients SET notified_at = ? WHERE order_id = ?', now(), o.id);
  void sendSafe(r.email, 'event', mailFor(o, r, what));
}

/* ---------- Sendungsverfolgung ohne Anmeldung ---------- */
export function trackingFor(token: string) {
  const r = typeof token === 'string' && token.length >= 20 ? one('SELECT * FROM order_recipients WHERE token = ?', token) : undefined;
  if (!r) fail(404, 'not_found', 'Diese Lieferung wurde nicht gefunden.');
  const o = one('SELECT * FROM orders WHERE id = ?', r!.order_id)!;
  const driver = o.driver_id ? one('SELECT first_name FROM users WHERE id = ?', o.assigned_driver_id ?? o.driver_id) : null;
  return {
    shop: shopName(o), title: o.title, status: o.status, statusLabel: STATUS[o.status] ?? o.status,
    window: `${dayLabel(o.win_date)}, ${o.win_slot} Uhr`, district: o.drop_district,
    courier: driver?.first_name && ['confirmed', 'at_pickup', 'in_transit', 'at_dropoff', 'delivered'].includes(o.status) ? driver.first_name : null,
  };
}
const esc = (s: string) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
function trackingPage(t: ReturnType<typeof trackingFor> | null) {
  const body = t ? `<p class="k">Lieferung von ${esc(t.shop)}</p><h1>${esc(t.title)}</h1>
<div class="s ${t.status === 'delivered' ? 'ok' : t.status === 'cancelled' || t.status === 'expired' ? 'no' : ''}">${esc(t.statusLabel)}</div>
<dl><dt>Zeitfenster</dt><dd>${esc(t.window)}</dd><dt>Lieferung nach</dt><dd>${esc(t.district)}</dd>${t.courier ? `<dt>Kurier</dt><dd>${esc(t.courier)}</dd>` : ''}</dl>
<p class="m">Den Übergabe-Code findest du in der E-Mail. Gib ihn erst weiter, wenn du die Ware erhalten hast. Fragen zur Ware klärst du bitte mit ${esc(t.shop)}.</p>`
    : `<h1>Lieferung nicht gefunden</h1><p class="m">Bitte prüfe den Link aus deiner E-Mail.</p>`;
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<title>Sendungsverfolgung · BringMove</title><style>body{margin:0;background:#F2F5FB;font:16px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Inter,Helvetica,Arial,sans-serif;color:#1B2443}
main{max-width:520px;margin:0 auto;padding:28px 20px}.c{background:#fff;border:1px solid #E3E8F3;border-radius:18px;padding:24px}.b{font-weight:800;color:#1353D4;font-size:20px;margin-bottom:18px}
.k{margin:0;color:#4F5B7D;font-size:14px}h1{margin:4px 0 14px;color:#0A1E5C;font-size:24px}.s{display:inline-block;background:#E8EFFE;color:#1353D4;font-weight:700;border-radius:999px;padding:6px 14px}
.s.ok{background:#E3F6EC;color:#0E7A43}.s.no{background:#FDE8E7;color:#B42318}dl{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;margin:20px 0}dt{color:#4F5B7D}dd{margin:0;font-weight:600}.m{color:#4F5B7D;font-size:14px}</style></head>
<body><main><div class="b">BringMove</div><div class="c">${body}</div></main></body></html>`;
}
export function registerRecipientRoutes(app: FastifyInstance) {
  app.get('/api/sendung/:token', async req => { throttle(`track:${req.ip}`, 60, 60_000); return trackingFor((req.params as any).token); });
  app.get('/sendung/:token', async (req, reply) => {
    let t: ReturnType<typeof trackingFor> | null = null;
    try { throttle(`track:${req.ip}`, 60, 60_000); t = trackingFor((req.params as any).token); } catch { t = null; }
    reply.header('cache-control', 'no-store').header('x-robots-tag', 'noindex').type('text/html; charset=utf-8').status(t ? 200 : 404);
    return trackingPage(t);
  });
}

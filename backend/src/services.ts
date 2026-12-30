/* Helfer & Handwerker (Freigabe Eigentümer 29.12.2026, docs/HELFER.md): Möbelaufbau, Tragehilfe und Gartenhilfe.
 *  - Kunde beschreibt die Arbeit, Anbieter nennen einen festen Preis, der Kunde wählt. Danach sehen beide Adresse und Handynummer.
 *  - Anbieter ist ein geprüftes Kurierkonto (Ausweis und Selfie) mit eigener Bestätigung (CONFIRMATIONS.services in trade.ts). Kein Teamfahrer.
 *  - Keine Arbeiten, für die man eine Zulassung oder einen Meister braucht (Strom, Gas, Wasser, Dach, Bäume fällen): workProblem. Die Liste ist vor dem Einschalten fachlich zu prüfen.
 *  - Bezahlt wird direkt an den Helfer, BringMove nimmt nichts. Mit PAYMENT_MODE=platform ist der Bereich zu, weil es dafür noch keine Zahlung gibt.
 *  - Vertrag nur zwischen Kunde und Helfer. Ohne Gewerbe zählt der Verdienst in dieselbe Jahresgrenze wie Lieferfahrten (privatelimit.ts).
 *  - Fertig, wenn der Kunde bestätigt oder DONE_DAYS nach „Arbeit ist fertig“. Adresse, Text und Fotos verschwinden KEEP_DAYS nach dem Ende.
 *  - Live aus, bis der Inhaber den Schalter „Helfer & Handwerker“ in der Konsole einschaltet (config.services). */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { config } from './config.ts';
import { all, one, run, tx, id, now, type Row } from './db.ts';
import { SLOTS, berlinDate, addDays, dayLabelLong, fail, km, money, num, place, servicedDistrict, shortName, slotAvailable, slotEnd, street, str } from './domain.ts';
import { requireAuth, type Auth } from './auth.ts';
import { throttle } from './ratelimit.ts';
import { notify, postMessage } from './messaging.ts';
import { assertNoContact } from './contact.ts';
import { requireTerms, requireVerifiedContact } from './terms.ts';
import { assertPrivateAccount, phoneOf } from './shopaccount.ts';
import { assertCanWork, driverPublic, slotTaken, uploadUrl } from './orders.ts';
import { employerOf } from './team.ts';
import { dropPhoto } from './groups.ts';
import { blockedWith } from './people.ts';
import { afterPrivateBooking, assertPrivateLimit, limitAllows } from './privatelimit.ts';
import { refreshProvider } from './psttg.ts';
import { courierStatus, recordConfirmations, CONFIRMATIONS } from './trade.ts';
import { isReportReason, reportLabel } from './moderation.ts';
import { audit, requireStaff } from './staff.ts';

const DAY = 86400_000;
export const MAX_PHOTOS = 5, MAX_OPEN = 5, DONE_DAYS = 3, KEEP_DAYS = 180, AHEAD_DAYS = 14;
export const KINDS = { assembly: 'Möbelaufbau', carry: 'Tragehilfe', garden: 'Gartenhilfe' } as const;
export type Kind = keyof typeof KINDS;
const isKind = (k: unknown): k is Kind => typeof k === 'string' && Object.hasOwn(KINDS, k);
export const servicesLive = () => config.services && config.directPay;
const B = (req: FastifyRequest) => (req.body ?? {}) as Record<string, any>;
const P = (req: FastifyRequest) => req.params as Record<string, string>;
const nameOf = (uid: string) => { const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid); return u ? shortName(u.first_name, u.last_name) : '–'; };

/* ---------- Arbeiten, die nicht gehen ---------- */
const plain = (t: string) => t.toLowerCase().replace(/\u00e4/g, 'ae').replace(/\u00f6/g, 'oe').replace(/\u00fc/g, 'ue').replace(/\u00df/g, 'ss');
const DO = '(?:an(?:zu)?schl[iu]e?s|schliess|angeschloss|install|montier|einbau|reparier|verleg|austausch|abklemm|anklemm|entlueft|abdicht)';
const RISKY = '(?:strom|elektr|steckdose|sicherung|leitung|lampe|leuchte|herd|kochfeld|backofen|therme|boiler|heizung|gas\\b|wasser|waschmaschine|spuelmaschine|waschbecken|spuele|toilette|wc\\b|armatur)';
const FORBIDDEN: [RegExp, string][] = [
  [new RegExp(`${RISKY}[a-z]*\\b.{0,30}\\b[a-z]*${DO}|${DO}[a-z]*\\b.{0,30}\\b[a-z]*${RISKY}|elektro(?:installation|arbeit|anschluss|leitung)|(?:strom|gas|wasser|starkstrom)(?:anschluss|leitung)|sicherungskasten`), 'Arbeiten an Strom, Gas und Wasser'],
  [/\bdach(?:decker|decken|arbeit|reparatur|rinne|ziegel)|\basbest|tragende[rn]? wand|wanddurchbruch|schornstein/, 'Arbeiten am Dach und an tragenden Teilen'],
  [/(?:baum|baeume|tanne|birke|fichte)[a-z]*\b.{0,25}\b(?:faell|absaeg|umsaeg)|\b(?:baumfaell|kettensaege|motorsaege)/, 'Bäume fällen'],
];
/** Warum geht diese Arbeit nicht? null = in Ordnung. „kein Strom“, „ohne Anschluss“ sind Hinweise, keine Aufträge */
export function workProblem(text: string): string | null {
  const t = plain(text).replace(/\b(?:aufbau|montage)?anleitung(?:en)?\b|\banschliessend\b/g, ' ').split(/[.!?\n;]/)
    .map(s => s.split(',').filter(c => !/\b(?:kein|keine|keinen|nicht|ohne|schon|bereits)\b/.test(c)).join(' '));
  const hit = FORBIDDEN.find(([re]) => t.some(s => re.test(s)));
  return hit ? `${hit[1]} vermitteln wir nicht. Dafür brauchst du einen zugelassenen Fachbetrieb.` : null;
}
function cleanText(text: string, where: string) { assertNoContact(text, where); const p = workProblem(text); if (p) fail(400, 'work_forbidden', p); return text; }

/* ---------- Anbieter ---------- */
const profileOf = (uid: string) => one('SELECT * FROM service_providers WHERE user_id = ?', uid);
const skillsOf = (p?: Row | null): Kind[] => (p ? (JSON.parse(p.skills) as string[]).filter(isKind) : []);
/** Sterne und fertige Arbeiten nur aus diesem Bereich, die Lieferfahrten stehen daneben */
function helperCard(uid: string) {
  const d = driverPublic(uid)!, p = profileOf(uid), r = one('SELECT AVG(stars) a, COUNT(*) n FROM service_ratings WHERE provider_id = ?', uid)!;
  return { id: uid, name: d.name, company: d.company, initials: d.initials, avatarUrl: d.avatarUrl, memberSince: d.memberSince, about: (p?.about ?? '') as string, payMethods: d.payMethods,
    rating: r.n ? Math.round(r.a * 10) / 10 : null, ratingCount: r.n as number, done: one(`SELECT COUNT(*) n FROM service_jobs WHERE provider_id = ? AND status = 'done'`, uid)!.n as number, rides: d.rides };
}
function requireProvider(a: Auth): Row {
  if (a.role !== 'driver') fail(403, 'provider_only', 'Angebote geben nur geprüfte Kurierkonten ab.');
  if (employerOf(a.userId)) fail(403, 'employee', 'Angebote gibt dein Unternehmen ab.');
  assertCanWork(a.userId, false);
  return one('SELECT * FROM drivers WHERE user_id = ?', a.userId)!;
}
/** Luftlinie vom eigenen Einsatzgebiet; ohne PLZ keine Einschränkung */
function awayKm(d: Row, zip: string): number | null { const a = place(d.base_zip), b = place(zip); return a && b ? Math.round(km(a, b) * 10) / 10 : null; }
const near = (d: Row, zip: string) => { const x = awayKm(d, zip); return x == null || x <= (d.radius_km ?? 10); };

/* ---------- Ausgabe ---------- */
const photosOf = (jid: string) => all('SELECT p.upload_id id, u.file FROM service_photos p JOIN uploads u ON u.id = p.upload_id WHERE p.job_id = ? ORDER BY p.position', jid);
const jobOf = (jid: string): Row => one('SELECT * FROM service_jobs WHERE id = ?', jid) ?? fail(404, 'not_found', 'Diese Anfrage gibt es nicht mehr.')!;
const base = (j: Row) => ({ id: j.id as string, kind: j.kind as Kind, kindLabel: KINDS[j.kind as Kind], title: j.title as string, details: j.details as string, people: j.people as number, zip: j.zip as string, place: place(j.zip)?.name ?? j.zip as string,
  date: j.day as string, slot: j.slot as string, when: `${dayLabelLong(j.day)}, ${j.slot} Uhr`, status: j.status as string, createdAt: j.created_at as number, photos: photosOf(j.id).map(p => uploadUrl(p.file)).filter(Boolean) as string[] });
const threadOf = (jid: string, provider: string) => `service:${jid}:${provider}`;
const offerOut = (f: Row) => ({ id: f.id as string, price: f.price_cents / 100, note: f.note as string, status: f.status as string, at: f.created_at as number });
const contactFor = (uid: string) => { const u = one('SELECT * FROM users WHERE id = ?', uid)!; return { name: nameOf(uid), phone: u.deleted_at ? null : phoneOf(u) }; };
const ratingOf = (jid: string) => { const r = one('SELECT stars, comment FROM service_ratings WHERE job_id = ?', jid); return r ? { stars: r.stars as number, comment: r.comment as string } : null; };
const after = (j: Row) => ({ price: j.price_cents != null ? j.price_cents / 100 : null, finishedAt: j.finished_at as number | null, autoDoneAt: j.status === 'booked' && j.finished_at ? j.finished_at + DONE_DAYS * DAY : null, cancelledBy: j.cancelled_by as string | null, reason: j.cancel_reason as string | null, rating: ratingOf(j.id) });

function customerView(j: Row) {
  const open = j.status === 'open';
  return { ...base(j), ...after(j), role: 'customer' as const, street: j.street as string, mine: true,
    offers: open ? all(`SELECT * FROM service_offers WHERE job_id = ? AND status = 'pending' ORDER BY price_cents, created_at`, j.id).filter(f => !blockedWith(j.customer_id).has(f.provider_id)).map(f => ({ ...offerOut(f), helper: helperCard(f.provider_id), thread: threadOf(j.id, f.provider_id) })) : [],
    helper: j.provider_id ? { ...helperCard(j.provider_id), ...(['booked', 'done'].includes(j.status) ? { phone: contactFor(j.provider_id).phone } : {}) } : null, thread: j.provider_id ? threadOf(j.id, j.provider_id) : null };
}
function providerView(j: Row, uid: string, d: Row) {
  const mine = j.provider_id === uid, f = one('SELECT * FROM service_offers WHERE job_id = ? AND provider_id = ?', j.id, uid), booked = mine && ['booked', 'done'].includes(j.status);
  return { ...base(j), ...(mine ? after(j) : {}), status: mine || j.status === 'open' ? j.status as string : 'gone', role: 'driver' as const, km: awayKm(d, j.zip), booked: mine,
    customer: { name: nameOf(j.customer_id), ...(booked ? { phone: contactFor(j.customer_id).phone } : {}) }, street: booked ? j.street as string : null,
    myOffer: f ? offerOut(f) : null, thread: f && f.status !== 'withdrawn' ? threadOf(j.id, uid) : null };
}

/* ---------- Chat: service:<Anfrage>:<Helfer>, ab dem ersten Angebot ---------- */
export function serviceThreadAccess(uid: string, thread: string): { other: string; job: Row; released: boolean; canWrite: boolean } | null {
  const m = thread.match(/^service:([\w-]+):([\w-]+)$/); if (!m) return null;
  const j = one('SELECT * FROM service_jobs WHERE id = ?', m[1]), f = j && one('SELECT status FROM service_offers WHERE job_id = ? AND provider_id = ?', m[1], m[2]);
  if (!j || !f || (uid !== j.customer_id && uid !== m[2])) return null;
  const mine = j.provider_id === m[2];
  return { other: uid === m[2] ? j.customer_id : m[2]!, job: j, released: mine && j.status === 'booked', canWrite: mine ? j.status === 'booked' : j.status === 'open' && f.status === 'pending' };
}
export const serviceThreadsOf = (uid: string) => all(`SELECT f.job_id, f.provider_id, j.customer_id, j.title FROM service_offers f JOIN service_jobs j ON j.id = f.job_id WHERE f.provider_id = ? OR j.customer_id = ? ORDER BY f.created_at DESC LIMIT 200`, uid, uid).map(r => {
  const thread = threadOf(r.job_id, r.provider_id), other = (r.customer_id === uid ? r.provider_id : r.customer_id) as string;
  return { thread, orderId: null as any, title: nameOf(other), subtitle: r.title as string, image: null, canWrite: serviceThreadAccess(uid, thread)!.canWrite, other: { id: other, photo: null as string | null } };
});

/* ---------- Ablauf ---------- */
const link = (jid: string) => ({ screen: 'services/job', params: { id: jid } });
function tellHelpers(j: Row, except?: string) {
  for (const p of all(`SELECT p.user_id, p.skills, d.base_zip, d.radius_km FROM service_providers p JOIN drivers d ON d.user_id = p.user_id JOIN users u ON u.id = p.user_id
      WHERE p.active = 1 AND d.verification = 'verified' AND u.deleted_at IS NULL AND u.blocked_at IS NULL`)) {
    if (p.user_id === except || p.user_id === j.customer_id || !skillsOf(p).includes(j.kind) || !near(p, j.zip) || blockedWith(j.customer_id).has(p.user_id)) continue;
    notify(p.user_id, { type: 'service_request', title: `Neue Anfrage: ${KINDS[j.kind as Kind]}`, body: `„${j.title}“ in ${place(j.zip)?.name ?? j.zip}, ${dayLabelLong(j.day)}.`, link: link(j.id) });
  }
}
function finish(j: Row, auto = false) {
  tx(() => { run(`UPDATE service_jobs SET status = 'done', done_at = ?, finished_at = COALESCE(finished_at, ?) WHERE id = ?`, now(), now(), j.id); refreshProvider(j.provider_id); });
  notify(j.provider_id, { type: 'service_done', title: 'Arbeit abgeschlossen', body: auto ? `„${j.title}“ gilt als erledigt, weil sich niemand gemeldet hat.` : `${nameOf(j.customer_id)} hat „${j.title}“ bestätigt.`, link: link(j.id) });
}
/** Hintergrundaufgabe: abgelaufene Anfragen, automatischer Abschluss, Löschfristen */
export function servicesTick(t = now()) {
  let n = 0;
  for (const j of all(`SELECT * FROM service_jobs WHERE status = 'open'`)) if (slotEnd(j.day, j.slot) < t) {
    n++; tx(() => { run(`UPDATE service_jobs SET status = 'expired', ended_at = ? WHERE id = ?`, t, j.id); run(`UPDATE service_offers SET status = 'declined' WHERE job_id = ? AND status = 'pending'`, j.id); });
    notify(j.customer_id, { type: 'service_expired', title: 'Deine Anfrage ist abgelaufen', body: `Für „${j.title}“ ist der Termin vorbei. Du kannst die Arbeit neu anfragen.`, link: link(j.id) });
  }
  for (const j of all(`SELECT * FROM service_jobs WHERE status = 'booked' AND finished_at IS NOT NULL AND finished_at < ?`, t - DONE_DAYS * DAY)) { n++; finish(j, true); }
  for (const j of all(`SELECT id FROM service_jobs WHERE status IN ('done','cancelled','expired') AND wiped = 0 AND COALESCE(done_at, ended_at, created_at) < ?`, t - KEEP_DAYS * DAY)) { n++; wipe(j.id); }
  return n;
}
function wipe(jid: string) {
  const photos = photosOf(jid).map(p => p.id as string);
  tx(() => { run('DELETE FROM service_photos WHERE job_id = ?', jid); run(`UPDATE service_jobs SET street = '', details = '', wiped = 1 WHERE id = ?`, jid); });
  photos.forEach(dropPhoto);
}
const ownPhotos = (uid: string, list: unknown) => [...new Set(Array.isArray(list) ? list.map(String) : [])].slice(0, MAX_PHOTOS).map(pid => {
  const u = one('SELECT file FROM uploads WHERE id = ? AND user_id = ?', pid, uid); if (!u || !uploadUrl(u.file)) fail(400, 'upload', 'Ein Foto wurde nicht gefunden. Bitte lade es erneut hoch.'); return pid; });

export function registerServiceRoutes(app: FastifyInstance) {
  /** Neues nur, wenn der Bereich an ist. Ansehen, abschließen und bewerten geht auch danach, damit niemand mit einer Buchung allein dasteht */
  const auth = (req: FastifyRequest, fresh = false) => { const a = requireAuth(req); if (fresh && !servicesLive()) fail(404, 'services_off', 'Helfer & Handwerker ist gerade nicht verfügbar.'); return a; };
  const ownJob = (a: Auth, jid: string) => { const j = jobOf(jid); if (j.customer_id !== a.userId || a.role !== 'customer') fail(404, 'not_found', 'Diese Anfrage gibt es nicht mehr.'); return j; };

  app.get('/api/services/meta', async req => { auth(req, true); return { kinds: Object.entries(KINDS).map(([value, label]) => ({ value, label })), slots: SLOTS, confirm: CONFIRMATIONS.services.text }; });

  /* Kunde */
  app.get('/api/services/mine', async req => {
    const a = auth(req); if (a.role !== 'customer') fail(403, 'forbidden', 'Das geht nur mit einem Kundenkonto.');
    return all('SELECT * FROM service_jobs WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100', a.userId).map(customerView);
  });
  app.post('/api/services/jobs', async req => {
    const a = auth(req, true), b = B(req); if (a.role !== 'customer') fail(403, 'forbidden', 'Das geht nur mit einem Kundenkonto.');
    assertPrivateAccount(a.userId); requireTerms(a.userId); requireVerifiedContact(a.userId, 'eine Anfrage an Helfer');
    if (!isKind(b.kind)) fail(400, 'validation', 'Bitte wähle, wobei du Hilfe brauchst.');
    const title = cleanText(str(b, 'title', { min: 3, max: 80 }), 'dem Titel'), details = cleanText(str(b, 'details', { min: 10, max: 1000 }), 'der Beschreibung');
    const zip = str(b, 'zip', { max: 5 }); servicedDistrict(zip, 'PLZ'); const addr = street(b, 'street', 'Adresse');
    const day = String(b.date ?? ''), slot = String(b.slot ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !(SLOTS as readonly string[]).includes(slot) || day > addDays(berlinDate(), AHEAD_DAYS) || !slotAvailable(day, slot)) fail(400, 'validation', 'Dieser Termin ist nicht mehr möglich. Bitte wähle einen anderen.');
    const people = b.people == null ? 1 : num(b, 'people', 1, 3); if (!Number.isInteger(people)) fail(400, 'validation', 'Bitte wähle, wie viele Helfer du brauchst.');
    const photos = ownPhotos(a.userId, b.photoIds);
    if (one(`SELECT COUNT(*) n FROM service_jobs WHERE customer_id = ? AND status = 'open'`, a.userId)!.n >= MAX_OPEN) fail(409, 'too_many', `Du hast schon ${MAX_OPEN} offene Anfragen. Zieh zuerst eine zurück.`);
    throttle('service:' + a.userId, 10, DAY, 'Du hast heute schon viele Anfragen gestellt. Bitte versuche es morgen wieder.');
    const jid = id('sv');
    tx(() => {
      run(`INSERT INTO service_jobs (id, customer_id, kind, title, details, people, street, zip, day, slot, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,'open',?)`, jid, a.userId, b.kind, title, details, people, addr, zip, day, slot, now());
      photos.forEach((p, i) => run('INSERT INTO service_photos (job_id, upload_id, position) VALUES (?,?,?)', jid, p, i));
    });
    tellHelpers(jobOf(jid));
    return customerView(jobOf(jid));
  });
  app.get('/api/services/jobs/:jid', async req => {
    const a = auth(req), j = jobOf(P(req).jid!);
    if (j.customer_id === a.userId && a.role === 'customer') return customerView(j);
    const known = j.provider_id === a.userId || one('SELECT 1 FROM service_offers WHERE job_id = ? AND provider_id = ?', j.id, a.userId);
    if (a.role !== 'driver' || j.customer_id === a.userId || (!known && (j.status !== 'open' || !servicesLive()))) fail(404, 'not_found', 'Diese Anfrage gibt es nicht mehr.');
    if (!known) requireProvider(a);
    return providerView(j, a.userId, one('SELECT * FROM drivers WHERE user_id = ?', a.userId)!);
  });
  app.post('/api/services/jobs/:jid/accept', async req => {
    const a = auth(req, true), j = ownJob(a, P(req).jid!), b = B(req);
    if (j.status !== 'open') fail(409, 'state', 'Diese Anfrage ist nicht mehr offen.');
    requireTerms(a.userId); requireVerifiedContact(a.userId, 'die Buchung');
    if (b.withdrawalConsent !== true) fail(400, 'withdrawal_consent', 'Bitte bestätige den Hinweis zum Widerrufsrecht.');
    const f = one(`SELECT * FROM service_offers WHERE id = ? AND job_id = ? AND status = 'pending'`, String(b.offerId ?? ''), j.id) ?? fail(409, 'offer_gone', 'Dieses Angebot gibt es nicht mehr. Bitte wähle ein anderes.');
    if (typeof b.price === 'number' && Math.round(b.price * 100) !== f!.price_cents) fail(409, 'price_changed', `Der Preis hat sich geändert: ${money(f!.price_cents)}. Bitte prüfe das Angebot noch einmal.`);
    const h = f!.provider_id as string, d = one('SELECT * FROM drivers WHERE user_id = ?', h), u = one('SELECT blocked_at, deleted_at FROM users WHERE id = ?', h);
    if (!d || d.verification !== 'verified' || u?.blocked_at || u?.deleted_at || !limitAllows(h, f!.price_cents) || busy(h, j)) {
      run(`UPDATE service_offers SET status = 'withdrawn' WHERE id = ?`, f!.id); fail(409, 'offer_gone', 'Dieser Helfer kann den Termin nicht mehr übernehmen. Bitte wähle ein anderes Angebot.');
    }
    const others = all(`SELECT provider_id FROM service_offers WHERE job_id = ? AND status = 'pending' AND id != ?`, j.id, f!.id).map(r => r.provider_id as string);
    tx(() => {
      run(`UPDATE service_jobs SET status = 'booked', provider_id = ?, price_cents = ?, booked_at = ?, consent_at = ? WHERE id = ? AND status = 'open'`, h, f!.price_cents, now(), now(), j.id);
      run(`UPDATE service_offers SET status = 'accepted' WHERE id = ?`, f!.id); run(`UPDATE service_offers SET status = 'declined' WHERE job_id = ? AND status = 'pending'`, j.id);
      postMessage(threadOf(j.id, h), null, `Gebucht: ${base(j).when}. Adresse und Handynummer stehen jetzt in der Anfrage.`, true);
      afterPrivateBooking(h);
    });
    notify(h, { type: 'service_booked', title: 'Dein Angebot wurde angenommen', body: `„${j.title}“, ${base(j).when}. Die Adresse steht in der Anfrage.`, link: link(j.id), important: true });
    for (const o of others) notify(o, { type: 'service_declined', title: 'Anfrage vergeben', body: `Für „${j.title}“ wurde ein anderes Angebot gewählt.`, link: { screen: 'services' } });
    return customerView(jobOf(j.id));
  });
  app.post('/api/services/jobs/:jid/done', async req => {
    const a = auth(req), j = ownJob(a, P(req).jid!); if (j.status !== 'booked') fail(409, 'state', 'Hier gibt es nichts zu bestätigen.');
    if (!j.finished_at && now() < startOf(j)) fail(409, 'too_early', 'Bestätige die Arbeit erst, wenn sie erledigt ist.');
    finish(j); return customerView(jobOf(j.id));
  });
  app.post('/api/services/jobs/:jid/rate', async req => {
    const a = auth(req), j = ownJob(a, P(req).jid!), stars = num(B(req), 'stars', 1, 5), comment = str(B(req), 'comment', { optional: true, max: 500 });
    if (j.status !== 'done' || !Number.isInteger(stars)) fail(409, 'state', 'Bewerten kannst du, sobald die Arbeit erledigt ist.');
    if (comment) assertNoContact(comment, 'der Bewertung');
    if (ratingOf(j.id)) fail(409, 'rated', 'Du hast diese Arbeit schon bewertet.');
    run('INSERT INTO service_ratings (job_id, provider_id, stars, comment, created_at) VALUES (?,?,?,?,?)', j.id, j.provider_id, stars, comment, now());
    notify(j.provider_id, { type: 'service_rated', title: `Neue Bewertung: ${stars} ${stars === 1 ? 'Stern' : 'Sterne'}`, body: comment.slice(0, 120) || `Für „${j.title}“.`, link: link(j.id) });
    return customerView(jobOf(j.id));
  });

  /* Beide Seiten */
  app.post('/api/services/jobs/:jid/cancel', async req => {
    const a = auth(req), j = jobOf(P(req).jid!), asCustomer = a.role === 'customer' && j.customer_id === a.userId, asHelper = a.role === 'driver' && j.provider_id === a.userId;
    if (!asCustomer && !asHelper) fail(404, 'not_found', 'Diese Anfrage gibt es nicht mehr.');
    if (j.status !== 'booked' && !(asCustomer && j.status === 'open')) fail(409, 'state', 'Diese Anfrage lässt sich nicht mehr absagen.');
    if (j.finished_at) fail(409, 'state', 'Die Arbeit ist schon als fertig gemeldet. Bei Problemen hilft dir der Support.');
    const reason = str(B(req), 'reason', { optional: j.status === 'open', min: j.status === 'open' ? 0 : 3, max: 300 }); if (reason) assertNoContact(reason, 'dem Grund');
    const waiting = all(`SELECT provider_id FROM service_offers WHERE job_id = ? AND status = 'pending'`, j.id).map(r => r.provider_id as string);
    const again = asHelper && servicesLive() && startOf(j) > now(); // Helfer sagt ab: Die Anfrage geht noch einmal an alle anderen
    tx(() => {
      if (again) run(`UPDATE service_jobs SET status = 'open', provider_id = NULL, price_cents = NULL, booked_at = NULL WHERE id = ?`, j.id);
      else run(`UPDATE service_jobs SET status = 'cancelled', cancelled_by = ?, cancel_reason = ?, ended_at = ? WHERE id = ?`, asHelper ? 'helper' : 'customer', reason || null, now(), j.id);
      run(`UPDATE service_offers SET status = CASE WHEN status = 'pending' THEN 'declined' ELSE 'withdrawn' END WHERE job_id = ? AND status IN ('pending','accepted')`, j.id);
    });
    if (asHelper) notify(j.customer_id, { type: 'service_cancelled', title: `${nameOf(a.userId)} hat abgesagt`, body: again ? `„${j.title}“ ist wieder offen. Andere Helfer sind informiert. Grund: ${reason}` : `„${j.title}“. Grund: ${reason}`, link: link(j.id), important: true });
    else if (j.provider_id) notify(j.provider_id, { type: 'service_cancelled', title: 'Buchung abgesagt', body: `${nameOf(a.userId)} hat „${j.title}“ abgesagt. Grund: ${reason}`, link: link(j.id), important: true });
    else for (const h of waiting) notify(h, { type: 'service_declined', title: 'Anfrage zurückgezogen', body: `„${j.title}“ wird nicht mehr gesucht.`, link: { screen: 'services' } });
    if (again) tellHelpers(jobOf(j.id), a.userId);
    return asHelper ? { ok: true } : customerView(jobOf(j.id));
  });
  /** Anfrage melden: landet in der Konsole bei „Gemeldete Nutzer“ mit dem Text als Beleg */
  app.post('/api/services/jobs/:jid/report', async req => {
    const a = auth(req), j = jobOf(P(req).jid!), b = B(req), reason = String(b.reason ?? '');
    if (a.role !== 'driver' || j.customer_id === a.userId || (j.status !== 'open' && !one('SELECT 1 FROM service_offers WHERE job_id = ? AND provider_id = ?', j.id, a.userId))) fail(404, 'not_found', 'Diese Anfrage gibt es nicht mehr.');
    if (!isReportReason(reason)) fail(400, 'validation', 'Bitte wähle einen Grund.');
    throttle('userreport:' + a.userId, 10, 60 * 60_000, 'Zu viele Meldungen. Bitte versuche es später erneut.');
    if (one(`SELECT 1 FROM reports WHERE reporter_id = ? AND target_type = 'user' AND target_id = ? AND status = 'open'`, a.userId, j.customer_id)) return { ok: true, duplicate: true };
    const details = [str(b, 'details', { optional: true, max: 1000 }), `Helfer-Anfrage: ${j.id}\n${j.title}\n${j.details}`].filter(Boolean).join('\n\n');
    run(`INSERT INTO reports (id, target_type, target_id, reporter_id, reason, details, status, created_at) VALUES (?,'user',?,?,?,?,'open',?)`, id('rp'), j.customer_id, a.userId, reason, details.slice(0, 5000), now());
    notify(a.userId, { type: 'message', title: 'Meldung eingegangen', body: `Danke! Unser Team prüft die Meldung (${reportLabel(reason)}).` });
    return { ok: true };
  });

  /* Anbieter */
  const profileOut = (uid: string, d: Row) => { const p = profileOf(uid); return { active: !!p?.active, skills: skillsOf(p), about: (p?.about ?? '') as string, confirmed: !!p, zip: d.base_zip as string | null, place: place(d.base_zip)?.name ?? null, radius: (d.radius_km ?? 10) as number, card: p ? helperCard(uid) : null }; };
  app.get('/api/services/profile', async req => { const a = auth(req, true); return profileOut(a.userId, requireProvider(a)); });
  app.put('/api/services/profile', async req => {
    const a = auth(req, true), d = requireProvider(a), b = B(req), old = profileOf(a.userId);
    const skills = [...new Set(Array.isArray(b.skills) ? b.skills.filter(isKind) : [])], active = b.active !== false;
    if (active && !skills.length) fail(400, 'validation', 'Bitte wähle mindestens eine Arbeit aus.');
    const about = str(b, 'about', { optional: true, max: 400 }); if (about) cleanText(about, 'der Beschreibung');
    if (!old && b.confirm !== true) fail(400, 'confirm', 'Bitte bestätige den Hinweis.');
    tx(() => {
      run(`INSERT INTO service_providers (user_id, skills, about, active, created_at, updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET skills = excluded.skills, about = excluded.about, active = excluded.active, updated_at = excluded.updated_at`, a.userId, JSON.stringify(skills), about, active ? 1 : 0, now(), now());
      if (!old) recordConfirmations(a.userId, ['services'], courierStatus(d.trade_status) ?? 'commercial');
    });
    return profileOut(a.userId, d);
  });
  /** Offene Anfragen im eigenen Gebiet, dazu eigene Angebote und Buchungen */
  app.get('/api/services/market', async req => {
    const a = auth(req), d = requireProvider(a), p = profileOf(a.userId), skills = p?.active && servicesLive() ? skillsOf(p) : [], blocked = blockedWith(a.userId);
    const mine = all(`SELECT j.* FROM service_offers f JOIN service_jobs j ON j.id = f.job_id WHERE f.provider_id = ? AND (f.status = 'pending' AND j.status = 'open' OR j.provider_id = f.provider_id) ORDER BY j.day, j.slot`, a.userId);
    const open = all(`SELECT * FROM service_jobs WHERE status = 'open' AND customer_id != ? ORDER BY created_at DESC LIMIT 300`, a.userId)
      .filter(j => skills.includes(j.kind) && near(d, j.zip) && !blocked.has(j.customer_id) && slotEnd(j.day, j.slot) > now() && !mine.some(m => m.id === j.id));
    return { ready: !!p?.active, open: open.map(j => providerView(j, a.userId, d)), mine: mine.map(j => providerView(j, a.userId, d)) };
  });
  app.post('/api/services/jobs/:jid/offer', async req => {
    const a = auth(req, true); requireProvider(a); const j = jobOf(P(req).jid!), b = B(req), p = profileOf(a.userId);
    requireTerms(a.userId); requireVerifiedContact(a.userId, 'Angebote');
    if (!p?.active || !skillsOf(p).includes(j.kind)) fail(409, 'no_profile', `Schalte zuerst „${KINDS[j.kind as Kind]}“ in deinem Helfer-Profil ein.`);
    if (j.customer_id === a.userId) fail(403, 'forbidden', 'Auf eigene Anfragen kannst du kein Angebot abgeben.');
    if (j.status !== 'open' || slotEnd(j.day, j.slot) < now() || blockedWith(a.userId).has(j.customer_id)) fail(409, 'state', 'Diese Anfrage ist nicht mehr offen.');
    if (busy(a.userId, j)) fail(409, 'busy', 'Zu diesem Zeitfenster hast du schon einen Termin.');
    const cents = Math.round(num(b, 'price', 1, 5000) * 2) * 50, note = str(b, 'note', { optional: true, max: 300 }); if (note) cleanText(note, 'der Nachricht');
    assertPrivateLimit(a.userId, cents); throttle('serviceoffer:' + a.userId, 60, DAY, 'Du hast heute schon viele Angebote abgegeben. Bitte versuche es morgen wieder.');
    const old = one('SELECT * FROM service_offers WHERE job_id = ? AND provider_id = ?', j.id, a.userId);
    if (old) run(`UPDATE service_offers SET price_cents = ?, note = ?, status = 'pending', created_at = ? WHERE id = ?`, cents, note, now(), old.id);
    else run(`INSERT INTO service_offers (id, job_id, provider_id, price_cents, note, status, created_at) VALUES (?,?,?,?,?,'pending',?)`, id('sf'), j.id, a.userId, cents, note, now());
    notify(j.customer_id, { type: 'service_offer', title: old?.status === 'pending' ? 'Angebot geändert' : `Neues Angebot für „${j.title}“`, body: `${nameOf(a.userId)} macht es für ${money(cents)}.`, link: link(j.id) });
    return providerView(jobOf(j.id), a.userId, one('SELECT * FROM drivers WHERE user_id = ?', a.userId)!);
  });
  app.delete('/api/services/jobs/:jid/offer', async req => {
    const a = auth(req), j = jobOf(P(req).jid!);
    if (!run(`UPDATE service_offers SET status = 'withdrawn' WHERE job_id = ? AND provider_id = ? AND status = 'pending'`, j.id, a.userId).changes) fail(409, 'state', 'Hier gibt es kein offenes Angebot von dir.');
    return { ok: true };
  });
  app.post('/api/services/jobs/:jid/finished', async req => {
    const a = auth(req), j = jobOf(P(req).jid!); if (j.provider_id !== a.userId || a.role !== 'driver') fail(404, 'not_found', 'Diese Anfrage gibt es nicht mehr.');
    if (j.status !== 'booked' || j.finished_at) fail(409, 'state', 'Diese Arbeit ist schon als fertig gemeldet.');
    if (now() < startOf(j)) fail(409, 'too_early', 'Das geht erst am vereinbarten Tag.');
    run('UPDATE service_jobs SET finished_at = ? WHERE id = ?', now(), j.id);
    notify(j.customer_id, { type: 'service_finished', title: 'Ist alles erledigt?', body: `${nameOf(a.userId)} meldet „${j.title}“ als fertig. Bitte schau es dir an und bestätige.`, link: link(j.id), important: true });
    return providerView(jobOf(j.id), a.userId, one('SELECT * FROM drivers WHERE user_id = ?', a.userId)!);
  });

  /* Konsole */
  app.get('/api/staff/services', async req => {
    requireStaff(req, 'orders.read');
    const n = (sql: string, ...v: any[]) => one(sql, ...v)!.n as number;
    return { live: servicesLive(), directPay: config.directPay, counts: { open: n(`SELECT COUNT(*) n FROM service_jobs WHERE status = 'open'`), booked: n(`SELECT COUNT(*) n FROM service_jobs WHERE status = 'booked'`), done: n(`SELECT COUNT(*) n FROM service_jobs WHERE status = 'done'`), helpers: n('SELECT COUNT(*) n FROM service_providers WHERE active = 1') },
      jobs: all('SELECT * FROM service_jobs ORDER BY created_at DESC LIMIT 200').map(j => ({ ...base(j), price: j.price_cents, finishedAt: j.finished_at, reason: j.cancel_reason, cancelledBy: j.cancelled_by, customer: { id: j.customer_id, name: nameOf(j.customer_id) }, helper: j.provider_id ? { id: j.provider_id, name: nameOf(j.provider_id) } : null, offers: n('SELECT COUNT(*) n FROM service_offers WHERE job_id = ?', j.id) })),
      helpers: all('SELECT p.* FROM service_providers p JOIN users u ON u.id = p.user_id WHERE u.deleted_at IS NULL ORDER BY p.created_at DESC LIMIT 200').map(p => { const c = helperCard(p.user_id); return { id: c.id, name: c.company ?? c.name, about: c.about, rating: c.rating, ratingCount: c.ratingCount, done: c.done, active: !!p.active, skills: skillsOf(p).map(k => KINDS[k]) }; }) };
  });
  app.post('/api/staff/services/jobs/:jid/remove', async req => {
    const staff = requireStaff(req, 'market.moderate'), j = jobOf(P(req).jid!), reason = str(B(req), 'reason', { min: 3, max: 300 });
    if (!['open', 'booked'].includes(j.status)) fail(409, 'state', 'Diese Anfrage ist schon beendet.');
    const to = [...new Set([j.customer_id, j.provider_id, ...all(`SELECT provider_id FROM service_offers WHERE job_id = ? AND status = 'pending'`, j.id).map(r => r.provider_id)])].filter(Boolean) as string[];
    tx(() => { run(`UPDATE service_jobs SET status = 'cancelled', cancelled_by = 'team', cancel_reason = ?, ended_at = ? WHERE id = ?`, reason, now(), j.id); run(`UPDATE service_offers SET status = 'declined' WHERE job_id = ? AND status IN ('pending','accepted')`, j.id); audit(staff, 'Helfer-Anfrage entfernt', j.id, reason); });
    for (const u of to) notify(u, { type: 'service_cancelled', title: 'Anfrage entfernt', body: `Unser Team hat „${j.title}“ beendet. Grund: ${reason}`, link: link(j.id), important: true });
    return { ok: true };
  });
}
const startOf = (j: Row) => slotEnd(j.day, j.slot) - 2 * 3600_000; // Zeitfenster dauern zwei Stunden
/** Schon ein Termin in diesem Zeitfenster? Bei Unternehmen zählt die Größe des Teams (slotTaken) */
function busy(uid: string, j: Row) { return slotTaken(uid, j.day, j.slot); }

/* ---------- Konto löschen und Datenauskunft ---------- */
export const serviceActive = (uid: string) => !!one(`SELECT 1 FROM service_jobs WHERE status = 'booked' AND (customer_id = ? OR provider_id = ?)`, uid, uid);
/** In der Transaktion der Kontolöschung: eigene Anfragen leeren, Angebote zurückziehen, Profil weg. Preis und Datum bleiben für den Helfer (Steuer) */
export function forgetServices(uid: string) {
  run(`UPDATE service_jobs SET status = 'cancelled', cancelled_by = 'customer', ended_at = ? WHERE customer_id = ? AND status = 'open'`, now(), uid);
  run(`UPDATE service_offers SET status = 'withdrawn' WHERE provider_id = ? AND status = 'pending'`, uid); run('DELETE FROM service_providers WHERE user_id = ?', uid);
  const photos = all('SELECT p.upload_id id FROM service_photos p JOIN service_jobs j ON j.id = p.job_id WHERE j.customer_id = ?', uid).map(p => p.id as string);
  run('DELETE FROM service_photos WHERE job_id IN (SELECT id FROM service_jobs WHERE customer_id = ?)', uid); photos.forEach(dropPhoto);
  run(`UPDATE service_jobs SET street = '', details = '', wiped = 1 WHERE customer_id = ?`, uid);
}
const iso = (t?: number | null) => (t ? new Date(t).toISOString() : null);
export function servicesExport(uid: string) {
  const p = profileOf(uid), job = (j: Row) => ({ id: j.id, art: KINDS[j.kind as Kind], titel: j.title, termin: `${j.day} ${j.slot}`, plz: j.zip, status: j.status, preis: j.price_cents == null ? null : j.price_cents / 100, erstellt: iso(j.created_at), gebucht: iso(j.booked_at), erledigt: iso(j.done_at) });
  return { profil: p ? { arbeiten: skillsOf(p).map(k => KINDS[k]), ueberMich: p.about, aktiv: !!p.active, angelegt: iso(p.created_at) } : null,
    anfragen: all('SELECT * FROM service_jobs WHERE customer_id = ? ORDER BY created_at', uid).map(j => ({ ...job(j), beschreibung: j.details, strasse: j.street, helfer: j.people, bewertung: ratingOf(j.id) })),
    arbeiten: all('SELECT * FROM service_jobs WHERE provider_id = ? ORDER BY created_at', uid).map(j => ({ ...job(j), bewertung: ratingOf(j.id) })),
    angebote: all('SELECT f.*, j.title FROM service_offers f JOIN service_jobs j ON j.id = f.job_id WHERE f.provider_id = ? ORDER BY f.created_at', uid).map(f => ({ anfrage: f.title, preis: f.price_cents / 100, nachricht: f.note, status: f.status, am: iso(f.created_at) })) };
}

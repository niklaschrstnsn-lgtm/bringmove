/* Fahrer-Angebote („Inserate“): Fahrer und Unternehmen bieten sich zu einem Festpreis an.
 *
 * - Geprüfte Fahrer/Unternehmen legen bis zu 5 aktive Angebote an (Titel, Beschreibung, Festpreis,
 *   max. Größe, Einsatzgebiet, mitgebrachte Helfer, Pflicht: Foto vom Fahrer und vom Fahrzeug).
 * - Kunden sehen alle aktiven Angebote, können den Anbieter anschreiben (Thread `listing:<id>:<kunde>`)
 *   und direkt zum Festpreis buchen: POST /api/orders mit `listingId` (siehe orders.ts).
 * - Eine Direktbuchung ist eine Anfrage, die nur dieser Anbieter sieht. Er bestätigt (→ Auftrag wie nach
 *   angenommenem Angebot) oder lehnt ab (→ Anfrage wird für alle Fahrer veröffentlicht).
 */
import type { FastifyInstance } from 'fastify';
import { all, one, run, id, now, type Row } from './db.ts';
import { assertNoContact } from './contact.ts';
import { config } from './config.ts';
import { customerCents } from './pricing.ts';
import { fail, str, num, money, place, SIZES, berlinDate } from './domain.ts';
import { hasCar } from './modes.ts';
import { withoutTrade } from './trade.ts';
import { fitsSchedule, isAway, availabilityOf, availabilitySummary } from './availability.ts';
import { requireAuth, type Auth } from './auth.ts';
import { notify } from './messaging.ts';
import { assertPayoutAccount } from './courierpay.ts';

export const MAX_ACTIVE_LISTINGS = 5;
const SIZE_RANK: Record<string, number> = { XS: 0, S: 1, M: 2, L: 3 };

type Body = Record<string, any>;

/** Fahrer darf Angebote veröffentlichen? (geprüft, nicht gesperrt; online muss er dafür nicht sein) */
function assertVerified(uid: string) {
  const d = one('SELECT verification, selfie_status, account_type FROM drivers WHERE user_id = ?', uid) ?? fail(403, 'forbidden', 'Kein Kurierkonto.');
  if (d!.account_type === 'employee') fail(403, 'employee', 'Festpreis-Angebote veröffentlicht dein Unternehmen.');
  if (d!.verification === 'suspended') fail(403, 'suspended', 'Dein Kurierkonto ist vorübergehend gesperrt.');
  if (d!.verification !== 'verified') fail(403, 'not_verified', 'Angebote kannst du nach erfolgreicher Prüfung veröffentlichen.');
}

/** Foto muss vom Anbieter selbst hochgeladen sein */
function ownPhoto(uid: string, b: Body, k: string, label: string) {
  const pid = str(b, k, { optional: true, max: 40 });
  one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', pid, uid) ?? fail(400, 'photos', `Bitte lade ${label} hoch.`);
  return pid;
}
function parseListing(uid: string, b: Body, partial = false) {
  const out: Record<string, any> = {};
  if (!partial || 'driverPhotoId' in b) out.driver_photo = ownPhoto(uid, b, 'driverPhotoId', 'ein Foto von dir');
  if (!partial || 'vehiclePhotoId' in b) out.vehicle_photo = ownPhoto(uid, b, 'vehiclePhotoId', 'ein Foto von deinem Fahrzeug');
  if (!partial || 'title' in b) out.title = str(b, 'title', { min: 5, max: 80 });
  if (!partial || 'description' in b) out.description = str(b, 'description', { optional: true, max: 600 }) || null;
  for (const [k, where] of [['title', 'dem Titel'], ['description', 'der Beschreibung']] as const) if (out[k]) assertNoContact(out[k] as string, where);
  if (!partial || 'price' in b) out.price_cents = Math.round(num(b, 'price', 0, 2000) * 2) * 50; // auf 0,50 € runden
  if (!partial || 'maxSize' in b) {
    const s = str(b, 'maxSize'); if (!(SIZES as readonly string[]).includes(s)) fail(400, 'validation', 'Bitte wähle die maximale Größe.');
    out.max_size = s;
  }
  if (!partial || 'helpers' in b) {
    const h = Number(b.helpers ?? 0); if (!Number.isInteger(h) || h < 0 || h > 2) fail(400, 'validation', 'Bitte gib an, wie viele Helfer du mitbringst (0–2).');
    out.helpers = h;
  }
  if (!partial || 'zips' in b) {
    const zips: unknown = b.zips;
    if (zips !== 'all' && zips != null) {
      if (!Array.isArray(zips) || zips.length < 1) fail(400, 'validation', 'Bitte wähle mindestens einen Stadtteil.');
      for (const z of zips as unknown[]) if (typeof z !== 'string' || !place(z)) fail(400, 'validation', 'Unbekannter Stadtteil.');
    }
    out.zips = zips == null || zips === 'all' ? null : JSON.stringify([...new Set(zips as string[])]);
  }
  if ('active' in b) out.active = b.active ? 1 : 0;
  return out;
}

export const getListing = (lid: string) => one('SELECT * FROM listings WHERE id = ? AND deleted_at IS NULL', lid) ?? fail(404, 'not_found', 'Angebot nicht gefunden.');

/** Anbieter darf gerade Buchungen annehmen? (für die Kundenansicht) */
function providerAvailable(driverId: string) {
  const d = one(`SELECT d.verification, d.away_from, d.away_until, u.deleted_at, u.blocked_at FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.user_id = ?`, driverId);
  return !!d && d.verification === 'verified' && !d.deleted_at && !d.blocked_at && !isAway(d, berlinDate());
}

/** Zeiten des Anbieters für die Kundenansicht (Tage/Zeitfenster, Abwesenheit) */
function providerSchedule(driverId: string) {
  const d = one('SELECT * FROM drivers WHERE user_id = ?', driverId);
  if (!d) return null;
  const a = availabilityOf(d);
  return { ...a, summary: availabilitySummary(a) };
}

const photoUrl = (uploadId: string | null) => {
  const f = uploadId ? one('SELECT file FROM uploads WHERE id = ?', uploadId) : null;
  return f ? `${config.publicUrl}/uploads/${f.file}` : null;
};
export function listingView(l: Row, driverPublic: (uid: string) => any, viewer?: string) {
  const zips: string[] | null = l.zips ? JSON.parse(l.zips) : null;
  return {
    // Anbieter sieht seinen Preis, alle anderen den Endpreis inkl. Servicegebühr
    id: l.id, title: l.title, description: l.description, price: (viewer === l.driver_id ? l.price_cents : customerCents(l.price_cents)) / 100, maxSize: l.max_size, helpers: l.helpers,
    area: zips ? zips.map(z => ({ zip: z, name: place(z)?.name ?? z })) : 'all',
    driverPhoto: photoUrl(l.driver_photo), vehiclePhoto: photoUrl(l.vehicle_photo),
    active: !!l.active, createdAt: l.created_at, updatedAt: l.updated_at,
    driver: driverPublic(l.driver_id), mine: viewer === l.driver_id,
    bookable: !!l.active && providerAvailable(l.driver_id),
    schedule: providerSchedule(l.driver_id),
  };
}

/** Bei einer Direktbuchung: passt die Anfrage zum Angebot? Liefert die Angebotszeile */
export function checkDirectBooking(listingId: string, customerId: string, o: { size: string; pickupZip: string; dropZip: string; helpers: number; date?: string; slot?: string }) {
  const l = getListing(listingId)!;
  if (!l.active || !providerAvailable(l.driver_id)) fail(409, 'listing_unavailable', 'Dieses Angebot ist gerade nicht buchbar.');
  if (l.driver_id === customerId) fail(403, 'forbidden', 'Du kannst dein eigenes Angebot nicht buchen.');
  if (SIZE_RANK[o.size] > SIZE_RANK[l.max_size]) fail(400, 'listing_size', `Dieses Angebot gilt nur bis Größe ${l.max_size}.`);
  const zips: string[] | null = l.zips ? JSON.parse(l.zips) : null;
  if (zips && (!zips.includes(o.pickupZip) || !zips.includes(o.dropZip))) fail(400, 'listing_area', 'Abholung oder Lieferung liegt außerhalb des Einsatzgebiets dieses Angebots.');
  if (o.date && o.slot) {
    const d = one('SELECT * FROM drivers WHERE user_id = ?', l.driver_id)!;
    if (!fitsSchedule(d, o.date, o.slot)) fail(400, 'provider_time', isAway(d, o.date) ? 'Der Anbieter ist an diesem Tag nicht da. Bitte wähle einen anderen Tag.' : 'Der Anbieter fährt zu dieser Zeit nicht. Bitte wähle einen anderen Tag oder ein anderes Zeitfenster.');
  }
  if (o.helpers > l.helpers) fail(400, 'listing_helpers', l.helpers ? `Bei diesem Angebot kommen höchstens ${l.helpers} Helfer mit.` : 'Bei diesem Angebot ist keine Tragehilfe dabei.');
  return l;
}

/* ---------- Chat zu einem Angebot ---------- */
const THREAD = /^listing:([A-Za-z0-9_-]+):([A-Za-z0-9_-]+)$/;
export const listingThread = (lid: string, customerId: string) => `listing:${lid}:${customerId}`;

/** Zugriff prüfen; liefert die Gegenseite (Empfänger für Benachrichtigungen) */
export function listingThreadAccess(uid: string, thread: string): { other: string; listing: Row } | null {
  const m = thread.match(THREAD);
  if (!m) return null;
  const l = one('SELECT * FROM listings WHERE id = ?', m[1]);
  if (!l) fail(404, 'not_found', 'Unterhaltung nicht gefunden.');
  if (uid === m[2] && uid !== l!.driver_id) return { other: l!.driver_id, listing: l! };
  if (uid === l!.driver_id && m[2] !== uid) return { other: m[2], listing: l! };
  return fail(404, 'not_found', 'Unterhaltung nicht gefunden.');
}

/** Unterhaltungen zu Angeboten, an denen uid beteiligt ist (als Kunde oder als Anbieter) */
export function listingThreadsOf(uid: string, name: (uid: string) => string) {
  const asCustomer = all(`SELECT DISTINCT m.thread FROM messages m WHERE m.thread LIKE 'listing:%' AND m.thread LIKE ?`, `%:${uid}`);
  const asDriver = all(`SELECT DISTINCT m.thread FROM messages m JOIN listings l ON m.thread LIKE 'listing:' || l.id || ':%' WHERE l.driver_id = ?`, uid);
  const seen = new Set<string>();
  const out: { thread: string; orderId: null; title: string; subtitle: string; image: null; canWrite: boolean }[] = [];
  for (const { thread } of [...asCustomer, ...asDriver]) {
    if (seen.has(thread)) continue; seen.add(thread);
    const m = thread.match(THREAD); if (!m) continue;
    const l = one('SELECT id, title, driver_id FROM listings WHERE id = ?', m[1]); if (!l) continue;
    const isDriver = l.driver_id === uid;
    if (!isDriver && m[2] !== uid) continue;
    out.push({ thread, orderId: null, title: isDriver ? `${name(m[2])} (Kunde)` : name(l.driver_id), subtitle: `Angebot: ${l.title}`, image: null, canWrite: true });
  }
  return out;
}

/* ---------- Routen ---------- */
export function registerListingRoutes(app: FastifyInstance, driverPublic: (uid: string) => any) {
  const B = (req: any) => (req.body ?? {}) as Body;
  const P = (req: any) => (req.params ?? {}) as Record<string, string>;
  const view = (l: Row, a?: Auth) => listingView(l, driverPublic, a?.userId);

  /* Kunden (und Gäste): aktive Angebote durchsuchen */
  app.get('/api/listings', async req => {
    const q = (req.query ?? {}) as Record<string, string>;
    const rows = all(`SELECT l.* FROM listings l JOIN drivers d ON d.user_id = l.driver_id JOIN users u ON u.id = l.driver_id
      WHERE l.active = 1 AND l.deleted_at IS NULL AND d.verification = 'verified' AND u.deleted_at IS NULL AND u.blocked_at IS NULL ORDER BY l.price_cents, l.created_at DESC`);
    return rows
      .filter(l => !q.zip || !l.zips || (JSON.parse(l.zips) as string[]).includes(q.zip))
      .filter(l => !q.size || SIZE_RANK[q.size] <= SIZE_RANK[l.max_size])
      .map(l => view(l));
  });
  app.get('/api/listings/:lid', async req => view(getListing(P(req).lid)!));

  /* Kunde schreibt den Anbieter an (legt die Unterhaltung an, falls neu) */
  app.post('/api/listings/:lid/contact', async req => {
    const a = requireAuth(req, 'customer');
    const l = getListing(P(req).lid)!;
    if (!l.active) fail(409, 'listing_unavailable', 'Dieses Angebot ist gerade nicht aktiv.');
    return { thread: listingThread(l.id, a.userId) };
  });

  /* Anbieter: eigene Angebote verwalten */
  app.get('/api/driver/listings', async req => {
    const a = requireAuth(req, 'driver');
    return all('SELECT * FROM listings WHERE driver_id = ? AND deleted_at IS NULL ORDER BY active DESC, updated_at DESC', a.userId).map(l => view(l, a));
  });
  app.post('/api/driver/listings', async req => {
    const a = requireAuth(req, 'driver'); assertVerified(a.userId);
    assertPayoutAccount(a.userId); // Mollie: nur mit fertigem Auszahlungskonto (courierpay.ts)
    // Festpreis-Angebote zeigen Fahrzeug und Ladefläche – nur mit Auto
    if (!hasCar(one('SELECT modes FROM drivers WHERE user_id = ?', a.userId) ?? {})) fail(409, 'car_only', 'Festpreis-Angebote gibt es nur mit Auto. Füge im Profil unter „Transportarten“ ein Auto hinzu.');
    // Dauerhaft angebotene Fahrten sind keine gelegentliche Mitnahme auf eigenen Wegen → nur gewerblich
    if (withoutTrade(a.userId)) fail(409, 'trade_required', 'Eigene Angebote mit festem Preis gibt es nur für gewerbliche Kuriere. Bei privater Mitnahme gibst du Angebote zu einzelnen Aufträgen ab.');
    const f = parseListing(a.userId, B(req));
    const active = one('SELECT COUNT(*) n FROM listings WHERE driver_id = ? AND active = 1 AND deleted_at IS NULL', a.userId)!.n;
    if (active >= MAX_ACTIVE_LISTINGS) fail(409, 'too_many', `Du kannst höchstens ${MAX_ACTIVE_LISTINGS} aktive Angebote haben.`);
    const lid = id('l');
    run(`INSERT INTO listings (id, driver_id, title, description, price_cents, max_size, zips, helpers, driver_photo, vehicle_photo, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,1,?,?)`,
      lid, a.userId, f.title, f.description, f.price_cents, f.max_size, f.zips, f.helpers, f.driver_photo, f.vehicle_photo, now(), now());
    return view(getListing(lid)!, a);
  });
  app.patch('/api/driver/listings/:lid', async req => {
    const a = requireAuth(req, 'driver');
    const l = getListing(P(req).lid)!;
    if (l.driver_id !== a.userId) fail(404, 'not_found', 'Angebot nicht gefunden.');
    const f = parseListing(a.userId, B(req), true);
    if (f.active === 1 && !l.active) {
      assertVerified(a.userId);
      const n = one('SELECT COUNT(*) n FROM listings WHERE driver_id = ? AND active = 1 AND deleted_at IS NULL', a.userId)!.n;
      if (n >= MAX_ACTIVE_LISTINGS) fail(409, 'too_many', `Du kannst höchstens ${MAX_ACTIVE_LISTINGS} aktive Angebote haben.`);
    }
    const keys = Object.keys(f);
    if (keys.length) run(`UPDATE listings SET ${keys.map(k => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...keys.map(k => f[k]), now(), l.id);
    return view(getListing(l.id)!, a);
  });
  app.delete('/api/driver/listings/:lid', async req => {
    const a = requireAuth(req, 'driver');
    const l = getListing(P(req).lid)!;
    if (l.driver_id !== a.userId) fail(404, 'not_found', 'Angebot nicht gefunden.');
    run('UPDATE listings SET active = 0, deleted_at = ? WHERE id = ?', now(), l.id);
    return { ok: true };
  });
}

/** Benachrichtigung an den Anbieter bei einer Direktbuchung */
export function notifyDirectBooking(l: Row, orderId: string, title: string, slot: string) {
  notify(l.driver_id, { orderId, type: 'direct_booking', title: 'Neue Direktbuchung', body: `${title} · ${slot} Uhr · ${money(l.price_cents)} (Festpreis „${l.title}“). Bitte bestätige oder lehne ab.`, link: { screen: 'driver/job', params: { id: orderId } }, important: true, image: ((f?: string | null) => f ? `${config.publicUrl}/uploads/${f}` : undefined)(one('SELECT image FROM orders WHERE id = ?', orderId)?.image) });
}

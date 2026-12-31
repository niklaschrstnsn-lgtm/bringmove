/* Auftrags-Logik: Status-Maschine, Angebote, Codes, Verspätung, Stornierung, Bewertung */
import { testOut, testVisible } from './testorders.ts';
import { phoneExempt } from './terms.ts';
import { all, one, run, tx, id, now, type Row } from './db.ts';
import { assertNoContact } from './contact.ts';
import { config } from './config.ts';
import { isPrivateFile } from './files.ts';
import {
  ACTIVE, RIDE, MAX_CODE_ATTEMPTS, MAX_VALUE_CENTS, CATEGORIES, SIZES, SLOTS, place, PRICE_HINT,
  fail, str, num, street, district, servicedDistrict, checkTitle, normPhone, slotAvailable, slotEnd, slotStart, berlinDate, dayLabel, dayLabelLong,
  money, code6, secureCode6, secureCode4, shortName, hm, km, etaMinutes,
} from './domain.ts';
import { notify, postMessage, sendSms } from './messaging.ts';
import type { Auth } from './auth.ts';
import { bookEarning } from './payouts.ts';
import { orderMoney } from './refunds.ts';
import { authorizeOrder, captureOrder, releaseOrder, paymentOut, paymentConfirmed } from './payments.ts';
import { confirmDirect, methodsOf } from './directpay.ts';
import { issueOut, pickupIssueOpen } from './issues.ts';
import { companyName } from './company.ts';
import { avatarUrlOf, bioOf } from './profile.ts';
import { notifyNearby, distanceKm, inRadius, fittingCouriers } from './area.ts';
import { dimsFrom, saveDims, dimsOut, reachOf } from './cargo.ts';
import { fitsSchedule } from './availability.ts';
import { canDrive, rideDriverId, teamCapacity, employerOf } from './team.ts';
import { checkDirectBooking, notifyDirectBooking, listingMode } from './listings.ts';
import { vehicleInfo } from './vehicles.ts';
import { adUrl, adSite, weightFrom } from './adlink.ts';
import { customerCents, orderCustomerCents, serviceCents, costGuideCents } from './pricing.ts';
import { withoutTrade } from './trade.ts';
import { assertIdentity, noteCancellation, unclearItem } from './watch.ts';
import { itemRule } from './regeln.ts';
import { afterPrivateBooking, assertPrivateLimit, limitAllows } from './privatelimit.ts';
import { tipOf } from './tips.ts';
import { activeShare, endSharingFor, sharedPosition } from './location.ts';
import { MODE_LABEL, driverModes, fittingModes, orderModes, whyNotFit, type Mode } from './modes.ts';
import { detailsFrom, saveDetails, detailsOut, detailsTags } from './details.ts';
import { CANCEL_REASONS, customerReason, driverReason, saveCancelReason } from './cancelreasons.ts';
import { carryWanted, carryPledgeFrom, saveCarryPledge, carryPledgeOf, carryAgreed } from './carry.ts';
import { recipientFrom, saveRecipient, recipientOut, recipientForDriver, onRecipientOrderEvent } from './recipients.ts';
import { expressFrom, saveExpress, expressOut, expressOf, assertExpressOffer, assertExpressAccept } from './express.ts';
import { needFrom, saveNeed, needOut, looseNeed } from './vehicleneed.ts';
import { itemsFrom, isMulti, itemsTitle, largestSize, piecesIn, itemsHintEur, saveItems, itemRows, itemsOut, requireChecked, markChecked } from './items.ts';

/** Öffentlicher Link eines Uploads – private Dateien (Prüfunterlagen, files.ts) bekommen nie einen Link */
export const uploadUrl = (file?: string | null) => file && !isPrivateFile(file) ? `${config.publicUrl}/uploads/${file}` : null;
export const event = (orderId: string, text: string) => run('INSERT INTO order_events (order_id,text,created_at) VALUES (?,?,?)', orderId, text, now());
const userName = (uid: string) => { const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid); return u ? shortName(u.first_name, u.last_name) : 'Unbekannt'; };

/** Andere Module (Marktplatz) hören auf Statuswechsel eines Auftrags – ohne Kreis-Import */
export type OrderEvent = 'picked_up' | 'delivered' | 'cancelled' | 'expired' | 'confirmed';
export const orderListeners: ((o: Row, what: OrderEvent) => void)[] = [];
/** Kunde nutzt die Ansicht „Einfach & groß“: Meldungen sagen „die Person, bei der abgeholt wird“ statt Verkäufer und Kleinanzeigen */
const easyView = (uid: string) => JSON.parse(one('SELECT settings FROM users WHERE id = ?', uid)?.settings || '{}').easy === true;
export function emitOrder(orderId: string, what: OrderEvent) { const o = one('SELECT * FROM orders WHERE id = ?', orderId); if (o) for (const l of orderListeners) { try { l(o, what); } catch (e) { console.error('orderListener:', (e as Error).message); } } }

/** Datenschutz: Mit Zustellung oder Storno endet der Live-Standort, die Position wird gelöscht (location.ts) */
orderListeners.push((o, what) => { if (what === 'delivered' || what === 'cancelled') endSharingFor(o.id, 'finished'); });
// Geschäfte → Kunden: Empfänger per E-Mail informieren (recipients.ts)
orderListeners.push((o, what) => onRecipientOrderEvent(o, what));

export function driverPublic(uid: string) {
  const u = one('SELECT u.id, u.first_name, u.last_name, d.vehicle_type, d.vehicle_plate, d.vehicle_model, d.vehicle_custom, d.vehicle_area, d.modes FROM users u JOIN drivers d ON d.user_id = u.id WHERE u.id = ?', uid);
  if (!u) return null;
  // Teamfahrer: Bewertungen und Fahrten zählen beim Unternehmen
  const rated = employerOf(uid) ?? uid;
  const r = one(`SELECT AVG(r.stars) avg, COUNT(*) n FROM ratings r JOIN orders o ON o.id = r.order_id WHERE o.driver_id = ? AND r.from_role = 'customer'`, rated)!;
  const rides = one(`SELECT COUNT(*) n FROM orders WHERE driver_id = ? AND status = 'delivered'`, rated)!.n;
  return { id: u.id, name: shortName(u.first_name, u.last_name), payMethods: methodsOf(rated), company: companyName(rated), initials: (u.first_name[0] + u.last_name[0]).toUpperCase(), vehicle: vehicleInfo(u).name ?? u.vehicle_type ?? null, vehicleType: u.vehicle_type, modes: driverModes(u), cargo: vehicleInfo(u).cargo, plate: u.vehicle_plate, rating: r.n ? Math.round(r.avg * 10) / 10 : null, ratingCount: r.n, rides, avatarUrl: avatarUrlOf(uid), bio: bioOf(uid), memberSince: one('SELECT created_at FROM users WHERE id = ?', uid)!.created_at as number };
}

/** Abgelaufene offene Anfragen (Zeitfenster vorbei) schließen */
/** Sofort-Transport: ohne Angebot nach 15 Minuten oder nach dem 2-Stunden-Fenster vorbei */
function expressOver(orderId: string): boolean {
  const x = expressOf(orderId);
  if (!x) return false;
  const t = now();
  if (t >= x.window_end_at) return true;
  return t >= x.offer_deadline_at && !one(`SELECT 1 FROM offers WHERE order_id = ? AND status = 'pending'`, orderId);
}
export function expireOrders() {
  const open = all(`SELECT id, customer_id, title, win_date, win_slot FROM orders WHERE status = 'open'`);
  for (const o of open) {
    const express = expressOver(o.id);
    if (!express && slotEnd(o.win_date, o.win_slot) >= now()) continue;
    run(`UPDATE orders SET status = 'expired' WHERE id = ?`, o.id);
    run(`UPDATE offers SET status = 'expired', updated_at = ? WHERE order_id = ? AND status = 'pending'`, now(), o.id);
    // Sofort-Transport ohne (angenommenes) Angebot: Kunde erfährt es sofort und kann eine normale Anfrage stellen
    if (express) {
      event(o.id, 'Sofort-Anfrage beendet – kein Angebot angenommen');
      notify(o.customer_id, { orderId: o.id, type: 'express_expired', title: 'Kein Sofort-Kurier gefunden', body: `Für „${o.title}“ kam kein Sofort-Transport zustande. Stell die Anfrage gern mit einem Zeitfenster neu.`, link: { screen: 'customer/order', params: { id: o.id } } });
    }
    emitOrder(o.id, 'expired');
  }
}

const photos = (orderId: string, kind: string) => all(`SELECT u.file FROM order_photos p JOIN uploads u ON u.id = p.upload_id WHERE p.order_id = ? AND p.kind = ? ORDER BY p.created_at, p.rowid`, orderId, kind).map(r => uploadUrl(r.file));

/** Sicht auf einen Auftrag – je nach Rolle unterschiedlich viel Information */
/** Verdienst einer Fahrt für den Vertragspartner: ursprüngliche Werte + Stand nach Erstattungen (refunds.ts) */
function earningView(o: Row) {
  const m = orderMoney(o);
  return { price: o.price_cents / 100, fee: m.feeNetCents / 100, net: m.earningNetCents / 100, original: { fee: o.fee_cents / 100, net: o.driver_earning_cents / 100 },
    inReview: m.earningInReviewCents / 100, refunds: m.refunds.map(r => ({ at: r.at, amount: r.amount, liability: r.liabilityLabel, claim: r.claim })) };
}
/** Wer gibt den Abholcode an den Verkäufer? Per SMS nur der erste Code; nach einem neuen Code durch den Support gibt ihn der Kunde weiter */
const codeVia = (o: Row): 'sms' | 'customer' => (o.seller_phone && !o.pickup_code_renewed_at ? 'sms' : 'customer');

/** Der Kunde hat dem Kurier den gültigen Abholcode im Chat geschickt (nach einem neuen Code vom Support zählt die alte Nachricht nicht mehr) */
const codeInChat = (o: Row) => ['confirmed', 'at_pickup'].includes(o.status) && !!one(`SELECT 1 FROM messages WHERE thread = ? AND sender_id = ? AND body LIKE ?`, `order:${o.id}`, o.customer_id, `%${o.pickup_code}%`);

export function orderView(o: Row, auth: Auth) {
  const isOwner = o.customer_id === auth.userId;
  const isDriver = canDrive(o, auth.userId);
  const isContract = o.driver_id && o.driver_id === auth.userId; // Vertragspartner (Einzelfahrer oder Firmenkonto)
  // Direktbuchungen sieht nur der gebuchte Anbieter
  const marketVisible = auth.role === 'driver' && o.status === 'open' && (!o.direct_driver_id || o.direct_driver_id === auth.userId) && testVisible(o, auth.userId);
  if (!isOwner && !isDriver && !marketVisible && auth.role !== 'admin') fail(404, 'not_found', 'Auftrag nicht gefunden.');
  const offers = all('SELECT * FROM offers WHERE order_id = ?', o.id);
  const pending = offers.filter(f => f.status === 'pending');
  const delay = one(`SELECT new_time, reason, status, created_at FROM delays WHERE order_id = ? ORDER BY created_at DESC LIMIT 1`, o.id);
  const ratings = all('SELECT from_role, stars, comment FROM ratings WHERE order_id = ?', o.id);
  const afterPickup = ['in_transit', 'at_dropoff', 'delivered'].includes(o.status);
  const express = expressOut(o.id);
  const base: Record<string, any> = {
    id: o.id, /* Testauftrag (testorders.ts): Kunde und Team sehen den Hinweis */ test: (isOwner || auth.role === 'admin') && !!testOut(o), title: o.title, category: o.category, size: o.size, value: o.value_cents ? o.value_cents / 100 : null,
    image: uploadUrl(o.image), photos: photos(o.id, 'listing'),
    status: o.status, reopened: !!o.reopened, createdAt: o.created_at,
    window: { date: o.win_date, slot: o.win_slot, originalSlot: o.win_slot_original, label: express?.label ?? `${dayLabelLong(o.win_date)}, ${o.win_slot.replace('–', ' – ')} Uhr` },
    // Sofort-Transport (express.ts): 2-Stunden-Fenster und Angebotsfrist – null bei normalen Anfragen
    express,
    // Anfrage verfeinern (details.ts): Art, Haken, Übergabeort – Zugangshinweise/Ansprechpartner je nach Rolle unten
    details: detailsOut(o.id), detailTags: detailsTags(o.id),
    // Maße (cargo.ts): sehen Kunde und Kuriere vor dem Angebot. reach = so vielen Kurieren haben wir die Anfrage gemeldet (nur der Kunde, nur die Zahl)
    dims: dimsOut(o), reach: isOwner || auth.role === 'admin' ? reachOf(o.id) : null,
    pickup: { district: o.pickup_district, zip: o.pickup_zip },
    drop: { district: o.drop_district, zip: o.drop_zip },
    // Gewicht und Anzeige sehen Kunde und Fahrer (auch vor dem Angebot – hilft beim Preis)
    weight: o.weight ?? null, ad: o.ad_url ? { url: o.ad_url, site: adSite(new URL(o.ad_url).hostname) } : null,
    notes: o.notes || '', offerCount: pending.length, totalOffers: offers.length, carry: carryOut(o), assembly: assemblyOut(o), issue: issueOut(o),
    // Mehrere Gegenstände (items.ts): Liste mit Anzahl/Größe und Abhak-Stand – null bei einem einzelnen Gegenstand
    items: itemsOut(o),
    // Fahrzeug auswählen (vehicleneed.ts): gewünschte Mindeststufe – null = „Passend“
    vehicleNeed: needOut(o),
    // Preisbestandteile: Lieferpreis des Kuriers und (für den Auftraggeber) die Servicegebühr
    ...(o.price_cents == null ? {} : { deliveryPrice: o.price_cents / 100, ...(isOwner || auth.role === 'admin' ? { serviceFee: (o.service_cents ?? 0) / 100 } : {}) }),
    // Kunde (und Admin): Gesamtpreis inkl. Servicegebühr; Fahrer: sein eigener Preis
    price: o.price_cents == null ? null : (isOwner || auth.role === 'admin' ? orderCustomerCents(o)! : o.price_cents) / 100,
    times: { confirmed: o.confirmed_at, setOff: o.set_off_at, atPickup: o.at_pickup_at, pickup: o.pickup_at, atDropoff: o.at_dropoff_at, delivered: o.delivered_at, cancelled: o.cancelled_at },
    delay: delay ? { time: delay.new_time, reason: delay.reason, status: delay.status, at: delay.created_at } : null,
    cancelledBy: o.cancelled_by,
    direct: directOut(o, !!isOwner || auth.role === 'admin'),
    // Tragen (carry.ts): ist es gewünscht, und was sagt das gebuchte Angebot dazu?
    carryWanted: carryWanted(o), carryAgreed: isOwner || isDriver || auth.role === 'admin' ? carryAgreed(o) : null,
    // Welche Transportarten den Auftrag übernehmen können, und womit der gebuchte Fahrer kommt
    modes: orderModes(o, tripKm(o)), mode: (o.mode as Mode | null) ?? null, km: tripKm(o),
    // Wunschpreis als Lieferpreis (ohne Servicegebühr); Kunde sieht in der App zusätzlich den Endpreis
    wishPrice: o.wish_price_cents == null ? null : o.wish_price_cents / 100,
    tip: o.status === 'delivered' && (isOwner || isDriver || auth.role === 'admin') ? tipOf(o.id) : null,
    // Live-Standort: ob er für diesen Auftrag geteilt wird – nur für Kunde und den Kurier, der fährt
    ...(o.status === 'in_transit' && (isOwner || rideDriverId(o) === auth.userId) ? { locationSharing: !!activeShare(o) } : {}),
  };
  if (isOwner || auth.role === 'admin') {
    Object.assign(base, {
      pickup: { street: o.pickup_street, zip: o.pickup_zip, district: o.pickup_district, sellerName: o.seller_name || null, sellerPhone: o.seller_phone || null, codeVia: codeVia(o) },
      drop: { street: o.drop_street, zip: o.drop_zip, district: o.drop_district },
      driver: o.driver_id ? driverPublic(rideDriverId(o)!) : null,
      // Codes nur für den Kunden selbst – nie für Mitarbeiterkonten (auch nicht Inhaber/Administration)
      pickupCode: isOwner && ['confirmed', 'at_pickup'].includes(o.status) ? o.pickup_code : null,
      pickupCodeSent: isOwner && codeInChat(o),
      deliveryCode: isOwner && o.code_revealed && ['at_dropoff', 'delivered'].includes(o.status) ? o.delivery_code : null,
      codeRevealed: !!o.code_revealed,
      myRating: ratings.find(r => r.from_role === 'customer') ?? null,
      events: all('SELECT text, created_at at FROM order_events WHERE order_id = ? ORDER BY id DESC', o.id),
      pickupPhotos: photos(o.id, 'pickup'), deliveryPhotos: photos(o.id, 'delivery'),
      thread: o.driver_id ? `order:${o.id}` : null,
      payment: paymentOut(o.id),
      // Geschäfte → Kunden: Empfänger (Name, E-Mail, informiert am) – null bei normalen Lieferungen
      recipient: recipientOut(o.id),
      details: detailsOut(o.id, { full: true }),
      // Bearbeiten: geht das noch, und welche hochgeladenen Fotos gehören dazu?
      canEdit: isOwner && editable(o), photoIds: isOwner ? all(`SELECT upload_id FROM order_photos WHERE order_id = ? AND kind = 'listing' ORDER BY created_at, rowid`, o.id).map(p => p.upload_id) : undefined,
    });
  } else if (isDriver) {
    // Genaue Adresse, Verkäufer-Kontakt und Kundenname erst nach bestätigter Zahlung
    const released = paymentConfirmed(o.id);
    Object.assign(base, {
      pickup: released ? { street: o.pickup_street, zip: o.pickup_zip, district: o.pickup_district, sellerName: o.seller_name || null, sellerPhone: o.seller_phone || null, codeVia: codeVia(o) } : { zip: o.pickup_zip, district: o.pickup_district },
      drop: released && afterPickup ? { street: o.drop_street, zip: o.drop_zip, district: o.drop_district } : { district: o.drop_district, zip: o.drop_zip },
      // Empfänger (nur Name) erst zusammen mit der genauen Lieferadresse
      recipient: released && afterPickup ? recipientForDriver(o.id) : null,
      details: detailsOut(o.id, { pickup: released, drop: released && afterPickup }),
      customer: { id: o.customer_id, name: userName(o.customer_id) },
      pickupAttemptsLeft: MAX_CODE_ATTEMPTS - o.pickup_attempts, deliveryAttemptsLeft: MAX_CODE_ATTEMPTS - o.delivery_attempts,
      arriveFrom: o.status === 'confirmed' ? arriveFrom(o) : null, // ab dann geht „Ich bin am Abholort“ ohne Rückfrage
      deliveryCodeLength: String(o.delivery_code).length, // ältere Aufträge: 6 Stellen
      myOffer: offerOut(offers.find(f => f.driver_id === auth.userId)),
      myRating: ratings.find(r => r.from_role === 'driver') ?? null,
      thread: `order:${o.id}`,
      // Hat der Kunde den Abholcode in den Chat geschrieben? Dann kann der Kurier ihn übernehmen
      sharedPickupCode: released && codeInChat(o) ? o.pickup_code : null,
      directPay: (p => (p?.status === 'direct' ? p : null))(paymentOut(o.id)),
      // Firmenkonto: wer fährt? Teamfahrer: für welches Unternehmen?
      assignedTo: isContract && o.assigned_driver_id ? { id: o.assigned_driver_id, name: userName(o.assigned_driver_id) } : null,
      forCompany: !isContract && o.assigned_driver_id === auth.userId ? companyName(o.driver_id) : null,
      earning: isContract && o.driver_earning_cents != null ? earningView(o) : null,
    });
  } else {
    const [lo, hi] = priceHintFor(o);
    const me = auth.role === 'driver' ? one('SELECT * FROM drivers WHERE user_id = ?', auth.userId) : null;
    Object.assign(base, { fitModes: me ? fittingModes(me, o, tripKm(o)) : [], fitWhy: me ? whyNotFit(me, o, tripKm(o)) : null, myOffer: offerOut(offers.find(f => f.driver_id === auth.userId)), priceHint: priceHintForDriver(o, auth.userId, lo, hi) });
  }
  return base;
}
/** Direktbuchung über ein Fahrer-Angebot: Angebot, Festpreis und ob der Anbieter noch bestätigen muss */
function directOut(o: Row, forCustomer: boolean) {
  if (!o.listing_id) return null;
  const l = one('SELECT id, title, price_cents, driver_id FROM listings WHERE id = ?', o.listing_id);
  if (!l) return null;
  return { listingId: l.id, listingTitle: l.title, price: (forCustomer ? customerCents(l.price_cents) : l.price_cents) / 100, driver: driverPublic(l.driver_id), waiting: o.status === 'open' && o.direct_driver_id === l.driver_id };
}
const offerOut = (f?: Row) => f ? { id: f.id, price: f.price_cents / 100, helpers: f.helpers ?? null, mode: f.mode ?? null, kind: f.kind ?? null, status: f.status, at: f.updated_at, carryTo: carryPledgeOf(f.id) } : null;
/** „inkl. 1 Helfer“ / „inkl. 2 Helfer“ – leer ohne Helfer */
export const helpersLabel = (n?: number | null) => n ? ` inkl. ${n} Helfer` : '';
export const getOrder = (orderId: string) => one('SELECT * FROM orders WHERE id = ?', orderId) ?? fail(404, 'not_found', 'Auftrag nicht gefunden.');

/* ---------- Kunde ---------- */
/** Tragehilfe aus der Anfrage: 0–2 Helfer, Stockwerk (-1 = Keller … 20) und Aufzug je Adresse */
export function carryFrom(b: Record<string, any>) {
  const int = (v: any, min: number, max: number, def: number) => { const n = v === undefined || v === null || v === '' ? def : Number(v); if (!Number.isInteger(n) || n < min || n > max) fail(400, 'validation', 'Bitte prüfe die Angaben zur Tragehilfe.'); return n; };
  return { helpers: int(b.helpers, 0, 2, 0), pickupFloor: int(b.pickupFloor, -1, 20, 0), pickupElevator: !!b.pickupElevator, dropFloor: int(b.dropFloor, -1, 20, 0), dropElevator: !!b.dropElevator };
}
/** Montage-Service (Zusatz bei der Buchung, nur Möbel). Der Fahrer kalkuliert ihn in seinem Angebot ein. */
export const ASSEMBLY: Record<string, { label: string; sides: number }> = {
  none: { label: 'Keine Montage', sides: 0 },
  disassemble: { label: 'Abbau beim Abholen', sides: 1 },
  assemble: { label: 'Aufbau beim Liefern', sides: 1 },
  both: { label: 'Abbau und Aufbau', sides: 2 },
};
export const ASSEMBLY_HINT_EUR = 15, ASSEMBLY_MIN_EUR = 8;
const assemblySides = (o: Row) => ASSEMBLY[o.assembly ?? 'none']?.sides ?? 0;
export function assemblyFrom(b: Record<string, any>, category: string) {
  const a = b.assembly === undefined || b.assembly === null || b.assembly === '' ? 'none' : String(b.assembly);
  if (!ASSEMBLY[a]) fail(400, 'validation', 'Unbekannte Montage-Option.');
  if (a !== 'none' && category !== 'Möbel') fail(400, 'assembly_category', 'Abbau und Aufbau gibt es nur für Möbel.');
  return a;
}
export const assemblyOut = (o: Row) => { const a = o.assembly ?? 'none'; return a === 'none' ? null : { kind: a, label: ASSEMBLY[a].label }; };
export const carryOut = (o: Row) => ({ helpers: o.helpers ?? 0, pickupFloor: o.pickup_floor ?? 0, pickupElevator: !!o.pickup_elevator, dropFloor: o.drop_floor ?? 0, dropElevator: !!o.drop_elevator });
/** Unverbindlicher Richtwert für die Angebotsseite des Kuriers – kein Mindest- oder Höchstpreis (keine Preisvorgaben durch BringMove).
 *  Private Mitnahme mit dem Auto: zusätzlich der Richtwert für die reinen Fahrtkosten (costGuide). */
function priceHintForDriver(o: Row, uid: string, lo: number, hi: number) {
  const km = tripKm(o), guide = withoutTrade(uid) && driverModes(driverRow(uid)).includes('car') ? costGuideCents(km) : null;
  return { min: lo, max: hi, km, costGuide: guide == null ? null : guide / 100, perKm: guide == null ? null : config.costGuideCentsPerKm / 100 };
}
/** Entfernung Abholung → Lieferung (Stadtteil-Mittelpunkte, Luftlinie in km) */
export function tripKm(o: Row): number | null {
  const a = place(o.pickup_zip), b = place(o.drop_zip);
  return a && b ? Math.round(km(a, b) * 10) / 10 : null;
}
const FREE_KM = 4, EURO_PER_KM = 1, MAX_KM_EXTRA = 15;
/** Preisempfehlung (keine Garantie, Fahrer entscheiden frei): Größe + Entfernung über 4 km (1 €/km, max. 15 €)
 *  + 15 € je Helfer + 2 € je Stockwerk ohne Aufzug + 15 € je Montage-Seite (Abbau/Aufbau) */
export function priceHintFor(o: Row, helpers = o.helpers ?? 0): [number, number] {
  const [lo, hi] = PRICE_HINT[o.size];
  const stairs = (o.pickup_elevator ? 0 : Math.max(0, o.pickup_floor ?? 0)) + (o.drop_elevator ? 0 : Math.max(0, o.drop_floor ?? 0));
  const dist = Math.min(MAX_KM_EXTRA, Math.round(Math.max(0, (tripKm(o) ?? 0) - FREE_KM) * EURO_PER_KM));
  // Mehrere Gegenstände: weitere Teile (items.ts) – aus der Anfrage (o.items) oder dem gespeicherten Auftrag
  const items = o.items ?? (o.id ? itemRows(o.id) : null);
  const extra = helpers * 15 + stairs * 2 + dist + assemblySides(o) * ASSEMBLY_HINT_EUR + itemsHintEur(items);
  return [lo + extra, hi + extra];
}
/** Richtwert für Kunden vor dem Veröffentlichen (ohne Anmeldung): gleiche Rechnung wie für Fahrer, als Endpreis in Cent
 *  (Fahrerpreis + Servicegebühr). Unvollständige Angaben (z. B. noch keine PLZ) zählen einfach nicht mit. */
export function estimateFor(b: Record<string, any>, serviceCents: number) {
  // Unvollständige Liste (z. B. noch ohne Bezeichnung) zählt beim Richtwert trotzdem mit Anzahl und Größe
  const items = Array.isArray(b.items) ? b.items.slice(0, 10).map((x: any) => ({ quantity: Math.min(20, Math.max(1, Math.round(Number(x?.quantity) || 1))), size: SIZES.includes(x?.size) ? x.size : 'M' })) : null;
  const size = items?.length ? largestSize(items) : SIZES.includes(b.size) ? b.size : 'M';
  const n = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));
  const a = String(b.assembly ?? 'none');
  const o = { size, helpers: n(b.helpers, 2), pickup_floor: n(b.pickupFloor, 30), drop_floor: n(b.dropFloor, 30), pickup_elevator: b.pickupElevator ? 1 : 0, drop_elevator: b.dropElevator ? 1 : 0,
    pickup_zip: String(b.pickupZip ?? ''), drop_zip: String(b.dropZip ?? ''), assembly: ASSEMBLY[a] && b.category === 'Möbel' ? a : 'none', weight: String(b.weight ?? 'unknown'),
    items, pieces: items?.length ? piecesIn(items) : 1, vehicle_need: looseNeed(b.vehicleNeed) };
  const [lo, hi] = priceHintFor(o); const km = tripKm(o);
  return { min: lo * 100 + serviceCents, max: hi * 100 + serviceCents, km, modes: orderModes(o, km) };
}

/** Wie viele Kuriere würden wir gerade anfragen? (POST /api/orders/fit, cargo.ts) Nur eine Zahl, nie Namen.
 *  Gleiche Regeln wie die Meldung beim Veröffentlichen (fittingCouriers). Ohne gültige Abhol-PLZ: null. */
export function couriersFor(b: Record<string, any>, uid: string | null) {
  const zip = String(b.pickupZip ?? '');
  if (!/^\d{5}$/.test(zip) || !place(zip)) return { couriers: null };
  const items = Array.isArray(b.items) ? b.items.slice(0, 10).map((x: any) => ({ quantity: Math.min(20, Math.max(1, Math.round(Number(x?.quantity) || 1))), size: SIZES.includes(x?.size) ? x.size : 'M' })) : null;
  const size = items?.length ? largestSize(items) : SIZES.includes(b.size) ? b.size : 'M';
  const n = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));
  const a = String(b.assembly ?? 'none');
  let dims = null; try { dims = dimsFrom(b); } catch { dims = null; }
  const date = typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) && SLOTS.includes(b.slot) ? b.date : null;
  const dz = /^\d{5}$/.test(String(b.dropZip ?? '')) && place(String(b.dropZip)) ? String(b.dropZip) : zip;
  const o = { id: null, customer_id: uid, size, helpers: n(b.helpers, 2), pickup_zip: zip, drop_zip: dz, assembly: ASSEMBLY[a] && b.category === 'Möbel' ? a : 'none', weight: String(b.weight ?? 'unknown'),
    items, pieces: items?.length ? piecesIn(items) : 1, vehicle_need: looseNeed(b.vehicleNeed), dims, win_date: date, win_slot: date ? b.slot : null };
  return { couriers: fittingCouriers(o).length, checkedDims: !!dims, checkedTime: !!date };
}

/** Angaben zu einer Anfrage prüfen – gleiche Regeln beim Anlegen und beim Bearbeiten */
function readRequest(auth: Auth, b: Record<string, any>, ex: ReturnType<typeof expressFrom>) {
  // Mehrere Gegenstände: Titel und Größe ergeben sich aus der Liste (größte Position), sonst wie bisher
  const items = itemsFrom(b.items);
  const title = items ? itemsTitle(items) : str(b, 'title', { max: 80 }); checkTitle(title);
  const notes = str(b, 'notes', { optional: true, max: 300 });
  assertNoContact(title, 'der Bezeichnung'); assertNoContact(notes || '', 'den Hinweisen'); // sehen alle Kuriere vor der Buchung
  const category = str(b, 'category'); if (!CATEGORIES.includes(category)) fail(400, 'validation', 'Unbekannte Kategorie.');
  const size = items ? largestSize(items) : str(b, 'size'); if (!SIZES.includes(size as any)) fail(400, 'validation', 'Unbekannte Größe.');
  // Warenwert ist optional (0 = keine Angabe); eine Obergrenze gilt nur, wenn MAX_VALUE_CENTS > 0
  const raw = b.value === undefined || b.value === null ? '' : String(b.value).trim().replace(',', '.');
  const value = raw === '' ? 0 : Math.round(Number(raw) * 100);
  if (!Number.isFinite(value) || value < 0 || value > 1_000_000_00) fail(400, 'validation', 'Bitte prüfe den Warenwert.');
  if (MAX_VALUE_CENTS && value > MAX_VALUE_CENTS) fail(400, 'value_too_high', `Aktuell sind nur Gegenstände bis ${MAX_VALUE_CENTS / 100} € Warenwert möglich.`);
  const pStreet = street(b, 'pickupStreet', 'Abholung'), pZip = str(b, 'pickupZip'), pD = servicedDistrict(pZip, 'Abholung');
  const dStreet = street(b, 'dropStreet', 'Lieferung'), dZip = str(b, 'dropZip'), dD = servicedDistrict(dZip, 'Lieferung');
  // Verkäufer: Name (für die Klingel) und Handynummer sind freiwillig. Ohne Nummer geht keine SMS raus –
  // der Kunde gibt den Abholcode dann selbst weiter (z. B. im Kleinanzeigen-Chat), siehe confirmWithOffer.
  const seller = str(b, 'sellerName', { optional: true, max: 80 });
  const sellerPhoneRaw = str(b, 'sellerPhone', { optional: true, max: 40 });
  const sellerPhone = sellerPhoneRaw ? normPhone(sellerPhoneRaw) : '';
  // Sofort-Transport: Termin ergibt sich aus der Uhrzeit (heute, nächste 2 Stunden), sonst wie bisher das gewählte Zeitfenster
  const date = ex ? ex.date : str(b, 'date'), slot = ex ? ex.slot : str(b, 'slot');
  if (!ex && !slotAvailable(date, slot)) fail(400, 'slot', 'Bitte wähle ein gültiges Zeitfenster.');
  const c = carryFrom(b);
  const weight = weightFrom(b.weight), ad = adUrl(b.adUrl);
  const assembly = assemblyFrom(b, category);
  return { items, title, notes, category, size, value, pStreet, pZip, pD, dStreet, dZip, dD, seller, sellerPhone, date, slot, c, weight, ad, assembly };
}
const uploadsFrom = (auth: Auth, b: Record<string, any>) => (Array.isArray(b.photoIds) ? b.photoIds.slice(0, 3) : [])
  .map((pid: any) => one('SELECT id, file FROM uploads WHERE id = ? AND user_id = ?', String(pid ?? ''), auth.userId) ?? fail(400, 'upload', 'Foto nicht gefunden.')) as Row[];
/** Unklare Bezeichnung („Messer“): Die App fragt nach und schickt itemOk mit, sonst sieht sich das Team die Anfrage an */
const unclearNames = (title: string, items: ReturnType<typeof itemsFrom>) => (items ? items.map(i => i.name) : [title]).filter(n => itemRule(n)?.kind === 'ask');
const saveExtras = (oid: string, r: ReturnType<typeof readRequest>) => run('UPDATE orders SET helpers = ?, pickup_floor = ?, pickup_elevator = ?, drop_floor = ?, drop_elevator = ?, weight = ?, ad_url = ?, assembly = ? WHERE id = ?',
  r.c.helpers, r.c.pickupFloor, r.c.pickupElevator ? 1 : 0, r.c.dropFloor, r.c.dropElevator ? 1 : 0, r.weight, r.ad, r.assembly, oid);
const savePhotos = (oid: string, ups: Row[]) => ups.forEach(up => run(`INSERT INTO order_photos (id,order_id,upload_id,kind,created_at) VALUES (?,?,?, 'listing', ?)`, id('p'), oid, up.id, now()));

export function createOrder(auth: Auth, b: Record<string, any>) {
  // Kunden: nur bestätigte Handynummer, keine Ausweisprüfung (Entscheidung Eigentümer 08.12.2026)
  const u = one('SELECT email, phone_verified FROM users WHERE id = ?', auth.userId)!;
  if (config.contactCheck && !u.phone_verified && !phoneExempt(u.email)) fail(403, 'registration_incomplete', 'Bestätige zuerst deine Handynummer.');
  const ex = expressFrom(b, !!b.listingId);
  const r = readRequest(auth, b, ex), { items, title, category, size, date, slot, c } = r;
  if (r.assembly !== 'none' && b.listingId) fail(400, 'listing_assembly', 'Festpreis-Angebote enthalten keinen Abbau/Aufbau. Frag die Montage als normale Anfrage an.');
  // Direktbuchung über ein Fahrer-Angebot (Festpreis): nur dieser Anbieter sieht die Anfrage
  if (b.listingId) requireWithdrawalConsent(b);
  const listing = b.listingId ? checkDirectBooking(String(b.listingId), auth.userId, { size, pickupZip: r.pZip, dropZip: r.dZip, helpers: c.helpers, date, slot, weight: r.weight, pieces: items ? piecesIn(items) : 1 }) : null;
  const wish = wishFrom(b, listing != null);
  const need = needFrom(b, size, items, listing != null);
  const recipient = recipientFrom(b, auth.userId, listing != null);
  const details = detailsFrom(b, category), dims = dimsFrom(b);
  const ups = uploadsFrom(auth, b), unclear = unclearNames(title, items);
  const oid = id('o');
  tx(() => {
    run(`INSERT INTO orders (id,customer_id,title,category,size,value_cents,image,pickup_street,pickup_zip,pickup_district,seller_name,seller_phone,drop_street,drop_zip,drop_district,notes,win_date,win_slot,status,pickup_code,delivery_code,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'open',?,?,?)`,
      oid, auth.userId, title, category, size, r.value, ups[0]?.file ?? null, r.pStreet, r.pZip, r.pD.name, r.seller, r.sellerPhone, r.dStreet, r.dZip, r.dD.name, r.notes, date, slot, code6(), secureCode4(), now()); // Abholcode 6-stellig, Übergabe-Code 4-stellig
    saveExtras(oid, r);
    if (wish != null) run('UPDATE orders SET wish_price_cents = ? WHERE id = ?', wish, oid);
    savePhotos(oid, ups);
    if (isMulti(items)) saveItems(oid, items);
    if (need) saveNeed(oid, need);
    if (ex) saveExpress(oid, ex);
    if (recipient) saveRecipient(oid, recipient);
    if (details) saveDetails(oid, details);
    if (dims) saveDims(oid, dims);
    if (unclear.length && b.itemOk !== true) unclearItem(auth.userId, oid, unclear);
    if (listing) {
      run('UPDATE orders SET listing_id = ?, direct_driver_id = ?, withdrawal_consent_at = ? WHERE id = ?', listing.id, listing.driver_id, now(), oid);
      event(oid, `Direkt gebucht: „${listing.title}“ zum Preis von ${offerPrice(listing.price_cents)}`);
    } else event(oid, ex ? 'Sofort-Anfrage veröffentlicht (Angebote 15 Minuten, Lieferung in 2 Stunden)' : 'Anfrage veröffentlicht');
  });
  if (listing) notifyDirectBooking(listing, oid, title, slot);
  // sonst: Fahrer im Umkreis informieren (online, oder offline mit eingeschalteter Benachrichtigung)
  else { const notified = notifyNearby(getOrder(oid), 'new'); return { ...getOrder(oid), notified }; } // Zahl für die Suchanimation nach dem Veröffentlichen
  return getOrder(oid);
}

/** Offene Anfrage bearbeiten (App-Test 25.12.2026, Punkt 13): nur solange kein Angebot angenommen ist.
 *  Ausgenommen: Direktbuchung, die noch auf Bestätigung wartet, Sofort-Transport und Transport zu einem Marktplatz-Kauf. */
export const editable = (o: Row) => o.status === 'open' && !o.direct_driver_id && !expressOut(o.id) && !one('SELECT 1 FROM purchases WHERE transport_order_id = ?', o.id);
/** Alles, was Kuriere vor ihrem Angebot sehen. Ändert sich davon etwas, gelten ihre Angebote nicht mehr. */
const courierSees = (oid: string) => {
  const o = getOrder(oid);
  return JSON.stringify([o.title, o.category, o.size, o.value_cents, o.pickup_zip, o.drop_zip, o.notes || '', o.win_date, o.win_slot, o.helpers, o.pickup_floor, o.pickup_elevator, o.drop_floor, o.drop_elevator, o.weight, o.ad_url, o.assembly,
    itemsOut(o)?.list.map((i: any) => [i.name, i.quantity, i.size]) ?? null, needOut(o)?.level ?? null, detailsOut(oid), dimsOut(o), photos(oid, 'listing')]);
};
export function updateOrder(auth: Auth, orderId: string, b: Record<string, any>) {
  const o = getOrder(orderId);
  if (o.customer_id !== auth.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  if (o.status !== 'open') fail(409, 'state', 'Die Anfrage kann nicht mehr geändert werden, weil schon ein Angebot angenommen ist oder sie beendet wurde.');
  if (!editable(o)) fail(409, 'not_editable', 'Diese Anfrage lässt sich nicht ändern. Zieh sie zurück und stell eine neue.');
  const r = readRequest(auth, b, null), need = needFrom(b, r.size, r.items, false), details = detailsFrom(b, r.category), dims = dimsFrom(b), ups = uploadsFrom(auth, b);
  const old = one('SELECT title FROM orders WHERE id = ?', orderId)!.title as string, oldItems = itemsOut(o)?.list.map((i: any) => i.name as string) ?? [old];
  const unclear = unclearNames(r.title, r.items).filter(n => !oldItems.includes(n));
  const before = courierSees(orderId), near = [o.pickup_zip, o.win_date, o.win_slot, o.size].join('|');
  let affected: string[] = [], changed = false;
  tx(() => {
    run(`UPDATE orders SET title = ?, category = ?, size = ?, value_cents = ?, image = ?, pickup_street = ?, pickup_zip = ?, pickup_district = ?, seller_name = ?, seller_phone = ?, drop_street = ?, drop_zip = ?, drop_district = ?, notes = ?, win_date = ?, win_slot = ? WHERE id = ?`,
      r.title, r.category, r.size, r.value, ups[0]?.file ?? null, r.pStreet, r.pZip, r.pD.name, r.seller, r.sellerPhone, r.dStreet, r.dZip, r.dD.name, r.notes, r.date, r.slot, orderId);
    saveExtras(orderId, r);
    run(`DELETE FROM order_photos WHERE order_id = ? AND kind = 'listing'`, orderId); savePhotos(orderId, ups);
    run('DELETE FROM order_items WHERE order_id = ?', orderId); if (isMulti(r.items)) saveItems(orderId, r.items);
    run('DELETE FROM order_vehicle_needs WHERE order_id = ?', orderId); if (need) saveNeed(orderId, need);
    run('DELETE FROM order_details WHERE order_id = ?', orderId); if (details) saveDetails(orderId, details);
    saveDims(orderId, dims);
    if (unclear.length && b.itemOk !== true) unclearItem(auth.userId, orderId, unclear);
    changed = courierSees(orderId) !== before;
    if (!changed) return;
    affected = all(`SELECT driver_id FROM offers WHERE order_id = ? AND status = 'pending'`, orderId).map(f => f.driver_id as string);
    run(`UPDATE offers SET status = 'outdated', updated_at = ? WHERE order_id = ? AND status = 'pending'`, now(), orderId);
    event(orderId, affected.length ? `Anfrage geändert, ${affected.length === 1 ? 'das bisherige Angebot gilt' : `${affected.length} bisherige Angebote gelten`} nicht mehr` : 'Anfrage geändert');
  });
  const n = getOrder(orderId);
  for (const uid of affected) notify(uid, { orderId, type: 'order_changed', title: 'Anfrage geändert', body: `„${n.title}“ hat neue Angaben. Dein Angebot gilt nicht mehr, du kannst ein neues abgeben.`, link: { screen: 'driver/job', params: { id: orderId } } });
  // Neue PLZ, Zeit oder Größe: Jetzt passen vielleicht andere Kuriere. Wer gerade schon eine Mitteilung bekam, bekommt keine zweite.
  if (changed && [n.pickup_zip, n.win_date, n.win_slot, n.size].join('|') !== near) notifyNearby(n, 'changed', affected);
  return n;
}

/** Preis in Mitteilungen an Kunden: immer der Gesamtpreis inkl. Servicegebühr */
const offerPrice = (cents: number) => `${money(customerCents(cents))}${serviceCents() ? ' inkl. Servicegebühr' : ''}`;
/** Höchstbetrag nur als Schutz vor Tippfehlern – sonst sind Preise frei */
export const PRICE_INPUT_MAX_EUR = 2000;
/** Wunschpreis des Kunden (Lieferpreis ohne Servicegebühr): optional, frei wählbar, auf 0,50 € gerundet.
 *  Bei Festpreis-Direktbuchung gilt der Preis des Kuriers. */
function wishFrom(b: Record<string, any>, direct: boolean): number | null {
  if (direct || b.wishPrice === undefined || b.wishPrice === null || b.wishPrice === '') return null;
  const v = Number(String(b.wishPrice).replace(',', '.'));
  if (!Number.isFinite(v) || v < 0 || v > PRICE_INPUT_MAX_EUR) fail(400, 'wish_price', `Bitte gib einen Preis zwischen 0 und ${PRICE_INPUT_MAX_EUR} € ein.`);
  return Math.round(v * 2) * 50;
}

/** Zustimmung zum vorzeitigen Beginn der Vermittlungsleistung (Widerrufsrecht, § 356 Abs. 4 BGB) – Pflicht beim Buchen */
export function requireWithdrawalConsent(b: Record<string, any> | undefined) {
  if (b?.withdrawalConsent !== true) fail(400, 'withdrawal_consent', 'Bitte bestätige den Hinweis zum Widerrufsrecht.');
}
export function acceptOffer(auth: Auth, orderId: string, offerId: string, b: Record<string, any> = {}) {
  const o = getOrder(orderId);
  if (o.customer_id !== auth.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  requireWithdrawalConsent(b);
  if (o.status !== 'open') fail(409, 'state', 'Für diese Anfrage wurde bereits ein Angebot angenommen.');
  assertExpressAccept(orderId);
  const f = one(`SELECT * FROM offers WHERE id = ? AND order_id = ?`, offerId, orderId);
  if (!f || f.status !== 'pending') fail(409, 'offer_gone', 'Dieses Angebot ist nicht mehr verfügbar.');
  const d = driverRow(f!.driver_id)!;
  // Fahrzeugwechsel oder Sperre: nicht mit einem ungeprüften Fahrzeug buchen; das Angebot gilt nach der Prüfung wieder
  if (d.verification !== 'verified') fail(409, 'driver_check', 'Dieser Kurier wird gerade neu geprüft. Bitte wähle ein anderes Angebot oder versuche es später noch einmal.');
  if (!fittingModes(d, o, tripKm(o)).includes(f!.mode ?? 'car')) {
    run(`UPDATE offers SET status = 'withdrawn', updated_at = ? WHERE id = ?`, now(), f!.id);
    fail(409, 'offer_gone', 'Der Kurier kann diesen Transport nicht mehr übernehmen, weil sich sein Fahrzeug geändert hat. Bitte wähle ein anderes Angebot.');
  }
  if (slotTaken(f!.driver_id, o.win_date, o.win_slot, o.id)) {
    run(`UPDATE offers SET status = 'withdrawn', updated_at = ? WHERE id = ?`, now(), f!.id);
    fail(409, 'driver_busy', 'Dieser Kurier ist zu diesem Zeitfenster inzwischen ausgebucht. Bitte wähle ein anderes Angebot.');
  }
  // Private Kuriere: Grenze inzwischen erreicht (privatelimit.ts). Der Kunde erfährt nur, dass das Angebot weg ist.
  if (!limitAllows(f!.driver_id, f!.price_cents)) {
    run(`UPDATE offers SET status = 'withdrawn', updated_at = ? WHERE id = ?`, now(), f!.id);
    fail(409, 'offer_gone', 'Dieses Angebot ist nicht mehr verfügbar. Bitte wähle ein anderes.');
  }
  confirmWithOffer(o, f!, `Angebot von ${userName(f!.driver_id)} angenommen`);
  run('UPDATE orders SET withdrawal_consent_at = ? WHERE id = ?', now(), orderId);
  notify(f!.driver_id, { orderId, type: 'offer_accepted', title: 'Dein Angebot wurde angenommen', body: `${o.title} · Abholung ${o.win_slot} Uhr`, link: { screen: 'driver/ride' }, image: uploadUrl(o.image) ?? undefined, important: true });
  return getOrder(orderId);
}

/** Auftrag mit einem Angebot bestätigen: übrige Angebote ablehnen, Chat starten, Abholcode an den Verkäufer */
function confirmWithOffer(o: Row, f: Row, eventText: string) {
  authorizeOrder(o.id, o.customer_id, customerCents(f.price_cents), f.driver_id); // Gesamtbetrag über die Plattform (scheitert die Zahlung, bleibt alles offen) oder direkt an den Kurier
  const losers = all(`SELECT driver_id FROM offers WHERE order_id = ? AND status = 'pending' AND id != ?`, o.id, f.id);
  tx(() => {
    run(`UPDATE offers SET status = CASE WHEN id = ? THEN 'accepted' ELSE 'rejected' END, updated_at = ? WHERE order_id = ? AND status = 'pending'`, f.id, now(), o.id);
    // Servicegebühr und Provisionssatz werden bei Bestätigung festgeschrieben – spätere Änderungen gelten nur für neue Buchungen
    run(`UPDATE orders SET status = 'confirmed', driver_id = ?, price_cents = ?, service_cents = ?, fee_percent = ?, confirmed_at = ?, reopened = 0 WHERE id = ?`, f.driver_id, f.price_cents, serviceCents(), config.platformFeePercent, now(), o.id);
    // Vereinbart ist die Helferzahl aus dem Angebot
    if (f.helpers != null) run('UPDATE orders SET helpers = ? WHERE id = ?', f.helpers, o.id);
    run('UPDATE orders SET mode = ? WHERE id = ?', f.mode ?? 'car', o.id);
    event(o.id, eventText);
    // Andere offene Angebote des Fahrers im selben Zeitfenster zurückziehen (keine Doppelbuchung)
    if (slotTaken(f.driver_id, o.win_date, o.win_slot)) for (const x of all(`SELECT f.id, f.order_id FROM offers f JOIN orders o2 ON o2.id = f.order_id WHERE f.driver_id = ? AND f.status = 'pending' AND f.order_id != ? AND o2.win_date = ? AND o2.win_slot = ?`, f.driver_id, o.id, o.win_date, o.win_slot)) {
      run(`UPDATE offers SET status = 'withdrawn', updated_at = ? WHERE id = ?`, now(), x.id);
      event(x.order_id, `${userName(f.driver_id)} hat das Angebot zurückgezogen (zu dieser Zeit schon gebucht)`);
    }
    for (const x of afterPrivateBooking(f.driver_id)) event(x.orderId, `${userName(f.driver_id)} hat das Angebot zurückgezogen`);
    postMessage(`order:${o.id}`, null, `Auftrag bestätigt · ${o.title} · ${o.win_slot} Uhr`, true);
  });
  losers.forEach(l => notify(l.driver_id, { type: 'offer_rejected', title: 'Angebot nicht ausgewählt', body: `${o.title}: Der Kunde hat sich für ein anderes Angebot entschieden.` }));
  if (o.seller_phone) void sendSms(o.seller_phone, `BringMove: Ihr Abholcode lautet ${o.pickup_code}. ${userName(f.driver_id)} holt „${o.title}“ ${dayLabel(o.win_date).toLowerCase()} zwischen ${o.win_slot} Uhr ab. Geben Sie den Code erst bei der Übergabe weiter.`);
  emitOrder(o.id, 'confirmed');
  const plain = easyView(o.customer_id);
  if (!o.seller_phone) notify(o.customer_id, { orderId: o.id, type: 'pickup_code', title: plain ? 'Abholcode weitergeben' : 'Abholcode an den Verkäufer weitergeben', body: plain ? `Geben Sie Ihren Abholcode für „${o.title}“ der Person, bei der abgeholt wird. Sie nennt ihn dem Kurier bei der Übergabe.` : `Schick dem Verkäufer deinen Abholcode für „${o.title}“ – z. B. im Kleinanzeigen-Chat. Er nennt ihn dem Kurier bei der Übergabe.`, link: { screen: 'customer/order', params: { id: o.id } }, important: true });
}

/* ---------- Direktbuchung über ein Fahrer-Angebot ---------- */
function directForDriver(auth: Auth, orderId: string) {
  const o = getOrder(orderId)!;
  if (o.direct_driver_id !== auth.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  if (o.status !== 'open') fail(409, 'state', 'Diese Buchung ist nicht mehr offen.');
  return o;
}
/** Anbieter bestätigt die Direktbuchung zum Festpreis des Angebots */
export function acceptDirect(auth: Auth, orderId: string) {
  assertCanWork(auth.userId, false); assertIdentity(auth.userId);
  const o = directForDriver(auth, orderId);
  if (slotTaken(auth.userId, o.win_date, o.win_slot, o.id)) fail(409, 'busy', 'Zu diesem Zeitfenster hast du schon eine Lieferfahrt. Lehne die Buchung ab oder schreib dem Kunden.');
  const l = one('SELECT price_cents, title FROM listings WHERE id = ?', o.listing_id)!;
  const mode = listingMode(o.listing_id).mode;
  assertPrivateLimit(auth.userId, l.price_cents);
  if (!fittingModes(driverRow(auth.userId)!, o, tripKm(o)).includes(mode)) fail(409, 'mode_mismatch', 'Diese Buchung passt nicht mehr zu deinem Fahrzeug oder deiner Transportart. Bitte lehne sie ab, dann sehen sie andere Kuriere.');
  const fid = id('f');
  run(`INSERT INTO offers (id, order_id, driver_id, price_cents, helpers, mode, status, created_at, updated_at) VALUES (?,?,?,?,?,?, 'pending', ?, ?)`, fid, o.id, auth.userId, l.price_cents, o.helpers ?? 0, mode, now(), now());
  confirmWithOffer(o, one('SELECT * FROM offers WHERE id = ?', fid)!, `${userName(auth.userId)} hat die Direktbuchung bestätigt (${offerPrice(l.price_cents)})`);
  notify(o.customer_id, { orderId, type: 'direct_confirmed', title: 'Buchung bestätigt', body: `${userName(auth.userId)} holt „${o.title}“ ${dayLabel(o.win_date).toLowerCase()} zwischen ${o.win_slot} Uhr ab. Vereinbart: ${offerPrice(l.price_cents)}.`, link: { screen: 'customer/order', params: { id: orderId } }, important: true });
  return getOrder(orderId);
}
/** Anbieter lehnt ab: Die Anfrage wird für alle Fahrer im Umkreis veröffentlicht */
export function declineDirect(auth: Auth, orderId: string, b: Record<string, any>) {
  const o = directForDriver(auth, orderId);
  const reason = str(b, 'reason', { optional: true, max: 200 }); assertNoContact(reason || '', 'dem Grund');
  run('UPDATE orders SET direct_driver_id = NULL WHERE id = ?', o.id);
  event(o.id, `${userName(auth.userId)} kann die Direktbuchung nicht übernehmen${reason ? ` (${reason})` : ''} – Anfrage für alle Kuriere veröffentlicht`);
  notify(o.customer_id, { orderId, type: 'direct_declined', title: 'Kurier kann leider nicht', body: `${userName(auth.userId)} kann „${o.title}“ nicht übernehmen${reason ? `: ${reason}` : '.'} Deine Anfrage ist jetzt für alle Kuriere in der Nähe sichtbar.`, link: { screen: 'customer/order', params: { id: orderId } }, important: true });
  notifyNearby(getOrder(o.id), 'new');
  return getOrder(orderId);
}

export function cancelByCustomer(auth: Auth, orderId: string, b: Record<string, any> = {}) {
  const o = getOrder(orderId);
  if (o.customer_id !== auth.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  if (!['open', 'confirmed'].includes(o.status) && !(o.status === 'at_pickup' && pickupIssueOpen(o))) fail(409, 'state', 'Nach der Abholung ist keine Stornierung mehr möglich.');
  const reason = customerReason(b.reason); // freiwillig, nur für das Team (cancelreasons.ts)
  tx(() => {
    run(`UPDATE orders SET status = 'cancelled', cancelled_by = 'customer', cancelled_at = ? WHERE id = ?`, now(), orderId);
    run(`UPDATE offers SET status = 'expired', updated_at = ? WHERE order_id = ? AND status = 'pending'`, now(), orderId);
    event(orderId, o.status === 'open' ? 'Anfrage zurückgezogen' : 'Vom Kunden storniert');
    saveCancelReason(orderId, auth.userId, 'customer', reason, o.status !== 'open');
    if (o.status !== 'open') noteCancellation(o, auth.userId, 'customer');
  });
  if (o.status === 'confirmed' || o.status === 'at_pickup') releaseOrder(orderId);
  if (pickupIssueOpen(o)) run('UPDATE orders SET issue_resolved_at = ? WHERE id = ?', now(), orderId);
  if (o.driver_id) notify(o.driver_id, { orderId, type: 'cancelled', title: 'Auftrag storniert', body: `${o.title} wurde vom Kunden storniert.`, important: true });
  if (o.assigned_driver_id) notify(o.assigned_driver_id, { orderId, type: 'cancelled', title: 'Auftrag storniert', body: `${o.title} wurde vom Kunden storniert.`, important: true });
  emitOrder(orderId, 'cancelled');
  return getOrder(orderId);
}

/** Team nimmt einen gemeldeten Auftrag heraus (moderation.ts) – nur vor der Abholung; der Kunde bekommt den vollen Betrag zurück */
export function blockOrder(orderId: string, reason: string) {
  const o = getOrder(orderId);
  if (!['open', 'confirmed'].includes(o.status)) fail(409, 'state', 'Nach Beginn der Abholung kann der Auftrag nicht mehr gesperrt werden. Sperre bei Bedarf das Konto.');
  tx(() => {
    run(`UPDATE orders SET status = 'cancelled', cancelled_by = 'staff', cancelled_at = ? WHERE id = ?`, now(), orderId);
    run(`UPDATE offers SET status = 'expired', updated_at = ? WHERE order_id = ? AND status = 'pending'`, now(), orderId);
    event(orderId, 'Vom BringMove-Team nach Prüfung einer Meldung beendet');
  });
  if (o.status === 'confirmed') releaseOrder(orderId);
  for (const uid of new Set([o.customer_id, o.driver_id, o.assigned_driver_id].filter(Boolean) as string[]))
    notify(uid, { orderId, type: 'cancelled', title: 'Auftrag vom Team beendet', body: `„${o.title}“ wurde nach Prüfung einer Meldung beendet. Grund: ${reason} Die Entscheidung hat ein Mensch getroffen. Wenn du nicht einverstanden bist, schreib uns im Support-Chat.`, important: true });
  emitOrder(orderId, 'cancelled');
  return getOrder(orderId);
}

export function revealCode(auth: Auth, orderId: string) {
  const o = getOrder(orderId);
  if (o.customer_id !== auth.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  if (o.status !== 'at_dropoff') fail(409, 'state', 'Der Code wird freigegeben, sobald der Kurier am Lieferort ist.');
  run('UPDATE orders SET code_revealed = 1 WHERE id = ?', orderId);
  return getOrder(orderId);
}

export function respondDelay(auth: Auth, orderId: string, accept: boolean) {
  const o = getOrder(orderId);
  if (o.customer_id !== auth.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  const d = one(`SELECT * FROM delays WHERE order_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1`, orderId) ?? fail(409, 'state', 'Keine offene Verspätung.');
  tx(() => {
    run('UPDATE delays SET status = ? WHERE id = ?', accept ? 'accepted' : 'declined', d!.id);
    if (accept) run('UPDATE orders SET win_slot_original = COALESCE(win_slot_original, win_slot), win_slot = ? WHERE id = ?', `ab ${d!.new_time}`, orderId);
    event(orderId, accept ? `Neue Ankunftszeit ${d!.new_time} Uhr bestätigt` : 'Neue Ankunftszeit abgelehnt');
  });
  notify(rideDriverId(o)!, accept
    ? { type: 'delay_accepted', title: 'Neue Zeit bestätigt', body: `${o.title}: Ankunft ${d!.new_time} Uhr ist bestätigt.`, link: { screen: 'driver/ride' }, reminder: true }
    : { type: 'delay_declined', title: 'Neue Zeit abgelehnt', body: `${o.title}: Es gilt das vereinbarte Zeitfenster. Bitte schau in den Chat.`, link: { screen: 'driver/ride' }, important: true });
  return getOrder(orderId);
}

export function rateOrder(auth: Auth, orderId: string, b: Record<string, any>) {
  const o = getOrder(orderId);
  const role = o.customer_id === auth.userId ? 'customer' : canDrive(o, auth.userId) ? 'driver' : fail(404, 'not_found', 'Auftrag nicht gefunden.');
  if (o.status !== 'delivered') fail(409, 'state', 'Bewerten ist erst nach der Übergabe möglich.');
  if (one('SELECT 1 FROM ratings WHERE order_id = ? AND from_role = ?', orderId, role)) fail(409, 'already_rated', 'Du hast bereits bewertet.');
  run('INSERT INTO ratings (order_id, from_role, stars, comment, created_at) VALUES (?,?,?,?,?)', orderId, role, num(b, 'stars', 1, 5), str(b, 'comment', { optional: true, max: 500 }), now());
  return getOrder(orderId);
}

/* ---------- Fahrer ---------- */
export function driverRow(uid: string) { return one('SELECT * FROM drivers WHERE user_id = ?', uid) ?? fail(403, 'forbidden', 'Kein Kurierkonto.'); }
export function assertCanWork(uid: string, needOnline = true) {
  const d = driverRow(uid)!;
  if (d.verification === 'suspended') fail(403, 'suspended', 'Dein Kurierkonto ist vorübergehend gesperrt.');
  if (d.verification !== 'verified') fail(403, 'not_verified', 'Erst nach erfolgreicher Prüfung möglich.');
  if (d.selfie_status !== 'ok') fail(403, 'selfie_due', 'Bitte bestätige zuerst dein Live-Selfie.');
  if (needOnline && !d.online) fail(403, 'offline', 'Geh online, um Angebote abzugeben.');
  return d;
}

export function market(auth: Auth, sort = 'new', everywhere = false) {
  const d = assertCanWork(auth.userId, false);
  if (employerOf(auth.userId)) return [];
  expireOrders();
  const order = sort === 'time' ? 'win_date, win_slot' : sort === 'price' ? 'value_cents' : 'created_at DESC';
  const list = all(`SELECT * FROM orders WHERE status = 'open' AND customer_id != ? AND (direct_driver_id IS NULL OR direct_driver_id = ?) ORDER BY ${order}`, auth.userId, auth.userId)
    .filter(o => offerStatus(o.id, auth.userId) !== 'withdrawn')
    // Testaufträge nur für Testkonten (testorders.ts)
    .filter(o => o.direct_driver_id === auth.userId || testVisible(o, auth.userId))
    // Standard: nur Anfragen im Umkreis, die zu deinen Zeiten passen; „Alle Aufträge“ zeigt alles (mit Hinweis)
    .filter(o => everywhere || o.direct_driver_id === auth.userId || (inRadius(d, o) && fitsSchedule(d, o.win_date, o.win_slot)) || !!offerStatus(o.id, auth.userId))
    // Nur Aufträge, die zu Transportart und Fahrzeug passen (auch bei „Alle Aufträge“)
    .filter(o => o.direct_driver_id === auth.userId || !!offerStatus(o.id, auth.userId) || fittingModes(d, o, tripKm(o)).length > 0)
    .map(o => ({ ...orderView(o, auth), distanceKm: distanceKm(d, o), fitsSchedule: fitsSchedule(d, o.win_date, o.win_slot) }));
  // „Höchster Richtwert“: nur Schätzung, der Kurier nennt seinen Preis selbst (kein Wunschpreis, 23.12.2026)
  const guide = (o: any) => o.priceHint?.costGuide ?? o.priceHint?.max ?? 0;
  return sort === 'distance' ? list.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
    : sort === 'guide' ? list.sort((a, b) => guide(b) - guide(a)) : list;
}
/** „Weitere Aufträge“: alle offenen Anfragen, die market() diesem Kurier nicht zeigt, mit dem Grund (Wunsch Eigentümer 23.12.2026: ansehen darf jeder).
 *  Anbieten geht nur, wenn Fahrzeug oder Transportart passt (makeOffer); gemeldet werden sie nicht (notifyNearby). */
export function marketOthers(auth: Auth, everywhere = false) {
  const shown = new Set((market(auth, 'new', everywhere) as Row[]).map(o => o.id));
  if (employerOf(auth.userId)) return [];
  const d = driverRow(auth.userId)!;
  return all(`SELECT * FROM orders WHERE status = 'open' AND customer_id != ? AND direct_driver_id IS NULL ORDER BY created_at DESC`, auth.userId)
    .filter(o => !shown.has(o.id) && testVisible(o, auth.userId))
    .map(o => {
      const mode = whyNotFit(d, o, tripKm(o));
      const why = mode ? { kind: 'mode', text: mode }
        : offerStatus(o.id, auth.userId) === 'withdrawn' ? { kind: 'withdrawn', text: 'Dein Angebot ist zurückgezogen' }
        : !inRadius(d, o) ? { kind: 'area', text: 'Außerhalb deines Umkreises' } : { kind: 'schedule', text: 'Außerhalb deiner Zeiten' };
      return { ...orderView(o, auth), distanceKm: distanceKm(d, o), why };
    });
}
/** Fahrzeug oder Transportart geändert: offene Angebote zurückziehen, die der Kurier so nicht mehr fahren kann */
export function withdrawUnfit(uid: string) {
  const d = driverRow(uid)!; let n = 0;
  for (const f of all(`SELECT f.id, f.mode, f.order_id FROM offers f JOIN orders o ON o.id = f.order_id WHERE f.driver_id = ? AND f.status = 'pending' AND o.status = 'open'`, uid)) {
    const o = getOrder(f.order_id);
    if (fittingModes(d, o, tripKm(o)).includes(f.mode ?? 'car')) continue;
    run(`UPDATE offers SET status = 'withdrawn', updated_at = ? WHERE id = ?`, now(), f.id);
    event(o.id, `${userName(uid)} hat das Angebot zurückgezogen (Fahrzeug geändert)`); n++;
  }
  return n;
}
/** Anderes Fahrzeug: gebuchte Fahrten müssen damit weiter gehen (nur prüfen, was mit dem bisherigen passte) */
export function assertRidesFit(uid: string, vehicle: { vehicle_type: string; vehicle_model: string | null; vehicle_custom: string | null; vehicle_area: string | null }) {
  const d = driverRow(uid)!, next = { ...d, ...vehicle };
  const o = all(`SELECT * FROM orders WHERE driver_id = ? AND status IN ${RIDE_STATES} ORDER BY win_date, win_slot`, uid)
    .find(x => (x.mode ?? 'car') === 'car' && fittingModes(d, x, tripKm(x)).includes('car') && !fittingModes(next, x, tripKm(x)).includes('car'));
  if (o) fail(409, 'vehicle_booked', `Für „${o.title}“ bist du noch gebucht, und das passt nicht in das neue Fahrzeug. Danach kannst du es wechseln.`);
}
/** Eine Transportart lässt sich erst entfernen, wenn keine gebuchte Fahrt mehr damit läuft */
export function assertModeFree(uid: string, removed: Mode[]) {
  const o = removed.length ? all(`SELECT title, mode FROM orders WHERE driver_id = ? AND status IN ${RIDE_STATES} ORDER BY win_date, win_slot`, uid).find(x => removed.includes(x.mode ?? 'car')) : null;
  if (o) fail(409, 'mode_booked', `Für „${o.title}“ bist du noch gebucht (${MODE_LABEL[(o.mode ?? 'car') as Mode]}). Danach kannst du diese Transportart entfernen.`);
}
const offerStatus = (orderId: string, uid: string) => one('SELECT status FROM offers WHERE order_id = ? AND driver_id = ?', orderId, uid)?.status;

export function makeOffer(auth: Auth, orderId: string, b: Record<string, any>) {
  if (employerOf(auth.userId)) fail(403, 'employee', 'Angebote gibt dein Unternehmen ab. Du bekommst Lieferfahrten zugewiesen.');
  assertCanWork(auth.userId); assertIdentity(auth.userId);
  const o = getOrder(orderId);
  if (o.status !== 'open') fail(409, 'state', 'Dieser Auftrag ist nicht mehr verfügbar.');
  assertExpressOffer(orderId);
  if (o.customer_id === auth.userId) fail(403, 'forbidden', 'Eigene Anfragen können nicht angeboten werden.');
  if (slotTaken(auth.userId, o.win_date, o.win_slot, o.id)) fail(409, 'busy', 'Zu diesem Zeitfenster hast du schon eine Lieferfahrt.');
  const fits = fittingModes(driverRow(auth.userId)!, o, tripKm(o));
  if (!fits.length) fail(409, 'mode_mismatch', 'Dieser Auftrag passt nicht zu deiner Transportart oder deinem Fahrzeug.');
  const mode = b.mode == null || b.mode === '' ? fits[0] : String(b.mode) as Mode;
  if (!fits.includes(mode)) fail(400, 'mode_mismatch', `Mit ${MODE_LABEL[mode] ?? 'dieser Transportart'} kannst du diesen Auftrag nicht übernehmen.`);
  if (o.direct_driver_id) fail(409, 'direct', o.direct_driver_id === auth.userId ? 'Das ist eine Direktbuchung zu deinem Festpreis. Bitte bestätige oder lehne sie ab.' : 'Dieser Auftrag ist nicht mehr verfügbar.');
  // Zwei Wege: „Auftrag annehmen“ = zum Wunschpreis des Kunden (accept: true) oder eigener Preis („Gegenangebot senden“).
  // Preise sind frei – kein Mindest- und kein Höchstpreis (keine Vorgaben durch BringMove, nur unverbindliche Richtwerte).
  const accept = b.accept === true;
  if (accept && o.wish_price_cents == null) fail(409, 'no_wish', 'Für diese Anfrage gibt es keinen Wunschpreis. Bitte nenne deinen Preis.');
  const kind = accept ? 'accept' : 'counter';
  const cents = accept ? o.wish_price_cents as number : Math.round(num(b, 'price', 0, PRICE_INPUT_MAX_EUR) * 2) * 50; // auf 0,50 € runden
  assertPrivateLimit(auth.userId, cents);
  // Helfer, die der Fahrer mitbringt (im Preis enthalten); ohne Angabe wie in der Anfrage
  const helpers = b.helpers === undefined || b.helpers === null || b.helpers === '' ? (o.helpers ?? 0) : Number(b.helpers);
  if (!Number.isInteger(helpers) || helpers < 0 || helpers > 2) fail(400, 'validation', 'Bitte gib an, wie viele Helfer du mitbringst (0–2).');
  const carry = carryPledgeFrom(b, o, helpers);
  const existing = one('SELECT * FROM offers WHERE order_id = ? AND driver_id = ?', orderId, auth.userId);
  if (existing && ['rejected', 'expired'].includes(existing.status)) fail(409, 'state', 'Für diesen Auftrag kannst du kein Angebot mehr abgeben.');
  if (existing) run(`UPDATE offers SET price_cents = ?, helpers = ?, mode = ?, kind = ?, status = 'pending', updated_at = ? WHERE id = ?`, cents, helpers, mode, kind, now(), existing.id);
  const offerId = existing ? existing.id as string : id('f');
  if (!existing) run(`INSERT INTO offers (id, order_id, driver_id, price_cents, helpers, mode, status, created_at, updated_at) VALUES (?,?,?,?,?,?, 'pending', ?, ?)`, offerId, orderId, auth.userId, cents, helpers, mode, now(), now());
  if (!existing) run('UPDATE offers SET kind = ? WHERE id = ?', kind, offerId);
  saveCarryPledge(offerId, carry);
  const name = userName(auth.userId);
  const what = offerPrice(cents);
  const carries = carry ? ` · ${carryPledgeOf(offerId)!.label.replace('Trägt', 'trägt')}` : '';
  event(orderId, `${kind === 'accept' ? 'Zum Wunschpreis angenommen' : kind === 'counter' && o.wish_price_cents != null ? 'Gegenangebot' : 'Angebot'} von ${name}: ${what}${helpersLabel(helpers)}${carries}`); // Verlauf sieht der Kunde
  const n = one(`SELECT COUNT(*) n FROM offers WHERE order_id = ? AND status = 'pending'`, orderId)!.n;
  notify(o.customer_id, { type: 'new_offer', title: `Neues Angebot für ${o.title}`, body: kind === 'accept' ? `${name} übernimmt den Transport zu deinem Wunschpreis (${what}).` : `${name} bietet ${what}${helpersLabel(helpers)} an.`, link: { screen: 'customer/offers', params: { id: orderId, offer: offerId } }, image: uploadUrl(o.image) ?? undefined, orderId });
  return { offerCount: n, order: orderView(getOrder(orderId), auth) };
}
export function withdrawOffer(auth: Auth, orderId: string) {
  const f = one(`SELECT * FROM offers WHERE order_id = ? AND driver_id = ? AND status = 'pending'`, orderId, auth.userId) ?? fail(404, 'not_found', 'Kein offenes Angebot.');
  run(`UPDATE offers SET status = 'withdrawn', updated_at = ? WHERE id = ?`, now(), f!.id);
  event(orderId, `${userName(auth.userId)} hat das Angebot zurückgezogen`);
}

function ownRide(auth: Auth, orderId: string, states: string[]) {
  const o = getOrder(orderId);
  if (!canDrive(o, auth.userId)) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  if (!states.includes(o.status)) fail(409, 'state', 'Dieser Schritt ist gerade nicht möglich.');
  return o;
}
const RIDE_STATES = `('confirmed','at_pickup','in_transit','at_dropoff')`;
/** Aktuelle Fahrt: eine begonnene zuerst, sonst die nächste bestätigte (nach Termin) */
/** Fahrten, die uid selbst fährt: zugewiesen, oder als Vertragspartner ohne Zuweisung */
const MY_RIDES = `(assigned_driver_id = ? OR (driver_id = ? AND assigned_driver_id IS NULL))`;
export function activeRide(uid: string) { return one(`SELECT * FROM orders WHERE ${MY_RIDES} AND status IN ${RIDE_STATES} ORDER BY CASE status WHEN 'confirmed' THEN 1 ELSE 0 END, win_date, win_slot, confirmed_at LIMIT 1`, uid, uid); }
/** Alle bestätigten/laufenden Fahrten eines Fahrers nach Termin */
export function upcomingRides(uid: string) { return all(`SELECT * FROM orders WHERE ${MY_RIDES} AND status IN ${RIDE_STATES} ORDER BY CASE status WHEN 'confirmed' THEN 1 ELSE 0 END, win_date, win_slot, confirmed_at`, uid, uid); }
/** Ist der Fahrer (bzw. das ganze Team eines Unternehmens) zu diesem Termin ausgebucht? (keine Doppelbuchung) */
export function slotTaken(uid: string, date: string, slot: string, exceptOrder?: string) {
  const n = one(`SELECT COUNT(*) n FROM orders WHERE driver_id = ? AND status IN ${RIDE_STATES} AND win_date = ? AND win_slot = ? AND id != ?`, uid, date, slot, exceptOrder ?? '')!.n as number;
  const jobs = one(`SELECT COUNT(*) n FROM service_jobs WHERE provider_id = ? AND status = 'booked' AND day = ? AND slot = ?`, uid, date, slot)!.n as number; // Arbeiten als Helfer (services.ts)
  return n + jobs >= teamCapacity(uid);
}

/** So viele Minuten vor Beginn des Zeitfensters geht „Ich bin am Abholort“ ohne Rückfrage (Vorschlag aus dem App-Test 25.12.2026) */
export const EARLY_PICKUP_MIN = 60;
/** Ab wann ohne Rückfrage; null = jederzeit (Sofort-Transport) */
const arriveFrom = (o: Row): number | null => (expressOf(o.id) ? null : slotStart(o.win_date, o.win_slot) - EARLY_PICKUP_MIN * 60_000);
/** „Ich fahre los“: Kurier ist auf dem Weg zur Abholung. Freiwillig, nur ein Zeitpunkt, kein Standort (location.ts bleibt davon unberührt) */
export function setOff(auth: Auth, orderId: string) {
  const o = ownRide(auth, orderId, ['confirmed']);
  if (o.set_off_at) return o;
  if (!expressOf(o.id) && berlinDate() < o.win_date) fail(409, 'too_early', `Die Abholung ist erst ${dayLabel(o.win_date)}, ${o.win_slot} Uhr vereinbart. Losfahren kannst du an diesem Tag melden.`);
  run('UPDATE orders SET set_off_at = ? WHERE id = ?', now(), orderId); event(orderId, 'Kurier auf dem Weg zur Abholung');
  notify(o.customer_id, { orderId, type: 'on_way', title: `${userName(auth.userId)} ist auf dem Weg`, body: `„${o.title}“ wird jetzt abgeholt.` });
  return getOrder(orderId);
}
/** early = der Kurier hat bestätigt, dass er früher als vereinbart wirklich vor Ort ist */
export function arrivePickup(auth: Auth, orderId: string, b: Record<string, any> = {}) {
  const o = ownRide(auth, orderId, ['confirmed']);
  const from = arriveFrom(o), early = from != null && now() < from;
  if (early && b.early !== true) fail(409, 'too_early', `Die Abholung ist erst ${dayLabel(o.win_date)}, ${o.win_slot} Uhr vereinbart. Ab ${EARLY_PICKUP_MIN} Minuten vorher kannst du bestätigen, dass du da bist.`);
  run(`UPDATE orders SET status = 'at_pickup', at_pickup_at = ? WHERE id = ?`, now(), orderId); event(orderId, early ? 'Kurier am Abholort (früher als vereinbart)' : 'Kurier am Abholort');
  notify(o.customer_id, { type: 'at_pickup', title: `${userName(auth.userId)} ist am Abholort`, body: early ? `Früher als vereinbart (${dayLabel(o.win_date)}, ${o.win_slot} Uhr). Passt das nicht, sag im Chat Bescheid.` : easyView(o.customer_id) ? 'Die Person vor Ort bestätigt die Abholung mit dem Abholcode.' : 'Der Verkäufer bestätigt die Abholung mit seinem Code.', link: { screen: 'customer/order', params: { id: orderId } } });
  return getOrder(orderId);
}

function attachPhotos(auth: Auth, orderId: string, ids: unknown, kind: 'pickup' | 'delivery') {
  if (!Array.isArray(ids) || ids.length < 2) fail(400, 'photos', 'Bitte mache die 2 Pflichtfotos.');
  for (const pid of (ids as string[]).slice(0, 4)) {
    const up = one('SELECT id FROM uploads WHERE id = ? AND user_id = ?', pid, auth.userId) ?? fail(400, 'upload', 'Foto nicht gefunden.');
    run('INSERT INTO order_photos (id,order_id,upload_id,kind,created_at) VALUES (?,?,?,?,?)', id('p'), orderId, up!.id, kind, now());
  }
}
function checkCode(o: Row, given: unknown, field: 'pickup' | 'delivery') {
  const attempts = o[`${field}_attempts`];
  if (attempts >= MAX_CODE_ATTEMPTS) fail(423, 'code_locked', 'Zu viele Fehlversuche. Bitte kontaktiere den Support.');
  if (String(given ?? '').trim() !== o[`${field}_code`]) {
    run(`UPDATE orders SET ${field}_attempts = ${field}_attempts + 1 WHERE id = ?`, o.id);
    const left = MAX_CODE_ATTEMPTS - attempts - 1;
    if (left <= 0) { event(o.id, `${field === 'pickup' ? 'Abholcode' : 'Übergabe-Code'} gesperrt (3 Fehlversuche)`); notify(o.customer_id, { orderId: o.id, type: 'code_locked', title: 'Code-Eingabe gesperrt', body: `Bei „${o.title}“ wurde der Code dreimal falsch eingegeben. Der Support meldet sich.`, important: true }); }
    fail(400, 'wrong_code', left > 0 ? `Der Code stimmt nicht. Noch ${left} Versuch${left === 1 ? '' : 'e'}.` : 'Zu viele Fehlversuche. Bitte kontaktiere den Support.');
  }
}
/** Code-Sperre aufheben (Support-Konsole, staff.ts → Recht orders.manage).
 *  Nur wenn der Code wirklich gesperrt ist (3 Fehlversuche) und der Auftrag am passenden Ort steht:
 *  Abholcode bei 'at_pickup', Übergabe-Code bei 'at_dropoff'.
 *  renew = false: nur die Fehlversuche zurücksetzen. renew = true: zusätzlich einen neuen Code (crypto.randomInt) erzeugen;
 *  der alte gilt dann nicht mehr. Der Code wird nie zurückgegeben, nie protokolliert und nicht per SMS verschickt
 *  (Entscheidung Eigentümer 20.12.2026): Der Kunde sieht ihn in der App und gibt einen neuen Abholcode selbst an den Verkäufer weiter.
 *  inTx läuft in derselben Transaktion wie die Änderung (Audit-Eintrag): Scheitert er, wird alles zurückgerollt.
 *  Benachrichtigungen gehen erst nach dem erfolgreichen Abschluss der Transaktion raus. */
export function unlockCode(orderId: string, field: 'pickup' | 'delivery', renew: boolean, inTx: () => void) {
  const o = getOrder(orderId);
  const state = field === 'pickup' ? 'at_pickup' : 'at_dropoff';
  if (o.status !== state) fail(409, 'state', field === 'pickup' ? 'Der Abholcode lässt sich nur entsperren, solange der Kurier am Abholort ist.' : 'Der Übergabe-Code lässt sich nur entsperren, solange der Kurier am Lieferort ist.');
  if (o[`${field}_attempts`] < MAX_CODE_ATTEMPTS) fail(409, 'not_locked', 'Dieser Code ist nicht gesperrt.');
  let code = '';
  if (renew) do code = field === 'pickup' ? secureCode6() : secureCode4(); while (code === o[`${field}_code`]);
  const label = field === 'pickup' ? 'Abholcode' : 'Übergabe-Code';
  tx(() => {
    // Bedingte Änderung: Ein zweiter, gleichzeitiger Versuch findet keine Sperre mehr und wird abgewiesen
    const r = renew
      ? run(`UPDATE orders SET ${field}_attempts = 0, ${field}_code = ?${field === 'pickup' ? ', pickup_code_renewed_at = ?' : ''} WHERE id = ? AND status = ? AND ${field}_attempts >= ?`, ...(field === 'pickup' ? [code, now()] : [code]), orderId, state, MAX_CODE_ATTEMPTS)
      : run(`UPDATE orders SET ${field}_attempts = 0 WHERE id = ? AND status = ? AND ${field}_attempts >= ?`, orderId, state, MAX_CODE_ATTEMPTS);
    if (Number(r.changes) !== 1) fail(409, 'not_locked', 'Dieser Code ist nicht gesperrt.');
    event(orderId, `${label}-Sperre vom Support aufgehoben${renew ? ' – neuer Code erzeugt' : ''}`);
    inTx();
  });
  // Ab hier ist alles gespeichert
  const driver = rideDriverId(o);
  if (field === 'pickup') notify(o.customer_id, renew
    ? { orderId, type: 'code_unlocked', title: 'Neuer Abholcode', body: `Für „${o.title}“ gibt es einen neuen Abholcode. ${easyView(o.customer_id) ? 'Sie finden ihn im Auftrag. Geben Sie ihn der Person, bei der abgeholt wird.' : 'Du findest ihn im Auftrag – gib ihn an den Verkäufer weiter.'} Der alte Code gilt nicht mehr.`, link: { screen: 'customer/order', params: { id: orderId } }, important: true }
    : { orderId, type: 'code_unlocked', title: 'Code-Eingabe wieder frei', body: `Bei „${o.title}“ kann der Abholcode wieder eingegeben werden.`, link: { screen: 'customer/order', params: { id: orderId } }, important: true });
  else notify(o.customer_id, renew
    ? { orderId, type: 'code_unlocked', title: 'Neuer Übergabe-Code', body: `Für „${o.title}“ gibt es einen neuen Übergabe-Code. Zeige ihn dem Kurier erst, wenn du deinen Gegenstand geprüft hast. Der alte Code gilt nicht mehr.`, link: { screen: 'customer/code', params: { id: orderId } }, important: true }
    : { orderId, type: 'code_unlocked', title: 'Code-Eingabe wieder frei', body: `Bei „${o.title}“ kann der Übergabe-Code wieder eingegeben werden.`, link: { screen: 'customer/code', params: { id: orderId } }, important: true });
  if (driver) notify(driver, { orderId, type: 'code_unlocked', title: 'Code-Eingabe wieder frei', body: `Bei „${o.title}“ kannst du den ${label} wieder eingeben${renew ? ' – es gibt einen neuen Code, der alte gilt nicht mehr' : ''}.`, link: { screen: 'driver/ride' }, important: true });
  return getOrder(orderId);
}

export function confirmPickup(auth: Auth, orderId: string, b: Record<string, any>) {
  const o = ownRide(auth, orderId, ['at_pickup']);
  // Mehrere Gegenstände: erst alles abhaken (vor dem Code – ein fehlender Haken kostet keinen Versuch)
  const items = requireChecked(orderId, b.checkedItems, 'pickup');
  checkCode(o, b.code, 'pickup');
  tx(() => {
    attachPhotos(auth, orderId, b.photoIds, 'pickup');
    run(`UPDATE orders SET status = 'in_transit', pickup_at = ? WHERE id = ?`, now(), orderId);
    run(`UPDATE delays SET status = 'expired' WHERE order_id = ? AND status = 'pending'`, orderId);
    if (items) markChecked(orderId, 'pickup');
    if (confirmDirect(orderId, 'pickup', b.paid)) event(orderId, 'Kurier hat das Geld erhalten');
    event(orderId, items ? `Abholung bestätigt – alle ${piecesIn(items)} Teile abgehakt` : 'Abholung bestätigt');
  });
  emitOrder(orderId, 'picked_up');
  notify(o.customer_id, { type: 'in_transit', title: 'Dein Gegenstand ist unterwegs', body: `Ankunft voraussichtlich ${hm(trackInfo(getOrder(orderId)).eta!)} Uhr.`, link: { screen: 'customer/track', params: { id: orderId } } });
  return getOrder(orderId);
}
export function arriveDropoff(auth: Auth, orderId: string) {
  const o = ownRide(auth, orderId, ['in_transit']);
  run(`UPDATE orders SET status = 'at_dropoff', at_dropoff_at = ? WHERE id = ?`, now(), orderId); event(orderId, 'Kurier am Lieferort'); endSharingFor(orderId, 'arrived');
  notify(o.customer_id, { type: 'at_dropoff', title: 'Übergabe bestätigen', body: `${userName(auth.userId)} ist am Lieferort. Prüfe deinen Gegenstand und zeige dann den Code.`, link: { screen: 'customer/code', params: { id: orderId } }, important: true });
  return getOrder(orderId);
}
export function confirmDelivery(auth: Auth, orderId: string, b: Record<string, any>) {
  const o = ownRide(auth, orderId, ['at_dropoff']);
  const items = requireChecked(orderId, b.checkedItems, 'delivery');
  checkCode(o, b.code, 'delivery');
  tx(() => {
    attachPhotos(auth, orderId, b.photoIds, 'delivery');
    run(`UPDATE orders SET status = 'delivered', delivered_at = ? WHERE id = ?`, now(), orderId);
    if (items) markChecked(orderId, 'delivery');
    if (confirmDirect(orderId, 'delivery', b.paid)) event(orderId, 'Kurier hat das Geld erhalten');
    event(orderId, items ? `Übergabe bestätigt – alle ${piecesIn(items)} Teile übergeben – Auftrag abgeschlossen` : 'Übergabe bestätigt – Auftrag abgeschlossen');
  });
  captureOrder(orderId); // Zahlung freigeben und aufteilen
  const earning = bookEarning(orderId); // Lieferpreis abzüglich Vermittlungsprovision
  emitOrder(orderId, 'delivered');
  notify(o.customer_id, { orderId, type: 'delivered', title: 'Auftrag abgeschlossen', body: `${o.title} wurde zugestellt. Wie war's?`, link: { screen: 'customer/rate', params: { id: orderId } } });
  notify(auth.userId, { orderId, type: 'delivered', title: 'Lieferfahrt abgeschlossen', body: `${o.title} wurde übergeben. ${money(earning)} verdient.`, link: { screen: 'driver/earnings' } });
  return getOrder(orderId);
}
export function reportDelay(auth: Auth, orderId: string, b: Record<string, any>) {
  const o = ownRide(auth, orderId, ['confirmed', 'at_pickup']);
  const time = str(b, 'time'); if (!/^\d\d:\d\d$/.test(time)) fail(400, 'validation', 'Ungültige Uhrzeit.');
  const reason = str(b, 'reason', { optional: true, max: 200 }); assertNoContact(reason || '', 'dem Grund');
  run(`UPDATE delays SET status = 'replaced' WHERE order_id = ? AND status = 'pending'`, orderId);
  run('INSERT INTO delays (id, order_id, new_time, reason, created_at) VALUES (?,?,?,?,?)', id('d'), orderId, time, reason, now());
  event(orderId, `Verspätung gemeldet: ${time} Uhr`);
  notify(o.customer_id, { type: 'delay', title: `${userName(auth.userId)} verspätet sich`, body: `Neue Ankunftszeit: ${time} Uhr${reason ? ' · ' + reason : ''}`, link: { screen: 'customer/delay', params: { id: orderId } }, reminder: true, important: true });
  return getOrder(orderId);
}
export function cancelByDriver(auth: Auth, orderId: string, b: Record<string, any>) {
  const o = ownRide(auth, orderId, ['confirmed', 'at_pickup']);
  if (o.driver_id !== auth.userId) fail(403, 'employee', 'Stornieren kann nur dein Unternehmen. Melde dich dort oder nutze „Problem melden“.');
  const reason = driverReason(b.reason);
  tx(() => {
    run(`UPDATE offers SET status = 'withdrawn', updated_at = ? WHERE order_id = ? AND driver_id = ?`, now(), orderId, auth.userId);
    // zuvor abgelehnte Angebote werden wieder gültig
    run(`UPDATE offers SET status = 'pending', updated_at = ? WHERE order_id = ? AND status = 'rejected'`, now(), orderId);
    run(`UPDATE orders SET status = 'open', driver_id = NULL, price_cents = NULL, service_cents = NULL, fee_percent = NULL, reopened = 1, confirmed_at = NULL, set_off_at = NULL, at_pickup_at = NULL WHERE id = ?`, orderId);
    run(`UPDATE delays SET status = 'expired' WHERE order_id = ? AND status = 'pending'`, orderId);
    event(orderId, `${userName(auth.userId)} hat storniert${reason ? ` (${CANCEL_REASONS.driver[reason]})` : ''} – Anfrage wieder offen`);
    saveCancelReason(orderId, auth.userId, 'driver', reason, true);
    noteCancellation(o, auth.userId, 'driver');
  });
  releaseOrder(orderId);
  const n = one(`SELECT COUNT(*) n FROM offers WHERE order_id = ? AND status = 'pending'`, orderId)!.n;
  notifyNearby(getOrder(orderId), 'reopened', auth.userId); // wieder frei → Kuriere im Umkreis informieren
  notify(o.customer_id, { orderId, type: 'driver_cancelled', title: 'Kurier hat storniert – deine Anfrage ist wieder offen', body: n ? `Du kannst ein anderes gültiges Angebot auswählen.` : `Wir informieren dich, sobald neue Angebote eingehen.`, link: n ? { screen: 'customer/offers', params: { id: orderId } } : undefined, important: true });
  return getOrder(orderId);
}

/* ---------- Live-Standort / ETA ---------- */
export function trackInfo(o: Row) {
  const pos = sharedPosition(o); // nur mit Freigabe des Kuriers für diesen Auftrag
  const target = ['in_transit', 'at_dropoff'].includes(o.status) ? place(o.drop_zip)! : place(o.pickup_zip)!;
  const start = place(o.pickup_zip)!;
  let eta: number | null = null, progress = 0;
  if (o.status === 'in_transit') {
    const total = km(start, target) || 1;
    if (pos) { const rest = km(pos, target); eta = now() + etaMinutes(rest) * 60_000; progress = Math.max(0, Math.min(0.97, 1 - rest / total)); }
    else { const mins = etaMinutes(total); eta = (o.pickup_at ?? now()) + mins * 60_000; progress = Math.max(0.05, Math.min(0.95, (now() - o.pickup_at) / (mins * 60_000))); }
  } else if (o.status === 'at_dropoff' || o.status === 'delivered') progress = 1;
  return { status: o.status, eta, progress, driverPosition: pos ? { lat: pos.lat, lng: pos.lng } : null, heading: pos?.heading ?? null, from: start, to: target, locationAt: pos?.at ?? null };
}

export const isActive = (s: string) => ACTIVE.includes(s);
export const isRide = (s: string) => RIDE.includes(s);
export { berlinDate };

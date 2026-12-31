/* Datenauskunft (DSGVO Art. 15/20): Nutzer laden ihre eigenen Daten als JSON herunter.
 *
 * Grundsätze:
 * - Nur Daten der anfragenden Person. Von anderen Personen nur, was sie im Auftrag ohnehin sehen
 *   (z. B. Vorname + Initial des Fahrers), keine Telefonnummern Dritter, keine fremden Nachrichten.
 * - Keine Geheimnisse: kein Passwort-Hash, keine Codes, keine vollständige IBAN (nur maskiert).
 * - Prüfunterlagen (Ausweis, Führerschein, Selfie) werden nur aufgezählt; die Bilder selbst gibt das Team auf Anfrage heraus.
 * - Interne Notizen des Supports gehören nicht in den Export (Art. 15 Abs. 4 / Schutz Dritter – mit Anwalt prüfen).
 */
import { handoversOf, topicLabel } from './supportbot.ts';
import { sharingLog } from './location.ts';
import { confirmationsOf } from './trade.ts';
import { yearTotals } from './psttg.ts';
import { hintsOf } from './hints.ts';
import { throttle } from './ratelimit.ts';
import type { FastifyInstance } from 'fastify';
import { all, one } from './db.ts';
import { fail, shortName } from './domain.ts';
import { requireAuth } from './auth.ts';
import { WAITLIST_ROLE } from './waitlist.ts';
import { uploadUrl } from './orders.ts';
import { carryPledgeOf } from './carry.ts';
import { itemRows } from './items.ts';
import { MODE_LABEL } from './modes.ts';
import { listingMode } from './listings.ts';
import { needOut } from './vehicleneed.ts';
import { expressOut } from './express.ts';
import { recipientOut } from './recipients.ts';
import { detailsOut } from './details.ts';
import { cancelReasonsBy } from './cancelreasons.ts';
import { watchBy } from './watch.ts';
import { privateLimitOut } from './privatelimit.ts';
import { orderCustomerCents } from './pricing.ts';
import { marketExport } from './market.ts';
import { businessExport } from './business.ts';
import { shopExport } from './shops.ts';
import { isShopAccount, phoneOf } from './shopaccount.ts';
import { groupsExport } from './groups.ts';
import { peopleExport } from './people.ts';
import { servicesExport } from './services.ts';
import { nearbyExport } from './nearby.ts';
import { adsExport } from './bizads.ts';
import { localExport, localFollowsExport } from './local.ts';
import { orderMoney } from './refunds.ts';

const iso = (ms?: number | null) => (ms ? new Date(ms).toISOString() : null);
const euro = (cents?: number | null) => (cents == null ? null : cents / 100);
const person = (uid?: string | null) => { if (!uid) return null; const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid); return u ? shortName(u.first_name, u.last_name) : null; };

/** Erstattungen und Rückforderungen zu einer Fahrt (nur Felder, wenn es welche gibt) */
function erstattungFahrer(o: any) {
  const m = orderMoney(o);
  if (!m.refunds.length) return {};
  return { provisionAktuell: euro(m.feeNetCents), verdienstAktuell: euro(m.earningNetCents), verdienstInPruefung: euro(m.earningInReviewCents),
    erstattungen: m.refunds.map(r => ({ betrag: r.amount, verantwortung: r.liabilityLabel, grund: r.reason, am: iso(r.at),
      rueckforderung: r.claim ? { betrag: r.claim.amount, status: r.claim.statusLabel, begruendung: r.claim.reason, belege: r.claim.evidence, entscheidung: r.claim.decisionNote,
        widerspruch: r.claim.disputeText, zustimmungVerrechnung: iso(r.claim.offsetConsentAt) } : null })) };
}
const erstattungKunde = (o: any) => { const m = orderMoney(o); return m.refunds.length ? { erstattet: euro(m.refundedCents), erstattungen: m.refunds.map(r => ({ betrag: r.amount, am: iso(r.at) })) } : {}; };

export function exportUserData(uid: string) {
  const u = one('SELECT * FROM users WHERE id = ?', uid) ?? fail(404, 'not_found', 'Konto nicht gefunden.');
  const d = one('SELECT * FROM drivers WHERE user_id = ?', uid);
  const company = one('SELECT * FROM companies WHERE user_id = ?', uid);
  const asCustomer = all('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at', uid);
  const asDriver = all('SELECT * FROM orders WHERE driver_id = ? ORDER BY created_at', uid);
  const ratingsFor = (o: Record<string, any>, mine: 'customer' | 'driver') => all('SELECT from_role, stars, comment, created_at FROM ratings WHERE order_id = ?', o.id)
    .map(r => ({ von: r.from_role === mine ? 'ich' : 'Gegenseite', sterne: r.stars, text: r.comment, am: iso(r.created_at) }));
  const orderCommon = (o: Record<string, any>) => ({
    id: o.id, gegenstand: o.title, kategorie: o.category, groesse: o.size, warenwert: euro(o.value_cents), gewicht: o.weight, anzeige: o.ad_url,
    abholung: { strasse: o.pickup_street, plz: o.pickup_zip, stadtteil: o.pickup_district, stockwerk: o.pickup_floor, aufzug: !!o.pickup_elevator },
    lieferung: { strasse: o.drop_street, plz: o.drop_zip, stadtteil: o.drop_district, stockwerk: o.drop_floor, aufzug: !!o.drop_elevator },
    helfer: o.helpers ?? 0, montage: o.assembly && o.assembly !== 'none' ? o.assembly : null, hinweise: o.notes || null,
    fahrzeugwunsch: needOut(o)?.label ?? 'Passend',
    sofort: expressOut(o.id)?.label ?? null,
    zusatzangaben: detailsOut(o.id, { full: true }),
    empfaenger: (r => r ? { name: r.name, email: r.email, informiert: iso(r.notifiedAt) } : null)(recipientOut(o.id)),
    gegenstaende: itemRows(o.id).map(i => ({ bezeichnung: i.name, anzahl: i.quantity, groesse: i.size, abgeholt: iso(i.picked_up_at), uebergeben: iso(i.delivered_at) })), zeitfenster: `${o.win_date} ${o.win_slot}`, status: o.status,
    erstellt: iso(o.created_at), bestaetigt: iso(o.confirmed_at), abgeholt: iso(o.pickup_at), zugestellt: iso(o.delivered_at), storniert: iso(o.cancelled_at),
    verlauf: all('SELECT text, created_at FROM order_events WHERE order_id = ? ORDER BY id', o.id).map(e => ({ text: e.text, am: iso(e.created_at) })),
    fotos: all('SELECT p.kind, u.file FROM order_photos p JOIN uploads u ON u.id = p.upload_id WHERE p.order_id = ?', o.id).map(p => ({ art: p.kind, url: uploadUrl(p.file) })),
  });

  return {
    hinweis: 'Datenauskunft nach Art. 15 und 20 DSGVO. Enthält die Daten, die BringMove zu deinem Konto gespeichert hat. Fragen: bringmove.de@gmail.com',
    erstellt: new Date().toISOString(),
    gemerkteAuftraege: all('SELECT order_id, saved_at FROM order_saved WHERE driver_id = ? ORDER BY saved_at', u.id).map(r => ({ auftrag: r.order_id, gemerkt: new Date(r.saved_at).toISOString() })),
    konto: {
      id: u.id, kontoart: u.role === 'driver' ? (d?.account_type === 'company' ? 'Transportunternehmen' : 'Kurier') : u.role === 'admin' ? 'Mitarbeiter' : 'Kunde',
      email: u.email, emailBestaetigt: !!u.email_verified, vorname: u.first_name, zweiterVorname: u.middle_name, nachname: u.last_name,
      telefon: phoneOf(u), telefonBestaetigt: !!u.phone_verified, geburtsdatum: u.birth_date, identitaet: u.identity_status,
      profilbild: u.avatar_upload ? uploadUrl(one('SELECT file FROM uploads WHERE id = ?', u.avatar_upload)?.file) : null,
      ueberMich: u.bio ?? null,
      einstellungen: JSON.parse(u.settings || '{}'), agbAkzeptiert: iso(u.terms_accepted_at), angelegt: iso(u.created_at), gesperrt: iso(u.blocked_at),
    },
    adressen: all('SELECT label, street, zip, district, floor, elevator FROM addresses WHERE user_id = ?', uid)
      .map(a => ({ bezeichnung: a.label, strasse: a.street, plz: a.zip, stadtteil: a.district, stockwerk: a.floor, aufzug: !!a.elevator })),
    sitzungen: all('SELECT device, created_at, last_seen_at, revoked FROM sessions WHERE user_id = ? ORDER BY created_at', uid)
      .map(s => ({ geraet: s.device, angemeldet: iso(s.created_at), zuletztAktiv: iso(s.last_seen_at), beendet: !!s.revoked })),
    fahrer: d ? {
      pruefung: d.verification, ablehnungsgrund: d.reject_reason, selfie: d.selfie_status, letztesSelfie: iso(d.last_selfie_at),
      fahrzeug: { klasse: d.vehicle_type, modell: d.vehicle_model, eigenesFahrzeug: d.vehicle_custom, kennzeichen: d.vehicle_plate, ladeflaeche: d.vehicle_area },
      einsatzgebiet: { plz: d.base_zip, umkreisKm: d.radius_km, auchOffline: !!d.notify_offline },
      verfuegbarkeit: { festeZeiten: !!d.availability_limited, zeiten: d.availability ? JSON.parse(d.availability) : {}, abwesendVon: d.away_from, abwesendBis: d.away_until },
      // Live-Standort: nur mit Freigabe je Auftrag. Einen Verlauf gibt es nicht, nur die letzte Position einer laufenden Freigabe
      liveStandort: {
        aktuellePosition: all('SELECT lat, lng, located_at FROM location_shares WHERE user_id = ? AND ended_at IS NULL AND lat IS NOT NULL', uid).map(p => ({ lat: p.lat, lng: p.lng, am: iso(p.located_at) }))[0] ?? null,
        freigaben: sharingLog(uid).map(s => ({ auftrag: s.orderId, gegenstand: s.title, textfassung: s.version, wortlaut: s.text, von: iso(s.startedAt), bis: iso(s.endedAt), grund: s.endReason })),
      },
      pruefunterlagen: all('SELECT kind, created_at FROM driver_documents WHERE user_id = ? ORDER BY created_at', uid).map(x => ({ art: x.kind, hochgeladen: iso(x.created_at) })),
      bestaetigungen: confirmationsOf(uid).map(c => ({ checkbox: c.key, textfassung: c.version, wortlaut: c.text, status: c.status === 'commercial' ? 'gewerblich' : 'privat', am: iso(c.at) })),
      jahressummen: yearTotals(uid).map(y => ({ jahr: y.year, auftraege: y.transactions, umsatz: y.revenue, provision: y.fee, trinkgeld: y.tips })),
      hinweise: hintsOf(uid).map(h => ({ jahr: h.year, stufe: h.stage, titel: h.title, text: h.text, erstellt: iso(h.at), gelesen: iso(h.confirmedAt) })),
    } : null,
    unternehmen: company ? {
      name: company.name, rechtsform: company.legal_form, anschrift: [company.street, company.zip, company.city].filter(Boolean).join(', '),
      ustId: company.vat_id, steuernummer: company.tax_no, register: [company.register_court, company.register_no].filter(Boolean).join(' '),
      flotte: company.fleet_size, ueber35t: !!company.heavy_vehicles, lizenz: company.license_no, versicherungBestaetigt: !!company.insurance_confirmed, eingereicht: iso(company.submitted_at),
    } : null,
    auftraegeAlsKunde: asCustomer.map(o => ({
      ...orderCommon(o), verkaeufer: { name: o.seller_name || null, telefon: o.seller_phone || null },
      preis: euro(orderCustomerCents(o)), fahrer: person(o.driver_id), ...erstattungKunde(o), bewertungen: ratingsFor(o, 'customer'),
      zahlungen: all('SELECT amount_cents, status, provider, test, created_at FROM payments WHERE order_id = ? ORDER BY created_at', o.id)
        .map(p => ({ betrag: euro(p.amount_cents), status: p.status, anbieter: p.provider, testzahlung: !!p.test, am: iso(p.created_at) })),
      direktzahlungen: all('SELECT amount_cents, paid_at, created_at FROM direct_payments WHERE order_id = ?', o.id).map(p => ({ betrag: euro(p.amount_cents), gebucht: iso(p.created_at), vomKurierBestaetigt: iso(p.paid_at) })),
      trinkgeld: all('SELECT amount_cents, test, created_at FROM order_tips WHERE order_id = ?', o.id).map(t => ({ betrag: euro(t.amount_cents), testzahlung: !!t.test, am: iso(t.created_at) })),
    })),
    auftraegeAlsFahrer: asDriver.map(o => ({
      ...orderCommon(o), kunde: person(o.customer_id), preis: euro(o.price_cents), provision: euro(o.fee_cents), verdienst: euro(o.driver_earning_cents), ...erstattungFahrer(o), bewertungen: ratingsFor(o, 'driver'),
    })),
    zahlungswegeAlsKurier: all('SELECT methods, updated_at FROM courier_pay_methods WHERE user_id = ?', uid).map(p => ({ wege: p.methods, geaendert: iso(p.updated_at) }))[0] ?? null,
    stornogruende: cancelReasonsBy(uid),
    auffaelligkeiten: watchBy(uid),
    privatOhneGewerbe: privateLimitOut(uid),
    angebote: all('SELECT f.id, f.order_id, f.price_cents, f.helpers, f.status, f.created_at, o.title FROM offers f JOIN orders o ON o.id = f.order_id WHERE f.driver_id = ? ORDER BY f.created_at', uid)
      .map(f => ({ auftrag: f.order_id, gegenstand: f.title, preis: euro(f.price_cents), helfer: f.helpers, tragen: carryPledgeOf(f.id)?.label ?? null, status: f.status, am: iso(f.created_at) })),
    festpreisAngebote: all('SELECT * FROM listings WHERE driver_id = ? ORDER BY created_at', uid)
      .map(l => ({ id: l.id, titel: l.title, beschreibung: l.description, preis: euro(l.price_cents), maxGroesse: l.max_size, transportart: MODE_LABEL[listingMode(l.id).mode], helfer: l.helpers, aktiv: !!l.active && !l.deleted_at, angelegt: iso(l.created_at) })),
    nachrichten: all('SELECT thread, body, created_at FROM messages WHERE sender_id = ? ORDER BY created_at', uid)
      .map(m => ({ unterhaltung: m.thread, text: m.body, am: iso(m.created_at) })),
    benachrichtigungen: all('SELECT type, title, body, read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at', uid)
      .map(n => ({ art: n.type, titel: n.title, text: n.body, gelesen: !!n.read, am: iso(n.created_at) })),
    supportUebergaben: handoversOf(uid).map(h => ({ thema: topicLabel(h.topic), auftrag: h.order_id, dringlichkeit: h.priority, erstellt: iso(h.created_at), angenommen: h.answered_at ? iso(h.answered_at) : null })),
    supportFaelle: all('SELECT * FROM cases WHERE user_id = ? ORDER BY created_at', uid).map(c => ({
      id: c.id, art: c.type, beschreibung: c.description, auftrag: c.order_id, rueckfrage: c.question, antwort: c.answer, erstellt: iso(c.created_at),
      verlauf: all('SELECT text, created_at FROM case_events WHERE case_id = ? ORDER BY id', c.id).map(e => ({ text: e.text, am: iso(e.created_at) })),
    })),
    auszahlungskontoMarktplatz: (() => { const p = one('SELECT holder, iban_masked, updated_at FROM payee_accounts WHERE user_id = ?', uid); return p ? { inhaber: p.holder, iban: p.iban_masked, geaendert: iso(p.updated_at) } : null; })(),
    auszahlungskonto: (() => { const p = one('SELECT holder, iban_masked, updated_at FROM payout_accounts WHERE user_id = ?', uid); return p ? { inhaber: p.holder, iban: p.iban_masked, geaendert: iso(p.updated_at) } : null; })(),
    auszahlungen: all('SELECT amount_cents, status, iban_masked, reference, created_at, paid_at FROM payouts WHERE user_id = ? ORDER BY created_at', uid)
      .map(p => ({ betrag: euro(p.amount_cents), status: p.status, iban: p.iban_masked, verwendungszweck: p.reference, beantragt: iso(p.created_at), bezahlt: iso(p.paid_at) })),
    warteliste: all(`SELECT ${WAITLIST_ROLE} AS role, zip, consent_version, consent_at, created_at, confirmed_at FROM waitlist WHERE email = ?`, u.email)
      .map(w => ({ rolle: w.role, plz: w.zip, einwilligung: w.consent_version, einwilligungAm: iso(w.consent_at), eingetragen: iso(w.created_at), bestaetigt: iso(w.confirmed_at) })),
    marktplatz: marketExport(uid),
    haendlerprofil: businessExport(uid),
    kontoFuerGeschaeft: isShopAccount(uid),
    laeden: shopExport(uid),
    webseite: localExport(uid), anzeigen: adsExport(uid), ausgeblendetInDerNaehe: nearbyExport(uid),
    helferUndHandwerker: servicesExport(uid),
    gefolgteGeschaefte: localFollowsExport(uid),
    gruppen: { ...groupsExport(uid), ...peopleExport(uid) },
    hochgeladeneDateien: all('SELECT id, mime, created_at FROM uploads WHERE user_id = ? ORDER BY created_at', uid).map(f => ({ id: f.id, typ: f.mime, am: iso(f.created_at) })),
  };
}

export function registerPrivacyRoutes(app: FastifyInstance) {
  app.get('/api/me/export', async (req, reply) => {
    const a = requireAuth(req);
    // Höchstens ein Export pro Konto alle 5 Minuten (Schutz vor Last)
    throttle('export:' + a.userId, 1, 5 * 60_000, 'Du hast deine Daten gerade erst heruntergeladen. Bitte versuche es in ein paar Minuten erneut.');
    reply.header('Cache-Control', 'no-store');
    return exportUserData(a.userId);
  });
}

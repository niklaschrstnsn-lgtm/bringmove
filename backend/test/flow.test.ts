import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
process.env.SEPA_DEBTOR_IBAN = 'DE02120300000000202051';
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');
const { one } = await import('../src/db.ts');
// Echtgeld-Sperre (R-17) für den Auszahlungsablauf dieses Tests öffnen; geprüft wird sie in test/r17-sperre.test.ts
(await import('../src/payouts.ts')).realPayouts.open = true;

const app = await buildApp();
type R = { status: number; body: any };
async function call(method: string, url: string, token?: string, payload?: any): Promise<R> {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  assert.equal(res.statusCode, 200, res.body); return res.json().id as string;
}
const PW = 'Sicher!Passwort1';

async function register(role: string, email: string, first: string) {
  const r = await call('POST', '/auth/register', undefined, { role, email, password: PW, acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${1000000 + Math.floor(Math.random() * 8999999)}` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  (await import('./fixtures.ts')).confirmContact(r.body.user.id);
  return r.body.token as string;
}

test('kompletter Auftragsablauf mit Codes, Fotos und Bewertung', async () => {
  // Kunde registrieren, nur Telefon bestätigen (keine Ausweisprüfung für Kunden)
  const c = await register('customer', 'kunde@test.de', 'Niklas');
  let r = await call('POST', '/orders', c, {});
  assert.equal(r.body.error, 'registration_incomplete');
  r = await call('POST', '/me/phone/send-code', c, {}); assert.equal(r.status, 200);
  assert.equal((await call('POST', '/me/phone/verify', c, { code: '000000' })).body.error, 'wrong_code');
  r = await call('POST', '/me/phone/verify', c, { code: r.body.devCode }); assert.equal(r.body.phoneVerified, true);
  assert.equal(r.body.identityStatus, 'none', 'Kunde ohne Ausweis');
  assert.deepEqual(r.body.registration, { steps: 2, done: 2 });

  // Fahrer registrieren, Onboarding, Admin-Freigabe
  const d = await register('driver', 'fahrer@test.de', 'Jonas');
  const d2 = await register('driver', 'fahrer2@test.de', 'Murat');
  for (const t of [d, d2]) {
    assert.equal((await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Jonas', lastName: 'Meier', birthDate: '12.03.1994', vehicleType: 'Kombi', vehiclePlate: 'DA-BM 204', idPhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) })).body.error, 'license', 'Führerschein ist Pflicht');
    r = await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Jonas', lastName: 'Meier', birthDate: '12.03.1994', vehicleType: 'Kombi', vehiclePlate: 'DA-BM 204', idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
    assert.equal(r.body.driver.verification, 'pending');
    assert.equal((await call('POST', '/driver/online', t, { online: true })).body.error, 'not_verified');
    await call('POST', `/admin/drivers/${r.body.id}/verify`);
    r = await call('POST', '/driver/online', t, { online: true }); assert.equal(r.body.driver.online, true);
  }

  // Validierung
  const base = { title: 'Grauer Sessel', category: 'Möbel', size: 'M', value: 65, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Frankfurter Landstraße 88', dropZip: '64291', date: addDays(berlinDate(), 1), slot: '10:00–12:00' };
  assert.equal((await call('POST', '/orders', c, { ...base, value: -5 })).body.error, 'validation');
  assert.equal((await call('POST', '/orders', c, { ...base, title: 'Katze' })).body.error, 'prohibited');
  assert.equal((await call('POST', '/orders', c, { ...base, dropZip: '60311' })).body.error, 'service_area');
  r = await call('POST', '/orders', c, { ...base, photoIds: [await upload(c)] });
  assert.equal(r.status, 200, JSON.stringify(r.body)); const oid = r.body.id;
  assert.equal(r.body.status, 'open');
  // Suchanimation: genau so viele Kuriere, wie wirklich eine Meldung bekommen haben, und nur in dieser einen Antwort
  assert.equal(r.body.notified, one(`SELECT COUNT(DISTINCT user_id) n FROM notifications WHERE type = 'new_request' AND data LIKE ?`, `%${oid}%`)!.n); assert.ok(r.body.notified >= 1);
  assert.equal((await call('GET', `/orders/${oid}`, c)).body.notified, undefined);

  // Fahrer sieht nur Stadtteil
  r = await call('GET', '/driver/market', d);
  const m = r.body.find((o: any) => o.id === oid); assert.ok(m); assert.equal(m.pickup.street, undefined); assert.equal(m.pickupCode, undefined);
  // Benachrichtigung über neue Anfrage
  assert.ok((await call('GET', '/notifications', d)).body.some((n: any) => n.type === 'new_request'));

  // Zwei Angebote, Kunde nimmt Jonas an
  r = await call('POST', `/orders/${oid}/offer`, d, { price: 22.4 }); assert.equal(r.body.order.myOffer.price, 22.5);
  await call('POST', `/orders/${oid}/offer`, d2, { price: 25 });
  r = await call('GET', `/orders/${oid}/offers`, c); assert.equal(r.body.length, 2); assert.equal(r.body[0].price, 24.5, 'Kunde sieht Endpreis inkl. 2 € Servicegebühr');
  r = await call('POST', `/orders/${oid}/offers/${r.body[0].id}/accept`, c, { withdrawalConsent: true });
  assert.equal(r.body.status, 'confirmed'); assert.equal(r.body.driver.name, 'Jonas M.'); assert.match(r.body.pickupCode, /^\d{6}$/);
  assert.equal(r.body.deliveryCode, null);
  const pickupCode = r.body.pickupCode;
  // SMS an Verkäufer mit Code
  assert.ok((await call('GET', '/admin/sms')).body.some((s: any) => s.body.includes(pickupCode) && s.to_phone === '+4915123456789'));

  // Fahrer sieht Abholadresse, aber Lieferadresse nur als Stadtteil
  r = await call('GET', '/driver/ride', d); assert.equal(r.body.ride.pickup.street, 'Heidelberger Straße 12'); assert.equal(r.body.ride.drop.street, undefined);
  assert.equal((await call('POST', `/orders/${oid}/offer`, d2, { price: 20 })).body.error, 'state');

  // Verspätung
  await call('POST', `/orders/${oid}/delay`, d, { time: '12:30', reason: 'Stau auf der B3.' });
  r = await call('POST', `/orders/${oid}/delay/respond`, c, { accept: true }); assert.equal(r.body.window.slot, 'ab 12:30');

  // Abholung: falscher Code, dann richtig
  await call('POST', `/orders/${oid}/arrive-pickup`, d, { early: true });
  const p1 = await upload(d), p2 = await upload(d);
  r = await call('POST', `/orders/${oid}/confirm-pickup`, d, { code: '111111', photoIds: [p1, p2] });
  assert.equal(r.body.error, 'wrong_code'); assert.match(r.body.message, /Noch 2 Versuche/);
  assert.equal((await call('POST', `/orders/${oid}/confirm-pickup`, d, { code: pickupCode, photoIds: [p1] })).body.error, 'photos');
  r = await call('POST', `/orders/${oid}/confirm-pickup`, d, { code: pickupCode, photoIds: [p1, p2] });
  assert.equal(r.body.status, 'in_transit'); assert.equal(r.body.drop.street, 'Frankfurter Landstraße 88');
  r = await call('GET', `/orders/${oid}/track`, c); assert.ok(r.body.eta > Date.now());
  // Live-Verfolgung: nur mit Freigabe des Kuriers (Einzelheiten in location.test.ts); Fremde sehen nichts
  assert.equal(r.body.driverPosition, null); assert.equal(r.body.sharing, false);
  const consent = (await call('GET', '/driver/location-sharing', d)).body.consent;
  assert.equal((await call('POST', `/orders/${oid}/location-sharing`, d, { share: true, version: consent.version })).status, 200);
  await call('POST', '/driver/location', d, { lat: 49.86512, lng: 8.65234, heading: 10 });
  r = await call('GET', `/orders/${oid}/track`, c);
  assert.deepEqual(r.body.driverPosition, { lat: 49.8651, lng: 8.6523 }); assert.equal(r.body.sharing, true);
  assert.ok(r.body.remainingMin >= 1); assert.equal(r.body.etaSource, 'estimate'); assert.equal(r.body.target, 'drop'); assert.ok(r.body.drop.lat);
  assert.equal((await call('GET', `/orders/${oid}/track`, d2)).status, 404);

  // Übergabe
  assert.equal((await call('GET', `/orders/${oid}/receipt`, c)).body.error, 'not_delivered');
  assert.equal((await call('POST', `/orders/${oid}/reveal-code`, c)).body.error, 'state');
  await call('POST', `/orders/${oid}/arrive-dropoff`, d);
  r = await call('POST', `/orders/${oid}/reveal-code`, c); const deliveryCode = r.body.deliveryCode; assert.match(deliveryCode, /^\d{4}$/, 'Übergabe-Code ist 4-stellig');
  r = await call('POST', `/orders/${oid}/confirm-delivery`, d, { code: deliveryCode, photoIds: [await upload(d), await upload(d)] });
  assert.equal(r.body.status, 'delivered');

  // Beleg: Kunde sieht nur seinen Preis, Fahrer Provision und Auszahlungsbetrag, Fremde nichts
  r = await call('GET', `/orders/${oid}/receipt`, c);
  assert.equal(r.body.price, 24.5); assert.equal(r.body.serviceFee, 2); assert.equal(r.body.fee, undefined); assert.equal(r.body.net, undefined); assert.equal(r.body.role, 'customer'); assert.match(r.body.number, /^BM-\d{4}-/);
  r = await call('GET', `/orders/${oid}/receipt`, d);
  assert.equal(r.body.fee, 2.25); assert.equal(r.body.net, 20.25); assert.equal(r.body.role, 'provider');
  assert.equal((await call('GET', `/orders/${oid}/receipt`, d2)).status, 404);

  // Nach der Zustellung nimmt der Server keinen Standort mehr an
  assert.equal((await call('POST', '/driver/location', d, { lat: 49.87, lng: 8.65 })).body.active, false);
  assert.equal(one('SELECT COUNT(*) n FROM location_shares WHERE lat IS NOT NULL')!.n, 0);

  // E-Mail zum Ereignis: Kunde bekommt „Auftrag abgeschlossen“ mit Auftragsdaten
  const mail = one(`SELECT * FROM email_outbox WHERE to_email = 'kunde@test.de' AND template = 'event' AND subject = 'Auftrag abgeschlossen'`);
  assert.ok(mail, 'E-Mail zur Zustellung'); assert.match(mail!.body_text, /Strecke: .* → /); assert.match(mail!.body_text, /Gesamtpreis inkl. Servicegebühr: 24,50 €/, 'Kunde sieht in der Mail den Endpreis');
  assert.ok(one(`SELECT 1 FROM email_outbox WHERE to_email = 'fahrer@test.de' AND subject = 'Dein Angebot wurde angenommen'`), 'Fahrer bekommt Annahme per E-Mail');

  // Chat ist danach geschlossen
  assert.equal((await call('POST', `/threads/${encodeURIComponent('order:' + oid)}/messages`, c, { body: 'Danke!' })).body.error, 'closed');

  // Bewertung
  r = await call('POST', `/orders/${oid}/rating`, c, { stars: 5, comment: 'Super' }); assert.equal(r.body.myRating.stars, 5);
  assert.equal((await call('POST', `/orders/${oid}/rating`, c, { stars: 4 })).body.error, 'already_rated');
  r = await call('GET', `/drivers/${one(`SELECT id FROM users WHERE email='fahrer@test.de'`)!.id}/reviews`, c);
  assert.equal(r.body.reviews.length, 0, 'erst sichtbar, wenn beide bewertet haben');
  await call('POST', `/orders/${oid}/rating`, d, { stars: 5 });
  r = await call('GET', `/drivers/${r.body.driver.id}/reviews`, c); assert.equal(r.body.reviews.length, 1); assert.equal(r.body.driver.rating, 5);
});

test('Fahrer storniert → Anfrage wieder offen, abgelehnte Angebote wieder gültig', async () => {
  const c = (await call('POST', '/auth/login', undefined, { email: 'kunde@test.de', password: PW })).body.token;
  const d = (await call('POST', '/auth/login', undefined, { email: 'fahrer@test.de', password: PW })).body.token;
  const d2 = (await call('POST', '/auth/login', undefined, { email: 'fahrer2@test.de', password: PW })).body.token;
  const base = { title: 'Kommode', category: 'Möbel', size: 'M', value: 90, pickupStreet: 'Rheinstraße 40', pickupZip: '64283', sellerName: 'Herr Müller', sellerPhone: '0151 9988776', dropStreet: 'Grundstraße 7', dropZip: '64289', date: addDays(berlinDate(), 2), slot: '12:00–14:00' };
  const oid = (await call('POST', '/orders', c, base)).body.id;
  await call('POST', `/orders/${oid}/offer`, d, { price: 30 });
  await call('POST', `/orders/${oid}/offer`, d2, { price: 34 });
  const offers = (await call('GET', `/orders/${oid}/offers`, c)).body;
  await call('POST', `/orders/${oid}/offers/${offers[0].id}/accept`, c, { withdrawalConsent: true });
  assert.equal((await call('DELETE', '/me', c)).body.error, 'active_order');
  const r = await call('POST', `/orders/${oid}/driver-cancel`, d, { reason: 'Fahrzeug defekt' });
  assert.equal(r.body.status, 'open'); assert.equal(r.body.pickup.street, undefined, 'Fahrer sieht danach nur noch die Marktansicht');
  const o = (await call('GET', `/orders/${oid}`, c)).body;
  assert.equal(o.status, 'open'); assert.equal(o.reopened, true); assert.equal(o.offerCount, 1);
  assert.ok((await call('GET', '/notifications', c)).body.some((n: any) => n.type === 'driver_cancelled'));
});

test('Verkäufer ohne Name und Handynummer: keine SMS, Kunde gibt den Abholcode weiter', async () => {
  const c = (await call('POST', '/auth/login', undefined, { email: 'kunde@test.de', password: PW })).body.token;
  const d = (await call('POST', '/auth/login', undefined, { email: 'fahrer@test.de', password: PW })).body.token;
  const { all } = await import('../src/db.ts');
  const smsBefore = all('SELECT id FROM sms_outbox').length;
  const base = { title: 'Stehlampe', category: 'Sonstiges', size: 'S', value: 20, pickupStreet: 'Rheinstraße 40', pickupZip: '64283', dropStreet: 'Grundstraße 7', dropZip: '64289', date: addDays(berlinDate(), 3), slot: '12:00–14:00' };
  // ungültige Nummer wird weiterhin abgelehnt, leere ist erlaubt
  assert.equal((await call('POST', '/orders', c, { ...base, sellerPhone: '123' })).body.error, 'phone');
  const r = await call('POST', '/orders', c, { ...base, sellerName: '', sellerPhone: '' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); const oid = r.body.id;
  assert.equal(r.body.pickup.codeVia, 'customer'); assert.equal(r.body.pickup.sellerPhone, null);
  await call('POST', `/orders/${oid}/offer`, d, { price: 18 });
  const offers = (await call('GET', `/orders/${oid}/offers`, c)).body;
  const acc = await call('POST', `/orders/${oid}/offers/${offers[0].id}/accept`, c, { withdrawalConsent: true });
  assert.equal(acc.body.status, 'confirmed'); assert.match(acc.body.pickupCode, /^\d{6}$/);
  assert.equal(all('SELECT id FROM sms_outbox').length, smsBefore, 'ohne Nummer keine SMS');
  assert.ok((await call('GET', '/notifications', c)).body.some((n: any) => n.type === 'pickup_code'), 'Kunde wird ans Weitergeben erinnert');
  // Fahrer sieht, dass der Code über den Kunden kommt
  assert.equal((await call('GET', `/orders/${oid}`, d)).body.pickup.codeVia, 'customer');
  // Abholung klappt mit dem Code, den der Kunde weitergegeben hat
  await call('POST', `/orders/${oid}/arrive-pickup`, d, { early: true });
  const p = await call('POST', `/orders/${oid}/confirm-pickup`, d, { code: acc.body.pickupCode, photoIds: [await upload(d), await upload(d)] });
  assert.equal(p.body.status, 'in_transit');
});

test('Sitzungen und Konto', async () => {
  const t1 = (await call('POST', '/auth/login', undefined, { email: 'kunde@test.de', password: PW, device: 'iPhone' })).body.token;
  const t2 = (await call('POST', '/auth/login', undefined, { email: 'kunde@test.de', password: PW, device: 'Chrome' })).body.token;
  assert.equal((await call('POST', '/auth/login', undefined, { email: 'kunde@test.de', password: 'falsch' })).status, 401);
  await call('DELETE', '/me/sessions', t1);
  assert.equal((await call('GET', '/me', t2)).status, 401);
  assert.equal((await call('GET', '/me', t1)).status, 200);
  assert.equal((await call('POST', '/me/password', t1, { current: PW, next: 'kurz' })).body.error, 'weak_password');
  const a = await call('POST', '/me/addresses', t1, { label: 'Lieferadresse', street: 'Frankfurter Landstraße 88', zip: '64291' });
  assert.equal(a.body.district, 'Darmstadt-Arheilgen');
  assert.equal((await call('POST', '/me/addresses', t1, { label: 'X', street: 'Zeil 1', zip: '60311' })).body.error, 'service_area');
});

test('Verdienst, Auszahlungskonto und Auszahlung', async () => {
  const d = (await call('POST', '/auth/login', undefined, { email: 'fahrer@test.de', password: PW })).body.token;
  let r = await call('GET', '/driver/earnings', d);
  // 22,50 € Auftrag – 10 % Gebühr = 20,25 €
  assert.equal(r.body.available, 20.25); assert.equal(r.body.items[0].fee, 2.25); assert.equal(r.body.week.total, 20.25); assert.equal(r.body.account, null);
  assert.equal((await call('POST', '/driver/payouts', d)).body.error, 'no_account');
  assert.equal((await call('PUT', '/driver/payout-account', d, { holder: 'Jonas Meier', iban: 'DE89370400440532013000', password: 'falsch' })).body.error, 'wrong_password');
  assert.equal((await call('PUT', '/driver/payout-account', d, { holder: 'Jonas Meier', iban: 'DE89370400440532013001', password: PW })).body.error, 'iban');
  assert.equal((await call('PUT', '/driver/payout-account', d, { holder: 'Max Muster', iban: 'DE89370400440532013000', password: PW })).body.error, 'holder');
  r = await call('PUT', '/driver/payout-account', d, { holder: 'Jonas Meier', iban: 'de89 3704 0044 0532 0130 00', password: PW });
  assert.equal(r.body.iban, 'DE89 •••• •••• 3000');
  r = await call('POST', '/driver/payouts', d); assert.equal(r.body.amount, 20.25); assert.equal(r.body.status, 'requested');
  assert.equal((await call('POST', '/driver/payouts', d)).body.error, 'payout_running');
  assert.equal((await call('GET', '/driver/earnings', d)).body.available, 0);
  // Admin: SEPA-Datei erzeugen, dann als überwiesen markieren (die SEPA-Prüfung gilt immer: nur echte Kundenzahlungen)
  const { markPaymentReal } = await import('./fixtures.ts');
  for (const it of (await call('GET', '/driver/earnings', d)).body.items) markPaymentReal(it.orderId);
  const x = await app.inject({ method: 'GET', url: '/api/admin/payouts.sepa.xml' });
  assert.equal(x.statusCode, 200); assert.match(x.body, /<IBAN>DE89370400440532013000<\/IBAN>/); assert.match(x.body, /<InstdAmt Ccy="EUR">20.25<\/InstdAmt>/);
  assert.equal((await call('GET', '/admin/payouts')).body[0].status, 'processing');
  await call('POST', `/admin/payouts/${r.body.id}/paid`);
  r = await call('GET', '/driver/earnings', d); assert.equal(r.body.payouts[0].status, 'paid');
  assert.ok((await call('GET', '/notifications', d)).body.some((n: any) => n.type === 'payout_paid'));
  assert.equal((await call('POST', '/driver/payouts', d)).body.error, 'too_low');
});

test('CORS erlaubt alle von der App genutzten Methoden', async () => {
  const r = await app.inject({ method: 'OPTIONS', url: '/api/me', headers: { origin: 'http://localhost:8081', 'access-control-request-method': 'PATCH' } });
  assert.match(String(r.headers['access-control-allow-methods']), /PATCH/);
  assert.match(String(r.headers['access-control-allow-methods']), /DELETE/);
  assert.match(String(r.headers['access-control-allow-methods']), /PUT/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.AUTO_APPROVE_IDENTITY = 'true';
const { buildApp } = await import('../src/app.ts');
const { addDays, berlinDate } = await import('../src/domain.ts');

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
  const r = await call('POST', '/auth/register', undefined, { role, email, password: PW, acceptTerms: true, firstName: first, lastName: 'Test', phone: '0151 1234567' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); return { token: r.body.token as string, id: r.body.user.id as string };
}
async function verifiedDriver(email: string, first: string) {
  const d = await register('driver', email, first);
  const t = d.token;
  const r = await call('POST', '/driver/onboarding', t, { firstName: first, lastName: 'Test', birthDate: '12.03.1994', vehicleType: 'Transporter', vehiclePlate: 'DA-BM 204', idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await call('POST', `/admin/drivers/${d.id}/verify`);
  return d;
}
async function verifiedCustomer(email: string) {
  const c = await register('customer', email, 'Kira');
  let r = await call('POST', '/me/phone/send-code', c.token, {});
  r = await call('POST', '/me/phone/verify', c.token, { code: r.body.devCode });
  r = await call('POST', '/me/identity', c.token, { photoIds: [await upload(c.token), await upload(c.token)] });
  assert.equal(r.body.identityStatus, 'verified');
  return c;
}
const order = { title: 'Grauer Sessel', category: 'Möbel', size: 'M', value: 65, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Frankfurter Landstraße 88', dropZip: '64291', date: addDays(berlinDate(), 1), slot: '10:00–12:00' };
const listingBase = { title: 'Kleintransport in Darmstadt', description: 'Sperrige Einzelstücke, sorgfältig verpackt.', price: 29, maxSize: 'M', helpers: 1, zips: 'all' };
const photos = async (t: string) => ({ driverPhotoId: await upload(t), vehiclePhotoId: await upload(t) });

test('Fahrer-Angebot: anlegen, finden, anschreiben, direkt buchen, bestätigen', async () => {
  const unverified = await register('driver', 'neu@fahrer.de', 'Neu');
  assert.equal((await call('POST', '/driver/listings', unverified.token, { ...listingBase, ...(await photos(unverified.token)) })).body.error, 'not_verified');

  const d = await verifiedDriver('jonas@fahrer.de', 'Jonas');
  assert.equal((await call('POST', '/driver/listings', d.token, listingBase)).body.error, 'photos', 'Fotos sind Pflicht');
  const other0 = await verifiedDriver('fremd@fahrer.de', 'Fremd');
  assert.equal((await call('POST', '/driver/listings', d.token, { ...listingBase, ...(await photos(other0.token)) })).body.error, 'photos', 'nur eigene Fotos');
  const listing = { ...listingBase, ...(await photos(d.token)) };
  assert.equal((await call('POST', '/driver/listings', d.token, { ...listing, title: 'Kurz' })).status, 400);
  assert.equal((await call('POST', '/driver/listings', d.token, { ...listing, zips: ['99999'] })).status, 400);
  let r = await call('POST', '/driver/listings', d.token, listing);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const lid = r.body.id as string;
  assert.equal(r.body.price, 29); assert.equal(r.body.area, 'all'); assert.match(r.body.driverPhoto, /\/uploads\//); assert.match(r.body.vehiclePhoto, /\/uploads\//); assert.equal(r.body.bookable, true); assert.equal(r.body.mine, true);

  // Öffentlich sichtbar, auch ohne Anmeldung; Filter nach Größe
  r = await call('GET', '/listings');
  assert.equal(r.body.length, 1); assert.equal(r.body[0].driver.name, 'Jonas T.'); assert.equal(r.body[0].price, 31, 'öffentlich: Endpreis');
  assert.equal((await call('GET', '/listings?size=L')).body.length, 0);

  // Kunde schreibt an
  const c = await verifiedCustomer('kira@kunde.de');
  r = await call('POST', `/listings/${lid}/contact`, c.token);
  const thread = r.body.thread as string;
  assert.equal(thread, `listing:${lid}:${c.id}`);
  assert.equal((await call('POST', `/threads/${encodeURIComponent(thread)}/messages`, c.token, { body: 'Passt ein Sessel mit 90 cm Breite?' })).status, 200);
  r = await call('GET', '/threads', d.token);
  const t = r.body.find((x: any) => x.thread === thread);
  assert.ok(t, 'Fahrer sieht die Unterhaltung'); assert.equal(t.unread, 1); assert.match(t.subtitle, /Kleintransport/);
  assert.equal((await call('POST', `/threads/${encodeURIComponent(thread)}/messages`, d.token, { body: 'Ja, kein Problem.' })).status, 200);
  const other = await verifiedCustomer('fremd@kunde.de');
  assert.equal((await call('GET', `/threads/${encodeURIComponent(thread)}/messages`, other.token)).status, 404, 'fremde Kunden lesen nicht mit');

  // Direktbuchung: Regeln des Angebots
  assert.equal((await call('POST', '/orders', c.token, { ...order, listingId: lid, size: 'L' })).body.error, 'listing_size');
  assert.equal((await call('POST', '/orders', c.token, { ...order, listingId: lid, helpers: 2 })).body.error, 'listing_helpers');
  r = await call('POST', '/orders', c.token, { ...order, listingId: lid, helpers: 1 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const oid = r.body.id as string;
  assert.equal(r.body.direct.waiting, true); assert.equal(r.body.direct.price, 31, 'Kunde sieht Festpreis + 2 € Servicepauschale');

  // Nur dieser Fahrer sieht die Anfrage
  const d2 = await verifiedDriver('murat@fahrer.de', 'Murat');
  await call('POST', '/driver/online', d2.token, { online: true });
  assert.ok(!(await call('GET', '/driver/market?everywhere=1', d2.token)).body.some((o: any) => o.id === oid));
  assert.equal((await call('GET', `/orders/${oid}`, d2.token)).status, 404);
  assert.equal((await call('POST', `/orders/${oid}/offer`, d2.token, { price: 20 })).status, 409);
  assert.ok((await call('GET', '/driver/market', d.token)).body.some((o: any) => o.id === oid), 'gebuchter Fahrer sieht sie');
  await call('POST', '/driver/online', d.token, { online: true });
  assert.equal((await call('POST', `/orders/${oid}/offer`, d.token, { price: 20 })).body.error, 'direct');

  // Bestätigen → Auftrag zum Festpreis
  r = await call('POST', `/orders/${oid}/direct/accept`, d.token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'confirmed'); assert.equal(r.body.price, 29);
  r = await call('GET', `/orders/${oid}`, c.token);
  assert.equal(r.body.driver.name, 'Jonas T.'); assert.equal(r.body.direct.waiting, false); assert.ok(r.body.pickupCode);
  assert.equal(r.body.price, 31, 'Kunde: Endpreis'); assert.equal((await call('GET', `/orders/${oid}`, d.token)).body.price, 29, 'Fahrer: sein Preis');
});

test('Fahrer-Angebot: Ablehnen veröffentlicht die Anfrage für alle; Gebiet und Deaktivieren', async () => {
  const d = await verifiedDriver('lena@fahrer.de', 'Lena');
  const listing = { ...listingBase, ...(await photos(d.token)) };
  let r = await call('POST', '/driver/listings', d.token, { ...listing, zips: ['64283'] });
  const lid = r.body.id as string;
  assert.deepEqual(r.body.area.map((a: any) => a.zip), ['64283']);
  const c = await verifiedCustomer('ole@kunde.de');
  assert.equal((await call('POST', '/orders', c.token, { ...order, listingId: lid })).body.error, 'listing_area');
  r = await call('POST', '/orders', c.token, { ...order, listingId: lid, pickupZip: '64283', dropZip: '64283', dropStreet: 'Rheinstraße 5' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const oid = r.body.id as string;

  r = await call('POST', `/orders/${oid}/direct/decline`, d.token, { reason: 'Kein Termin frei' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call('GET', `/orders/${oid}`, c.token);
  assert.equal(r.body.status, 'open'); assert.equal(r.body.direct.waiting, false);
  const d2 = await verifiedDriver('tim@fahrer.de', 'Tim');
  await call('POST', '/driver/online', d2.token, { online: true });
  assert.equal((await call('POST', `/orders/${oid}/offer`, d2.token, { price: 25 })).status, 200, 'jetzt dürfen alle anbieten');

  // Deaktiviert → nicht mehr gelistet, nicht buchbar
  r = await call('PATCH', `/driver/listings/${lid}`, d.token, { active: false });
  assert.equal(r.body.active, false);
  assert.ok(!(await call('GET', '/listings')).body.some((l: any) => l.id === lid));
  assert.equal((await call('POST', '/orders', c.token, { ...order, listingId: lid, pickupZip: '64283', dropZip: '64283' })).body.error, 'listing_unavailable');
  // Fremde dürfen nicht ändern; Löschen
  assert.equal((await call('PATCH', `/driver/listings/${lid}`, d2.token, { price: 1 })).status, 404);
  assert.equal((await call('DELETE', `/driver/listings/${lid}`, d.token)).status, 200);
  assert.equal((await call('GET', `/listings/${lid}`)).status, 404);
});

test('Höchstens 5 aktive Angebote', async () => {
  const d = await verifiedDriver('max@fahrer.de', 'Max');
  const listing = { ...listingBase, ...(await photos(d.token)) };
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/driver/listings', d.token, { ...listing, title: `Angebot Nummer ${i}` })).status, 200);
  assert.equal((await call('POST', '/driver/listings', d.token, listing)).body.error, 'too_many');
});

test('Fahrzeugkatalog: Modell wählen, Klasse und Ladefläche ergeben sich daraus', async () => {
  const cat = (await call('GET', '/vehicles')).body;
  const vw = cat.brands.find((b: any) => b.brand === 'VW');
  assert.ok(vw.models.some((m: any) => m.id === 'vw-caddy-maxi'));
  const d = await register('driver', 'caddy@fahrer.de', 'Carla');
  const t = d.token;
  const docs = async () => ({ firstName: 'Carla', lastName: 'Test', birthDate: '12.03.1994', vehiclePlate: 'DA-CA 1', idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal((await call('POST', '/driver/onboarding', t, { ...(await docs()), vehicleModel: 'gibt-es-nicht' })).status, 400);
  assert.equal((await call('POST', '/driver/onboarding', t, { ...(await docs()), vehicleModel: 'other', vehicleType: 'Van' })).status, 400, 'anderes Fahrzeug braucht einen Namen');
  let r = await call('POST', '/driver/onboarding', t, { ...(await docs()), vehicleModel: 'vw-caddy-maxi' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.driver.vehicle.name, 'VW Caddy Maxi'); assert.equal(r.body.driver.vehicle.type, 'Van'); assert.equal(r.body.driver.vehicle.fits, 'L');
  assert.match(r.body.driver.vehicle.cargo, /^ca\. 2,3 × 1,3 × 1,3 m$/);
  await call('POST', `/admin/drivers/${d.id}/verify`);
  // Kunden sehen das Modell im Angebot
  r = await call('POST', '/driver/listings', t, { ...listingBase, ...(await photos(t)) });
  assert.equal(r.body.driver.vehicle, 'VW Caddy Maxi'); assert.match(r.body.driver.cargo, /2,3/);
  // Wechsel auf ein anderes Fahrzeug → Neuprüfung
  r = await call('PATCH', '/driver/vehicle', t, { model: 'other', custom: 'Tesla Model Y', type: 'Kombi', plate: 'DA-CA 1', area: 'ca. 1,9 × 1,2 m' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.recheck, true);
  assert.equal(r.body.user.driver.vehicle.name, 'Tesla Model Y'); assert.equal(r.body.user.driver.vehicle.model, 'other');
});

test('Gewichtseinschätzung und Link zur Anzeige', async () => {
  const c = await verifiedCustomer('ad@kunde.de');
  assert.equal((await call('POST', '/orders', c.token, { ...order, weight: 'tonnen' })).status, 400);
  assert.equal((await call('POST', '/orders', c.token, { ...order, adUrl: 'https://boese-seite.example/kleinanzeigen.de' })).body.error, 'ad_url', 'nur bekannte Marktplätze');
  assert.equal((await call('POST', '/orders', c.token, { ...order, adUrl: 'javascript:alert(1)' })).body.error, 'ad_url');
  assert.equal((await call('POST', '/orders', c.token, { ...order, adUrl: 'https://kleinanzeigen.de.evil.example/x' })).body.error, 'ad_url', 'kein Trick mit Subdomain');
  let r = await call('POST', '/orders', c.token, { ...order, weight: 'heavy', adUrl: 'www.kleinanzeigen.de/s-anzeige/sessel/123-88-4977' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.weight, 'heavy');
  assert.equal(r.body.ad.url, 'https://www.kleinanzeigen.de/s-anzeige/sessel/123-88-4977'); assert.equal(r.body.ad.site, 'Kleinanzeigen');
  // Fahrer sieht beides schon vor dem Angebot
  const d = await verifiedDriver('ad@fahrer.de', 'Adam');
  r = await call('GET', `/orders/${r.body.id}`, d.token);
  assert.equal(r.body.weight, 'heavy'); assert.equal(r.body.ad.site, 'Kleinanzeigen');
  // ohne Angaben: null
  r = await call('POST', '/orders', c.token, order);
  assert.equal(r.body.weight, null); assert.equal(r.body.ad, null);
  r = await call('POST', '/orders', c.token, { ...order, adUrl: 'https://m.facebook.com/marketplace/item/42' });
  assert.equal(r.body.ad.site, 'Facebook Marketplace');
});

test('Markt zeigt nur Aufträge, die ins Fahrzeug passen; Preis-Orientierung; Wieder buchen', async () => {
  // Fahrer mit Kleinwagen
  const s = await register('driver', 'polo@fahrer.de', 'Paula');
  const t = s.token;
  let r = await call('POST', '/driver/onboarding', t, { firstName: 'Paula', lastName: 'Test', birthDate: '12.03.1994', vehiclePlate: 'DA-PO 1', vehicleModel: 'vw-polo', idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await call('POST', `/admin/drivers/${s.id}/verify`);
  await call('POST', '/driver/online', t, { online: true });
  const c = await verifiedCustomer('fit@kunde.de');
  const big = (await call('POST', '/orders', c.token, { ...order, title: 'Waschmaschine', size: 'L' })).body.id;
  const small = (await call('POST', '/orders', c.token, { ...order, title: 'Karton Bücher', size: 'S' })).body.id;
  const ids = (await call('GET', '/driver/market?everywhere=1', t)).body.map((o: any) => o.id);
  assert.ok(ids.includes(small), 'kleiner Auftrag sichtbar'); assert.ok(!ids.includes(big), 'großer Auftrag passt nicht in den Polo');

  // Preis-Orientierung (Endpreis inkl. 2 € Servicepauschale)
  r = await call('GET', '/price-estimate?size=M');
  assert.deepEqual(r.body, { min: 20, max: 28 });
  r = await call('GET', '/price-estimate?size=L&helpers=1&weight=heavy');
  assert.deepEqual(r.body, { min: 28 + 15 + 5 + 2, max: 40 + 15 + 5 + 2 });

  // Wieder buchen: nach Zustellung zeigt der Auftrag das Festpreis-Angebot des Fahrers
  const d = await verifiedDriver('rebook@fahrer.de', 'Rebecca');
  const lid = (await call('POST', '/driver/listings', d.token, { ...listingBase, ...(await photos(d.token)) })).body.id;
  const oid = (await call('POST', '/orders', c.token, { ...order, listingId: lid })).body.id;
  await call('POST', `/orders/${oid}/direct/accept`, d.token);
  r = await call('GET', `/orders/${oid}`, c.token);
  assert.equal(r.body.rebook, null, 'erst nach der Zustellung');
  const { run } = await import('../src/db.ts');
  run(`UPDATE orders SET status = 'delivered', delivered_at = ? WHERE id = ?`, Date.now(), oid); // Abkürzung: Ablauf bis zur Übergabe testet flow.test.ts
  r = await call('GET', `/orders/${oid}`, c.token);
  assert.deepEqual(r.body.rebook, { id: lid, title: listingBase.title, price: 31 });
});

/* Geschäfte → Kunden: Empfänger, E-Mails, Sendungsverfolgung ohne Anmeldung (recipients.ts) */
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
const { run, one, all } = await import('../src/db.ts');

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
  return { token: r.body.token as string, id: r.body.user.id as string };
}
async function verifiedDriver(email: string, first: string, vehicleType = 'Transporter') {
  const d = await register('driver', email, first);
  const t = d.token;
  const r = await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: first, lastName: 'Test', birthDate: '12.03.1994', vehicleType, vehiclePlate: 'DA-BM 204', idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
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


const profile = { name: 'Blumen Kranz', legalForm: 'Einzelunternehmen', street: 'Ludwigstraße 3', zip: '64283', city: 'Darmstadt', email: 'laden@test.de', phone: '06151 654321',
  representative: 'Kira Test (Inhaberin)', registerCourt: '', registerNo: '', vatId: 'DE123456789', withdrawal: 'Widerrufsbelehrung: Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.', confirm: true };
const mails = (to: string) => all('SELECT subject FROM email_outbox WHERE to_email = ? ORDER BY id', to).map((m: any) => m.subject as string);
const flush = () => new Promise(r => setTimeout(r, 30));

test('Geschäfte → Kunden: nur freigegebene Händler, Empfänger prüfen, E-Mails, Verfolgung ohne Anmeldung, Kurier sieht nur den Namen', async () => {
  const c = await verifiedCustomer('laden@kunde.de');
  const rec = { name: 'Paula Empfänger', email: 'Paula@Example.de' };
  // Ohne Händlerprofil: abgelehnt
  let r = await call('POST', '/orders', c.token, { ...order, recipient: rec });
  assert.equal(r.status, 403); assert.equal(r.body.error, 'recipient_business');
  const put = await call('PUT', '/market/business', c.token, profile);
  assert.equal(put.status, 200, JSON.stringify(put.body));
  run(`UPDATE business_sellers SET status = 'approved' WHERE user_id = ?`, c.id);
  // Prüfungen
  r = await call('POST', '/orders', c.token, { ...order, recipient: { name: 'P', email: 'paula@example.de' } });
  assert.equal(r.body.error, 'recipient_name');
  r = await call('POST', '/orders', c.token, { ...order, recipient: { name: 'Paula', email: 'kein-mail' } });
  assert.equal(r.body.error, 'recipient_email');
  r = await call('POST', '/orders', c.token, { ...order, recipient: rec });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const oid = r.body.id;
  assert.deepEqual(r.body.recipient, { name: 'Paula Empfänger', email: 'paula@example.de', notifiedAt: null });
  assert.deepEqual(mails('paula@example.de'), [], 'vor der Buchung keine E-Mail');

  // Kurier bietet an, Geschäft bucht → Empfänger bekommt E-Mail mit Übergabe-Code und Link
  const d = await verifiedDriver('laden@fahrer.de', 'Lars');
  await call('POST', '/driver/online', d.token, { online: true });
  const before = (await call('GET', `/orders/${oid}`, d.token)).body;
  assert.ok(!before.recipient);
  assert.ok(!JSON.stringify(before).includes('paula@example.de'));
  assert.equal((await call('POST', `/orders/${oid}/offer`, d.token, { price: 30 })).status, 200);
  const offers = (await call('GET', `/orders/${oid}/offers`, c.token)).body;
  assert.equal((await call('POST', `/orders/${oid}/offers/${offers[0].id}/accept`, c.token, { withdrawalConsent: true })).status, 200);
  await flush();
  assert.deepEqual(mails('paula@example.de'), ['Blumen Kranz liefert dir „Grauer Sessel“']);
  const row = one('SELECT token, notified_at FROM order_recipients WHERE order_id = ?', oid)!;
  assert.ok(row.notified_at);
  const body = one(`SELECT body_text FROM email_outbox WHERE to_email = 'paula@example.de'`)?.body_text as string | null;
  const code = one('SELECT delivery_code FROM orders WHERE id = ?', oid)!.delivery_code;
  if (body) { assert.ok(body.includes(String(code))); assert.ok(body.includes(`/sendung/${row.token}`)); }

  // Verfolgung ohne Anmeldung (JSON und Seite), keine Adresse, kein Code
  const json = await app.inject({ method: 'GET', url: `/api/sendung/${row.token}` });
  assert.equal(json.statusCode, 200);
  const tj = json.json();
  assert.equal(tj.shop, 'Blumen Kranz'); assert.equal(tj.statusLabel, 'Kurier gebucht'); assert.equal(tj.courier, 'Lars');
  assert.ok(!JSON.stringify(tj).includes(String(code)) && !JSON.stringify(tj).includes('Rheinstraße'));
  const page = await app.inject({ method: 'GET', url: `/sendung/${row.token}` });
  assert.equal(page.statusCode, 200); assert.ok(page.body.includes('Kurier gebucht')); assert.ok(page.headers['x-robots-tag']);
  assert.equal((await app.inject({ method: 'GET', url: '/sendung/falschertokenfalschertoken' })).statusCode, 404);
  assert.equal((await app.inject({ method: 'GET', url: '/api/sendung/kurz' })).statusCode, 404);

  // Kurier am Abholort: Name des Empfängers erst nach der Abholung (wie die genaue Lieferadresse)
  await call('POST', `/orders/${oid}/arrive-pickup`, d.token, { early: true });
  const job = (await call('GET', `/orders/${oid}`, d.token)).body;
  assert.ok(!job.recipient, 'vor der Abholung kein Name');

  // Datenauskunft des Geschäfts enthält die Empfängerdaten
  const exp = (await call('GET', '/me/export', c.token)).body;
  assert.ok(JSON.stringify(exp).includes('paula@example.de'));
});

test('Geschäfte → Kunden: Stornierung nach Buchung informiert den Empfänger, Konto löschen entfernt Empfängerdaten', async () => {
  const c = await verifiedCustomer('laden2@kunde.de');
  await call('PUT', '/market/business', c.token, { ...profile, name: 'Laden Zwei' });
  run(`UPDATE business_sellers SET status = 'approved' WHERE user_id = ?`, c.id);
  const d = await verifiedDriver('laden2@fahrer.de', 'Lea');
  await call('POST', '/driver/online', d.token, { online: true });
  // Ohne Buchung zurückgezogen: keine E-Mail
  const a = (await call('POST', '/orders', c.token, { ...order, recipient: { name: 'Otto Offen', email: 'otto@example.de' } })).body;
  assert.equal((await call('POST', `/orders/${a.id}/cancel`, c.token, {})).status, 200);
  await flush();
  assert.deepEqual(mails('otto@example.de'), []);
  // Nach Buchung storniert: Buchungs- und Storno-E-Mail
  const b = (await call('POST', '/orders', c.token, { ...order, recipient: { name: 'Berta Bucht', email: 'berta@example.de' } })).body;
  await call('POST', `/orders/${b.id}/offer`, d.token, { price: 30 });
  const offers = (await call('GET', `/orders/${b.id}/offers`, c.token)).body;
  await call('POST', `/orders/${b.id}/offers/${offers[0].id}/accept`, c.token, { withdrawalConsent: true });
  const cancel = await call('POST', `/orders/${b.id}/cancel`, c.token, {});
  assert.equal(cancel.status, 200, JSON.stringify(cancel.body));
  await flush();
  assert.deepEqual(mails('berta@example.de'), ['Laden Zwei liefert dir „Grauer Sessel“', 'Lieferung storniert: Grauer Sessel']);
  // Konto löschen: Empfängerdaten weg
  assert.equal((await call('DELETE', '/me', c.token, { password: PW, confirm: true })).status, 200);
  assert.equal(one('SELECT COUNT(*) n FROM order_recipients WHERE order_id IN (?, ?)', a.id, b.id)!.n, 0);
});

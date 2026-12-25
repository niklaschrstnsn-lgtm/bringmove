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
const { run } = await import('../src/db.ts');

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
async function verifiedDriver(email: string, first: string) {
  const d = await register('driver', email, first);
  const t = d.token;
  const r = await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: first, lastName: 'Test', birthDate: '12.03.1994', vehicleType: 'Transporter', vehiclePlate: 'DA-BM 204', idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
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
const order = { title: 'Grauer Sessel', category: 'Möbel', size: 'M', value: 65, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Verkäufer', sellerPhone: '0151 23456789', dropStreet: 'Frankfurter Landstraße 88', dropZip: '64291', date: addDays(berlinDate(), 1), slot: '10:00–12:00' };

test('Team: Unternehmen lädt Fahrer ein, nimmt pro Fahrer eine Fahrt im selben Fenster an und weist zu', async () => {
  const firm = await verifiedDriver('chef@firma.de', 'Chef');
  run(`UPDATE drivers SET account_type = 'company' WHERE user_id = ?`, firm.id);
  run(`INSERT INTO companies (user_id, name, legal_form, street, zip, city, tax_no, fleet_size, heavy_vehicles, insurance_confirmed, submitted_at, created_at) VALUES (?, 'Team Transporte GmbH', 'GmbH', 'Teststraße 1', '64283', 'Darmstadt', '000', 2, 0, 1, 1, 1)`, firm.id);
  const solo = await verifiedDriver('solo@fahrer.de', 'Solo');
  const c = await verifiedCustomer('team@kunde.de');

  // Einladung
  assert.equal((await call('POST', '/company/team/invites', solo.token, { name: 'Max' })).body.error, 'not_company');
  const inv = (await call('POST', '/company/team/invites', firm.token, { name: 'Mia Muster' })).body;
  assert.match(inv.code, /^[A-Z2-9]{8}$/); assert.equal(inv.company, 'Team Transporte GmbH');
  const inv2 = (await call('POST', '/company/team/invites', firm.token, { name: 'Weg' })).body;
  await call('DELETE', `/company/team/invites/${inv2.code}`, firm.token);
  let team = (await call('GET', '/company/team', firm.token)).body;
  assert.equal(team.capacity, 1); assert.deepEqual(team.invites.map((i: any) => i.name), ['Mia Muster']);

  // Beitritt
  const emp = await verifiedDriver('mia@team.de', 'Mia');
  assert.equal((await call('POST', '/company/join', emp.token, { code: inv2.code })).body.error, 'invite_invalid');
  assert.equal((await call('POST', '/company/join', firm.token, { code: inv.code })).body.error, 'is_company');
  assert.equal((await call('POST', '/company/join', emp.token, { code: inv.code.toLowerCase() })).body.company, 'Team Transporte GmbH');
  assert.equal((await call('POST', '/company/join', emp.token, { code: inv.code })).body.error, 'invite_invalid', 'Code nur einmal');
  const me = (await call('GET', '/me', emp.token)).body;
  assert.equal(me.employer.name, 'Team Transporte GmbH');
  team = (await call('GET', '/company/team', firm.token)).body;
  assert.equal(team.capacity, 2); assert.equal(team.members[0].status, 'ready'); assert.equal(team.invites.length, 0);
  assert.equal((await call('GET', '/me', firm.token)).body.driver.teamSize, 1);

  // Teamfahrer: keine eigenen Angebote, kein Auftragsmarkt, keine Auszahlung, keine Festpreis-Angebote
  await call('POST', '/driver/online', firm.token, { online: true });
  const a = (await call('POST', '/orders', c.token, { ...order, title: 'Erster Tisch' })).body;
  const b = (await call('POST', '/orders', c.token, { ...order, title: 'Zweiter Tisch' })).body;
  const x = (await call('POST', '/orders', c.token, { ...order, title: 'Dritter Tisch' })).body;
  assert.equal((await call('POST', `/orders/${a.id}/offer`, emp.token, { price: 30 })).body.error, 'employee');
  assert.deepEqual((await call('GET', '/driver/market', emp.token)).body, []);
  assert.equal((await call('POST', '/driver/payouts', emp.token)).body.error, 'employee');
  assert.equal((await call('POST', '/driver/listings', emp.token, { title: 'Kleintransport' })).body.error, 'employee');

  // Kapazität 2: zwei Fahrten im selben Fenster, die dritte nicht
  for (const o of [a, b, x]) assert.equal((await call('POST', `/orders/${o.id}/offer`, firm.token, { price: 30 })).status, 200);
  const offerOf = async (oid: string) => (await call('GET', `/orders/${oid}/offers`, c.token)).body[0];
  assert.equal((await call('POST', `/orders/${a.id}/offers/${(await offerOf(a.id)).id}/accept`, c.token, { withdrawalConsent: true })).status, 200);
  assert.equal((await call('POST', `/orders/${b.id}/offers/${(await offerOf(b.id)).id}/accept`, c.token, { withdrawalConsent: true })).status, 200);
  assert.equal((await call('GET', `/orders/${x.id}/offers`, c.token)).body.length, 0, 'drittes Angebot im selben Fenster zurückgezogen');

  // Zuweisen
  assert.equal((await call('POST', `/orders/${a.id}/assign`, emp.token, { driverId: emp.id })).body.error, 'not_company');
  assert.equal((await call('POST', `/orders/${a.id}/assign`, firm.token, { driverId: solo.id })).body.error, 'member_not_ready');
  assert.equal((await call('POST', `/orders/${a.id}/assign`, firm.token, { driverId: emp.id })).status, 200);
  assert.equal((await call('POST', `/orders/${b.id}/assign`, firm.token, { driverId: emp.id })).body.error, 'member_busy');
  team = (await call('GET', '/company/team', firm.token)).body;
  assert.equal(team.rides.find((r: any) => r.id === a.id).assignedTo.id, emp.id);

  // Kunde sieht, wer kommt; Teamfahrer hat die Fahrt, Firmenkonto die andere
  const co = (await call('GET', `/orders/${a.id}`, c.token)).body;
  assert.equal(co.driver.name, 'Mia T.');
  const er = (await call('GET', '/driver/ride', emp.token)).body;
  assert.equal(er.ride.title, 'Erster Tisch'); assert.equal(er.ride.earning ?? null, null, 'kein Verdienst für Teamfahrer'); assert.equal(er.ride.forCompany, 'Team Transporte GmbH');
  assert.equal((await call('GET', '/driver/ride', firm.token)).body.ride.title, 'Zweiter Tisch');
  assert.equal((await call('POST', `/orders/${a.id}/driver-cancel`, emp.token, { reason: 'Krank' })).status >= 400, true, 'Teamfahrer storniert nicht');

  // Teamfahrer holt ab
  assert.equal((await call('POST', `/orders/${a.id}/arrive-pickup`, emp.token, { early: true })).status, 200);
  const code = co.pickupCode;
  const r = await call('POST', `/orders/${a.id}/confirm-pickup`, emp.token, { code, photoIds: [await upload(emp.token), await upload(emp.token)] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await call('POST', `/orders/${a.id}/assign`, firm.token, { driverId: null })).body.error, 'state', 'nach Abholung nicht mehr umplanen');
  assert.equal((await call('DELETE', `/company/team/members/${emp.id}`, firm.token)).body.error, 'active_ride');

  // Entfernen: geplante Fahrten gehen an die Firma zurück
  await call('POST', `/orders/${b.id}/assign`, firm.token, { driverId: null });
  run(`UPDATE orders SET status = 'delivered' WHERE id = ?`, a.id);
  assert.equal((await call('DELETE', `/company/team/members/${emp.id}`, firm.token)).status, 200);
  assert.equal((await call('GET', '/me', emp.token)).body.employer, undefined);
  assert.equal((await call('GET', '/company/team', firm.token)).body.capacity, 1);
});

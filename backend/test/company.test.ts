import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');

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
const base = { email: 'info@schnell-transporte.de', password: PW, firstName: 'Lena', lastName: 'Schnell', phone: '0151 2223334' };

test('Registrierung verlangt Zustimmung zu AGB und Datenschutz', async () => {
  const r = await call('POST', '/auth/register', undefined, { ...base, role: 'customer', email: 'ohne@agb.de' });
  assert.equal(r.status, 400); assert.equal(r.body.error, 'terms');
});

test('Fahrer und Unternehmen brauchen eine Handynummer', async () => {
  const r = await call('POST', '/auth/register', undefined, { ...base, phone: undefined, role: 'driver', email: 'ohne@tel.de', acceptTerms: true });
  assert.equal(r.body.error, 'phone');
});

test('Transportunternehmen: registrieren, Firmendaten, Prüfung, Auszahlungskonto auf die Firma', async () => {
  let r = await call('POST', '/auth/register', undefined, { ...base, role: 'company', acceptTerms: true, companyName: 'Schnell Transporte GmbH', legalForm: 'Quatsch' });
  assert.equal(r.status, 400, 'ungültige Rechtsform');
  r = await call('POST', '/auth/register', undefined, { ...base, role: 'company', acceptTerms: true, companyName: 'Schnell Transporte GmbH', legalForm: 'GmbH' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const t = r.body.token as string;
  assert.equal(r.body.user.role, 'driver');
  assert.equal(r.body.user.accountType, 'company');
  assert.equal(r.body.user.company.name, 'Schnell Transporte GmbH');
  assert.equal(r.body.user.company.submitted, false);

  // Fahrer-Unterlagen ohne Firmendaten werden abgelehnt
  const driverDocs = async () => ({ firstName: 'Lena', lastName: 'Schnell', birthDate: '01.02.1988', vehicleType: 'Transporter', vehiclePlate: 'DA-ST 100', idPhotoIds: [await upload(t), await upload(t)], licensePhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  r = await call('POST', '/driver/onboarding', t, await driverDocs());
  assert.equal(r.body.error, 'company');

  const details = { legalForm: 'GmbH', street: 'Rheinstraße 1', zip: '64283', city: 'Darmstadt', vatId: 'DE123456789', registerNo: 'HRB 12345', registerCourt: 'Amtsgericht Darmstadt', fleetSize: 3, heavyVehicles: false, insuranceConfirmed: true, tradeLicensePhotoId: await upload(t) };
  assert.equal((await call('PUT', '/company', t, { ...details, registerNo: '' })).status, 400, 'GmbH braucht Handelsregister');
  assert.equal((await call('PUT', '/company', t, { ...details, vatId: 'DE12' })).status, 400, 'USt-IdNr. Format');
  assert.equal((await call('PUT', '/company', t, { ...details, heavyVehicles: true })).status, 400, 'über 3,5 t braucht Erlaubnis');
  assert.equal((await call('PUT', '/company', t, { ...details, insuranceConfirmed: false })).status, 400, 'Versicherung');
  r = await call('PUT', '/company', t, details);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.submitted, true); assert.equal(r.body.city, 'Darmstadt');

  r = await call('POST', '/driver/onboarding', t, await driverDocs());
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(['pending', 'verified'].includes(r.body.driver.verification));
  // Nach dem Einreichen sind die Firmendaten gesperrt
  assert.equal((await call('PUT', '/company', t, details)).status, 409);

  // Auszahlungskonto muss auf die Firma laufen
  assert.equal((await call('PUT', '/driver/payout-account', t, { holder: 'Lena Schnell', iban: 'DE89370400440532013000', password: PW })).body.error, 'holder');
  r = await call('PUT', '/driver/payout-account', t, { holder: 'Schnell Transporte GmbH', iban: 'DE89370400440532013000', password: PW });
  assert.equal(r.status, 200, JSON.stringify(r.body));

  // Prüfdaten für die Konsole
  const { companyReviewData, listCompanyIds } = await import('../src/company.ts');
  const uid = (await call('GET', '/me', t)).body.id;
  const rd = companyReviewData(uid)!;
  assert.equal(rd.company.name, 'Schnell Transporte GmbH'); assert.equal(rd.contact.lastName, 'Schnell');
  assert.equal(rd.tradeLicense?.url, `/api/staff/files/${rd.tradeLicense?.id}`); assert.equal(rd.vehicle.plate, 'DA-ST 100');
  assert.ok(listCompanyIds().includes(uid));
  const { all } = await import('../src/db.ts');
  const docs = all('SELECT d.kind, u.file FROM driver_documents d JOIN uploads u ON u.id = d.upload_id WHERE d.user_id = ?', uid);
  assert.deepEqual(docs.map(d => d.kind).sort(), ['id_back', 'id_front', 'license_back', 'license_front', 'selfie', 'trade_license']);
  assert.ok(docs.every(d => d.file.startsWith('private/')), 'alle Prüfunterlagen liegen privat');
});

test('Einzelunternehmen braucht kein Handelsregister, aber Steuernummer oder USt-IdNr.', async () => {
  const r0 = await call('POST', '/auth/register', undefined, { ...base, email: 'kurier@einzel.de', role: 'company', acceptTerms: true, companyName: 'Kurier Weber', legalForm: 'Einzelunternehmen' });
  const t = r0.body.token as string;
  const d = { legalForm: 'Einzelunternehmen', street: 'Heinrichstraße 5', zip: '64283', city: 'Darmstadt', fleetSize: 1, insuranceConfirmed: true, tradeLicensePhotoId: await upload(t) };
  assert.equal((await call('PUT', '/company', t, d)).status, 400);
  const r = await call('PUT', '/company', t, { ...d, taxNo: '007 123 45678' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.registerNo, null);
});

test('Privater Fahrer bleibt unverändert', async () => {
  const r = await call('POST', '/auth/register', undefined, { ...base, email: 'privat@fahrer.de', role: 'driver', acceptTerms: true });
  assert.equal(r.body.user.accountType, 'driver'); assert.equal(r.body.user.company, undefined);
  assert.equal((await call('GET', '/company', r.body.token)).status, 404);
});

test('Live-Selfie wird vom Team geprüft, nicht sofort bestätigt', async () => {
  const r0 = await call('POST', '/auth/register', undefined, { ...base, email: 'selfie@fahrer.de', role: 'driver', acceptTerms: true });
  const t = r0.body.token as string, uid = r0.body.user.id as string;
  let r = await call('POST', '/driver/selfie', t, { photoId: await upload(t) });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.driver.selfieStatus, 'checking');
  assert.equal(r.body.driver.online, false);
  // Ablehnen braucht einen Grund, danach muss ein neues Selfie her
  assert.equal((await call('POST', `/admin/drivers/${uid}/selfie-reject`, undefined, {})).status, 400);
  r = await call('POST', `/admin/drivers/${uid}/selfie-reject`, undefined, { reason: 'Gesicht nicht erkennbar.' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await call('GET', '/me', t)).body.driver.selfieStatus, 'due');
  assert.equal((await call('POST', `/admin/drivers/${uid}/selfie-ok`)).status, 409, 'nichts zu prüfen');
  await call('POST', '/driver/selfie', t, { photoId: await upload(t) });
  assert.equal((await call('POST', `/admin/drivers/${uid}/selfie-ok`)).status, 200);
  assert.equal((await call('GET', '/me', t)).body.driver.selfieStatus, 'ok');
});

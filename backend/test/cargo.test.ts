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
const { fitsCargo } = await import('../src/cargo.ts');
const { confirmContact } = await import('./fixtures.ts');

const app = await buildApp();
async function call(method: string, url: string, token?: string, payload?: any) {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  return res.json().id as string;
}
let n = 0;
async function register(role: string, first: string) {
  const r = await call('POST', '/auth/register', undefined, { role, email: `maße${++n}@example.org`.replace('ß', 'ss'), password: 'Sicher!Passwort1', acceptTerms: true, firstName: first, lastName: 'Test', phone: `0151 ${2000000 + n}` });
  assert.equal(r.status, 200, JSON.stringify(r.body)); confirmContact(r.body.user.id);
  return { token: r.body.token as string, id: r.body.user.id as string };
}
async function courier(first: string, car: Record<string, string>) {
  const d = await register('driver', first), t = d.token;
  const r = await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: first, lastName: 'Test', birthDate: '12.03.1994', modes: ['car'],
    ...car, vehiclePlate: 'DA-BM 204', licensePhotoIds: [await upload(t), await upload(t)], idPhotoIds: [await upload(t), await upload(t)], selfiePhotoId: await upload(t) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await call('POST', `/admin/drivers/${d.id}/verify`); await call('POST', '/driver/online', t, { online: true });
  return d;
}
const day = addDays(berlinDate(), 2);
const base = { category: 'Sonstiges', title: 'Kommode', size: 'S', pickupStreet: 'Heidelberger Straße 12', pickupZip: '64283', sellerName: 'Familie Test', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64285', date: day, slot: '10:00–12:00' };

test('Rechnung: drehen erlaubt, längste Seite darf schräg liegen, zu hoch bleibt zu hoch', () => {
  assert.ok(fitsCargo({ length: 200, width: 90, height: 80 }, [255, 170, 140]), 'Sofa in den Transporter');
  assert.ok(fitsCargo({ length: 80, width: 200, height: 90 }, [255, 170, 140]), 'egal in welcher Reihenfolge');
  assert.ok(fitsCargo({ length: 150, width: 60, height: 40 }, [140, 100, 70]), 'schräg im Kleinwagen');
  assert.ok(!fitsCargo({ length: 130, width: 80, height: 75 }, [140, 100, 70]), 'zu hoch für den Kleinwagen');
  assert.ok(!fitsCargo({ length: 300, width: 50, height: 50 }, [140, 100, 70]), 'zu lang, auch schräg');
  assert.ok(fitsCargo({ length: 120, width: 0, height: 0 }, [140, 100, 70]), 'nur Länge bekannt');
});

test('Zahl vor dem Abschicken = wer gemeldet wird; Maße schließen nur Katalog-Autos aus, die sicher zu klein sind', async () => {
  const polo = await courier('Pia', { vehicleModel: 'vw-polo' });
  const caddy = await courier('Cem', { vehicleModel: 'vw-caddy' });
  await courier('Olga', { vehicleModel: 'other', vehicleCustom: 'Eigenbau', vehicleType: 'Van' }); // unbekannte Ladefläche: nicht ausgeschlossen
  const c = await register('customer', 'Kira');
  const code = await call('POST', '/me/phone/send-code', c.token, {}); await call('POST', '/me/phone/verify', c.token, { code: code.body.devCode });
  const dims = { length: 130, width: 80, height: 75 };

  let r = await call('POST', '/orders/fit', undefined, { ...base });
  assert.equal(r.body.couriers, 3, 'ohne Maße alle drei');
  assert.equal(r.body.checkedDims, false);
  r = await call('POST', '/orders/fit', undefined, { ...base, dims });
  assert.equal(r.body.couriers, 2, 'mit Maßen ohne den Polo');
  assert.equal(r.body.checkedDims, true); assert.equal(r.body.checkedTime, true);
  assert.equal(JSON.stringify(r.body).includes('Pia'), false, 'nie Namen');
  r = await call('POST', '/orders/fit', undefined, { ...base, pickupZip: '1234' });
  assert.equal(r.body.couriers, null, 'ohne gültige PLZ keine Zahl');
  assert.equal((await call('POST', '/orders/fit', undefined, { ...base, dims: { length: 'abc' } })).body.couriers, 3, 'unbrauchbare Maße zählen nicht');

  r = await call('POST', '/orders', c.token, { ...base, dims });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.notified, 2);
  const oid = r.body.id;
  let o = (await call('GET', `/orders/${oid}`, c.token)).body;
  assert.deepEqual(o.dims, dims); assert.equal(o.reach, 2, 'der Kunde sieht, wie vielen wir es gemeldet haben');

  // Kurier sieht Maße, aber keine Zahl; der Polo-Fahrer bekommt den Grund
  const seen = (await call('GET', `/orders/${oid}`, caddy.token)).body;
  assert.deepEqual(seen.dims, dims); assert.equal(seen.reach, null);
  const others = (await call('GET', '/driver/market/others?all=1', polo.token)).body;
  const mine = (others.orders ?? others).find((x: any) => x.id === oid);
  assert.ok(mine, JSON.stringify(others).slice(0, 300));
  assert.match(mine.why.text, /Laut Maßen \(130 × 80 × 75 cm\) passt es nicht in dein Fahrzeug/);
  assert.equal((await call('POST', `/orders/${oid}/offer`, polo.token, { price: 30 })).status, 409, 'Angebot nur, wenn es passt');

  // Maße weg: Jetzt passt auch der Polo, die Anfrage gilt als geändert
  r = await call('PATCH', `/orders/${oid}`, c.token, { ...base, dims: null });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  o = (await call('GET', `/orders/${oid}`, c.token)).body;
  assert.equal(o.dims, null);
  assert.equal((await call('POST', '/orders', c.token, { ...base, slot: '12:00–14:00', dims: { length: 900 } })).body.error, 'dims');
});

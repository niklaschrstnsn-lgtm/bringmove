/* Konsole: Code-Sperre aufheben. Abholcode dreimal falsch → Karte „Abholcode gesperrt“ im Auftrag → neuer Code.
 * Die Konsole zeigt nie einen Code; der Kunde sieht den neuen Code in der App, der alte gilt nicht mehr. */
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
const PHOTO = readFileSync(fileURLToPath(new URL('../../fixtures/foto.jpg', import.meta.url)));
const PW = 'Sicher!Passwort1';
const day = () => new Date(Date.now() + 2 * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
let k = 0;
async function account(request: APIRequestContext, role: 'customer' | 'driver', first: string) {
  const tag = `${Date.now()}${k++}`;
  const reg = await request.post('/api/auth/register', { data: { role, firstName: first, lastName: 'Sperre', email: `${first.toLowerCase()}${tag}@e2e.test`, password: PW, acceptTerms: true, phone: `0151 6${tag.slice(-6)}` } });
  expect(reg.ok(), await reg.text()).toBeTruthy();
  const headers = { authorization: 'Bearer ' + (await reg.json()).token };
  const { devCode } = await (await request.post('/api/me/phone/send-code', { headers, data: {} })).json();
  expect((await request.post('/api/me/phone/verify', { headers, data: { code: devCode } })).ok()).toBeTruthy();
  const { devToken } = await (await request.post('/api/me/email/send-verification', { headers, data: {} })).json();
  expect((await request.post('/api/auth/email/verify', { data: { token: devToken } })).ok()).toBeTruthy();
  return headers;
}
const upload = async (request: APIRequestContext, headers: Record<string, string>) =>
  (await (await request.post('/api/uploads', { headers, multipart: { file: { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: PHOTO } } })).json()).id as string;
const ok = async (p: Promise<any>) => { const r = await p; expect(r.ok(), `${r.url()} → ${await r.text()}`).toBeTruthy(); return r.json(); };

/** Fahrer steht am Abholort, der Abholcode wurde dreimal falsch eingegeben */
async function lockedPickup(request: APIRequestContext) {
  const staff = { authorization: 'Bearer ' + (await ok(request.post('/api/staff/login', { data: OWNER }))).token };
  const c = await account(request, 'customer', 'Lena');
  const d = await account(request, 'driver', 'Timo');
  const me = await ok(request.post('/api/driver/onboarding', { headers: d, data: { trade: 'registered', tradePhotoId: await upload(request, d), insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Timo', lastName: 'Sperre', birthDate: '12.03.1994',
    vehicleType: 'Kombi', vehiclePlate: 'DA-CS 42', idPhotoIds: [await upload(request, d), await upload(request, d)], licensePhotoIds: [await upload(request, d), await upload(request, d)], selfiePhotoId: await upload(request, d) } }));
  await ok(request.post(`/api/staff/drivers/${me.id}/verify`, { headers: staff, data: {} }));
  const dme = await ok(request.get('/api/me', { headers: d }));
  if (dme.driver?.selfieStatus === 'checking') await ok(request.post(`/api/staff/drivers/${me.id}/selfie-ok`, { headers: staff, data: {} }));
  await ok(request.post('/api/driver/online', { headers: d, data: { online: true } }));
  const meta = await ok(request.get('/api/meta'));
  const o = await ok(request.post('/api/orders', { headers: c, data: { title: 'Bücherregal', category: 'Möbel', size: 'M', pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day(), slot: meta.slots[2] } }));
  await ok(request.post(`/api/orders/${o.id}/offer`, { headers: d, data: { price: 40 } }));
  const offer = (await ok(request.get(`/api/orders/${o.id}/offers`, { headers: c })))[0];
  const conf = await ok(request.post(`/api/orders/${o.id}/offers/${offer.id}/accept`, { headers: c, data: { withdrawalConsent: true } }));
  await ok(request.post(`/api/orders/${o.id}/arrive-pickup`, { headers: d, data: { early: true } }));
  const photoIds = [await upload(request, d), await upload(request, d)];
  const wrong = conf.pickupCode === '111111' ? '222222' : '111111';
  for (let i = 0; i < 3; i++) expect((await request.post(`/api/orders/${o.id}/confirm-pickup`, { headers: d, data: { code: wrong, photoIds } })).status()).toBe(400);
  return { oid: o.id as string, c, d, oldCode: conf.pickupCode as string, photoIds };
}

async function login(page: Page) {
  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
}

test('Code-Sperre: Support erzeugt in der Konsole einen neuen Abholcode, der alte gilt nicht mehr', async ({ page, request }) => {
  const { oid, c, d, oldCode, photoIds } = await lockedPickup(request);
  await login(page);
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: /Aufträge/ }).click();
  await page.locator('tr.click', { hasText: 'Bücherregal' }).first().click();
  const card = page.locator('#code-lock-pickup');
  await expect(card.getByRole('heading', { name: /Abholcode gesperrt/ })).toBeVisible();
  await expect(card).not.toContainText(oldCode); // Die Konsole zeigt keinen Code
  page.once('dialog', dlg => { expect(dlg.message()).toContain('Der alte Code gilt dann nicht mehr'); void dlg.accept(); });
  await card.getByRole('button', { name: 'Neuen Code erzeugen' }).click();
  await expect(page.getByText('Neuer Abholcode erzeugt')).toBeVisible();
  await expect(page.locator('#code-lock-pickup')).toHaveCount(0);
  await expect(page.getByText('Abholcode-Sperre vom Support aufgehoben – neuer Code erzeugt')).toBeVisible();
  await expect(page.locator('main')).not.toContainText(oldCode);

  // Kunde sieht den neuen Code, der alte gilt nicht mehr, mit dem neuen geht die Abholung weiter
  const order = await ok(request.get(`/api/orders/${oid}`, { headers: c }));
  expect(order.pickupCode).toMatch(/^\d{6}$/); expect(order.pickupCode).not.toBe(oldCode);
  expect((await request.post(`/api/orders/${oid}/confirm-pickup`, { headers: d, data: { code: oldCode, photoIds } })).status()).toBe(400);
  expect((await ok(request.post(`/api/orders/${oid}/confirm-pickup`, { headers: d, data: { code: order.pickupCode, photoIds } }))).status).toBe('in_transit');
});

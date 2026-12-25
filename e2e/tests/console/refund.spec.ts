/* Konsole: Transport-Erstattung mit dokumentierter Verantwortung, Rückforderung mit Prüfung und Widerspruch (Plan A).
 * Die Fahrt wird über die echte API bis zur Zustellung durchgespielt (Testzahlung, kein echtes Geld). */
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
const PHOTO = readFileSync(fileURLToPath(new URL('../../fixtures/foto.jpg', import.meta.url)));
const PW = 'Sicher!Passwort1';

const day = () => new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
let k = 0;
async function account(request: APIRequestContext, role: 'customer' | 'driver', first: string) {
  const tag = `${Date.now()}${k++}`;
  const reg = await request.post('/api/auth/register', { data: { role, firstName: first, lastName: 'Erstattung', email: `${first.toLowerCase()}${tag}@e2e.test`, password: PW, acceptTerms: true, phone: `0151 7${tag.slice(-6)}` } });
  expect(reg.ok(), await reg.text()).toBeTruthy();
  const headers = { authorization: 'Bearer ' + (await reg.json()).token };
  const { devCode } = await (await request.post('/api/me/phone/send-code', { headers, data: {} })).json();
  expect((await request.post('/api/me/phone/verify', { headers, data: { code: devCode } })).ok()).toBeTruthy();
  const { devToken } = await (await request.post('/api/me/email/send-verification', { headers, data: {} })).json();
  expect((await request.post('/api/auth/email/verify', { data: { token: devToken } })).ok()).toBeTruthy();
  return headers;
}
async function upload(request: APIRequestContext, headers: Record<string, string>) {
  return (await (await request.post('/api/uploads', { headers, multipart: { file: { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: PHOTO } } })).json()).id as string;
}
const ok = async (p: Promise<any>) => { const r = await p; expect(r.ok(), `${r.url()} → ${await r.text()}`).toBeTruthy(); return r.json(); };

/** Kunde bucht, geprüfter Fahrer liefert – Zahlung wird bei Übergabe eingezogen */
async function deliveredRide(request: APIRequestContext, title = 'Kommode Eiche') {
  const staff = { authorization: 'Bearer ' + (await ok(request.post('/api/staff/login', { data: OWNER }))).token };
  const c = await account(request, 'customer', 'Klara');
  const d = await account(request, 'driver', 'Dario');
  const me = await ok(request.post('/api/driver/onboarding', { headers: d, data: { trade: 'registered', tradePhotoId: await upload(request, d), insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Dario', lastName: 'Erstattung', birthDate: '12.03.1994',
    vehicleType: 'Kombi', vehiclePlate: 'DA-RF 17', idPhotoIds: [await upload(request, d), await upload(request, d)], licensePhotoIds: [await upload(request, d), await upload(request, d)], selfiePhotoId: await upload(request, d) } }));
  await ok(request.post(`/api/staff/drivers/${me.id}/verify`, { headers: staff, data: {} }));
  const dme = await ok(request.get('/api/me', { headers: d }));
  if (dme.driver?.selfieStatus === 'checking') await ok(request.post(`/api/staff/drivers/${me.id}/selfie-ok`, { headers: staff, data: {} }));
  await ok(request.post('/api/driver/online', { headers: d, data: { online: true } }));
  const meta = await ok(request.get('/api/meta'));
  const o = await ok(request.post('/api/orders', { headers: c, data: { title, category: 'Möbel', size: 'M', value: 80, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day(), slot: meta.slots[3] } }));
  await ok(request.post(`/api/orders/${o.id}/offer`, { headers: d, data: { price: 100 } }));
  const offer = (await ok(request.get(`/api/orders/${o.id}/offers`, { headers: c })))[0];
  const conf = await ok(request.post(`/api/orders/${o.id}/offers/${offer.id}/accept`, { headers: c, data: { withdrawalConsent: true } }));
  await ok(request.post(`/api/orders/${o.id}/arrive-pickup`, { headers: d, data: { early: true } }));
  await ok(request.post(`/api/orders/${o.id}/confirm-pickup`, { headers: d, data: { code: conf.pickupCode, photoIds: [await upload(request, d), await upload(request, d)] } }));
  await ok(request.post(`/api/orders/${o.id}/arrive-dropoff`, { headers: d, data: {} }));
  const { deliveryCode } = await ok(request.post(`/api/orders/${o.id}/reveal-code`, { headers: c, data: {} }));
  await ok(request.post(`/api/orders/${o.id}/confirm-delivery`, { headers: d, data: { code: deliveryCode, photoIds: [await upload(request, d), await upload(request, d)] } }));
  return { oid: o.id as string, driver: d };
}

async function login(page: Page) {
  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
}
const nav = (page: Page, name: RegExp) => page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name });

test('Erstattung: Teilbetrag ungeklärt, Rest mit Verantwortung Fahrer → Rückforderung in Prüfung → Widerspruch → Bestätigung mit Belegen', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const { oid, driver } = await deliveredRide(request);
  expect((await ok(request.get('/api/driver/earnings', { headers: driver }))).available).toBe(90);

  await login(page);
  await nav(page, /^Zahlungen/).click();
  await page.getByRole('row', { name: /Kommode Eiche/ }).getByRole('button', { name: 'Erstatten …' }).click();
  await expect(page.getByRole('heading', { name: 'Zahlung & Erstattungen' })).toBeVisible();

  // 1) Teilerstattung 20 €, Verantwortung ungeklärt (Standard): Fahrerverdienst bleibt
  await page.getByLabel('Betrag in €').fill('20');
  await page.getByLabel(/Grund der Erstattung/).fill('Kratzer an der Seite, Klärung läuft');
  await page.getByRole('button', { name: 'Erstattung ausführen' }).click();
  await expect(page.getByText('Erstattung ausgeführt')).toBeVisible();
  await expect(page.locator('.refund-row', { hasText: '20,00 €' }).getByText('Ungeklärt', { exact: true })).toBeVisible();
  expect((await ok(request.get('/api/driver/earnings', { headers: driver }))).available).toBe(90);

  // 2) Rest mit Verantwortung Fahrer – ohne Begründung abgelehnt, dann mit Begründung
  await page.getByLabel(/Grund der Erstattung/).fill('Schaden nach Prüfung der Fotos');
  await page.getByLabel('Verantwortung', { exact: true }).last().selectOption('driver');
  await page.getByRole('button', { name: 'Erstattung ausführen' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /begründe die Zuordnung/ })).toBeVisible();
  await page.getByLabel(/Begründung der Zuordnung/).fill('Abholfotos ohne Schaden, Zustellfotos mit Kratzer');
  // Frist für die Stellungnahme: keine feste Vorgabe (noch anwaltlich zu klären) – ohne Angabe abgelehnt
  await page.getByRole('button', { name: 'Erstattung ausführen' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /Tage der Fahrer Zeit für eine Stellungnahme/ })).toBeVisible();
  await page.getByLabel(/Frist für die Stellungnahme/).last().fill('14');
  await page.getByRole('button', { name: 'Erstattung ausführen' }).click();
  await expect(page.getByText('Rückforderung: In Prüfung – Stellungnahme möglich')).toBeVisible();
  await expect(page.getByText(/Noch erstattbar/).locator('xpath=following-sibling::dd[1]')).toHaveText('0,00 €');

  // Fahrer: nur sein Anteil am 80-€-Preisteil (90 % = 72 €) wird zurückgehalten, die ungeklärten 20 € nicht; kein negativer Stand; er widerspricht
  let e = await ok(request.get('/api/driver/earnings', { headers: driver }));
  expect(e.available).toBe(18); expect(e.inReview).toBe(72); expect(e.claims[0].amount).toBe(72); expect(e.claims[0].status).toBe('review');
  expect(e.claims[0].statementOpen).toBe(true);

  // Vor der Stellungnahme (und vor Fristablauf) kann das Team nicht entscheiden
  await nav(page, /^Rückforderungen/).click();
  const before = page.locator('.card.claim', { hasText: 'Kommode Eiche' });
  await expect(before.getByText(/Entscheidung erst nach der Stellungnahme des Fahrers/)).toBeVisible();
  await expect(before.getByText('Nach Prüfung entscheiden')).toHaveCount(0);
  await ok(request.post(`/api/driver/claims/${e.claims[0].id}/dispute`, { headers: driver, data: { text: 'Der Kratzer war schon bei der Abholung da.' } }));

  // Konsole: Rückforderungen – Bestätigen nur mit Belegen, Betrag reduziert
  await page.getByRole('button', { name: 'Offen' }).click();
  const card = page.locator('.card.claim', { hasText: 'Kommode Eiche' });
  await expect(card.getByText('Stellungnahme liegt vor – wird geprüft')).toBeVisible();
  await expect(card.getByText('Der Kratzer war schon bei der Abholung da.', { exact: true })).toBeVisible();
  await card.getByText(/^Verlauf/).click();
  await expect(card.getByText(/Stellungnahme des Fahrers/).last()).toBeVisible();
  await card.getByText('Nach Prüfung entscheiden').click();
  await card.getByLabel(/Belege/).fill('Abholfotos 10:02 ohne Kratzer, Zustellfotos 11:40 mit Kratzer');
  await card.getByLabel(/Begründung der Entscheidung/).fill('Schaden entstand beim Transport, Betrag wegen Widerspruch halbiert');
  await card.getByLabel(/Betrag in €/).fill('40,50');
  await card.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(page.getByText('Rückforderung bestätigt')).toBeVisible();
  await page.getByRole('button', { name: 'Erledigt' }).click();
  await expect(page.locator('.card.claim', { hasText: 'Kommode Eiche' }).getByText('Mit dem Verdienst dieser Fahrt verrechnet')).toBeVisible();

  e = await ok(request.get('/api/driver/earnings', { headers: driver }));
  expect(e.available).toBe(49.5); expect(e.inReview).toBe(0);
  // Audit-Protokoll hält alles fest
  await nav(page, /^Audit-Protokoll/).click();
  await expect(page.getByText('Rückforderung bestätigt').first()).toBeVisible();
  await expect(page.getByText('Teilerstattung').first()).toBeVisible();
  expect(errors).toEqual([]);
  void oid;
});

test('Jahressummen je Anbieter und Bestätigungen des Kuriers mit Textfassung', async ({ page, request }) => {
  await deliveredRide(request, 'Regal Buche');
  await login(page);
  await nav(page, /^Auszahlungen/).click();
  const years = page.locator('#provider-years');
  await years.getByRole('button', { name: 'Anzeigen' }).click();
  const row = years.getByRole('row', { name: /Dario Erstattung/ }).first();
  await expect(row).toContainText('100,00');
  await row.getByRole('link', { name: 'Dario Erstattung' }).click();
  // Nutzerseite: jede Pflicht-Bestätigung einzeln, mit Wortlaut, Fassung und gewähltem Status
  const conf = page.locator('#confirmations');
  await expect(conf.locator('details')).toHaveCount(3);
  await conf.getByText(/Keine Anstellung bei BringMove/).click();
  await expect(conf.getByText(/nicht bei BringMove angestellt/)).toBeVisible();
  await expect(conf.locator('details[open]').getByText(/Textfassung 2026-12-21 · Status gewerblich/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Je Kalenderjahr' })).toBeVisible();
});

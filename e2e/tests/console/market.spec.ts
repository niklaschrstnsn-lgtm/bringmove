/* Konsole: Inserat mit Telefonnummer landet in der Prüfung, Support entfernt bzw. gibt frei */
import { test, expect, type APIRequestContext } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
const PHOTO = readFileSync(fileURLToPath(new URL('../../fixtures/foto.jpg', import.meta.url)));

let nPhone = 0;
/** Konto über die API anlegen (Handy per Entwicklungs-Code bestätigt) */
async function account(request: APIRequestContext, first: string) {
  const reg = await (await request.post('/api/auth/register', { data: { role: 'customer', firstName: first, lastName: 'Test', email: `${first.toLowerCase()}${Date.now()}${nPhone}@e2e.test`, password: 'Sicher!Passwort1', acceptTerms: true } })).json();
  const headers = { authorization: 'Bearer ' + reg.token };
  const { devCode } = await (await request.post('/api/me/phone/send-code', { headers, data: { phone: `0151 6${String(Date.now()).slice(-5)}${nPhone++}` } })).json();
  expect((await request.post('/api/me/phone/verify', { headers, data: { code: devCode } })).ok()).toBeTruthy();
  return headers;
}

/** Verkäufer über die API anlegen (Handy per Entwicklungs-Code bestätigt) und zwei Inserate einstellen */
async function seller(request: APIRequestContext) {
  const reg = await (await request.post('/api/auth/register', { data: { role: 'customer', firstName: 'Mira', lastName: 'Markt', email: `markt${Date.now()}@e2e.test`, password: 'Sicher!Passwort1', acceptTerms: true } })).json();
  const headers = { authorization: 'Bearer ' + reg.token };
  const { devCode } = await (await request.post('/api/me/phone/send-code', { headers, data: { phone: '0151 77778888' } })).json();
  expect((await request.post('/api/me/phone/verify', { headers, data: { code: devCode } })).ok()).toBeTruthy();
  const item = async (title: string, description: string) => {
    const up = await (await request.post('/api/uploads', { headers, multipart: { file: { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: PHOTO } } })).json();
    const r = await request.post('/api/market/items', { headers, data: { title, description, category: 'deko', condition: 'good', priceType: 'fixed', price: 25, zip: '64283', size: 'M', pickup: true, bringmove: false, imageIds: [up.id] } });
    expect(r.ok()).toBeTruthy(); return r.json();
  };
  return { a: await item('Stehlampe Messing', 'Ruf an unter 0151 2345678'), b: await item('Wandspiegel rund', 'Meldet euch per WhatsApp 0160 9876543') };
}

test('Marktplatz-Moderation: Inserate in Prüfung freigeben und entfernen', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const { a, b } = await seller(request);
  expect(a.status).toBe('review');
  expect(b.status).toBe('review');

  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByText('Inserate in Prüfung')).toBeVisible();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: /^Marktplatz/ }).click();
  await expect(page.getByRole('heading', { name: 'Stehlampe Messing' })).toBeVisible();

  await page.locator('.card', { hasText: 'Stehlampe Messing' }).getByRole('button', { name: 'Freigeben' }).click();
  await expect(page.getByRole('heading', { name: 'Stehlampe Messing' })).toHaveCount(0);

  page.once('dialog', d => d.accept('Kontaktdaten im Inserat sind nicht erlaubt.'));
  await page.locator('.card', { hasText: 'Wandspiegel rund' }).getByRole('button', { name: 'Entfernen' }).click();
  await expect(page.getByText('Keine Inserate in Prüfung. 🎉')).toBeVisible();

  await page.getByRole('button', { name: 'Entfernt' }).click();
  await expect(page.getByText('Kontaktdaten im Inserat sind nicht erlaubt.')).toBeVisible();
  await page.getByRole('button', { name: 'Aktiv' }).click();
  await expect(page.getByRole('heading', { name: 'Stehlampe Messing' })).toBeVisible();

  // öffentlich sichtbar ist nur das freigegebene Inserat
  const pub = await (await request.get('/api/market/items')).json();
  // (andere Konsolen-Tests laufen parallel in derselben Datenbank → nur die eigenen Inserate prüfen)
  const titles = pub.items.map((i: { title: string }) => i.title);
  expect(titles).toContain('Stehlampe Messing');
  expect(titles).not.toContain('Wandspiegel rund');
  expect(errors).toEqual([]);
});

test('Marktplatz-Streitfall: Käufer meldet Problem, Team storniert mit Begründung', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const seller = await account(request, 'Selma'), buyer = await account(request, 'Bodo');
  const up = await (await request.post('/api/uploads', { headers: seller, multipart: { file: { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: PHOTO } } })).json();
  const it = await (await request.post('/api/market/items', { headers: seller, data: { title: 'Kaffeemaschine Siebträger', category: 'haushalt', condition: 'good', priceType: 'fixed', price: 90, zip: '64289', size: 'S', pickup: true, bringmove: false, imageIds: [up.id] } })).json();
  const p = await (await request.post(`/api/market/items/${it.id}/buy`, { headers: buyer, data: { handover: 'pickup', acceptPrivate: true } })).json();
  await request.post(`/api/market/purchases/${p.id}/accept`, { headers: seller });
  expect((await request.post(`/api/market/purchases/${p.id}/problem`, { headers: buyer, data: { reason: 'Maschine ist defekt, nicht wie beschrieben' } })).ok()).toBeTruthy();

  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByText('Streitfälle', { exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: /^Marktplatz/ }).click();
  await page.getByRole('button', { name: 'Streitfälle' }).click();
  const card = page.locator('.card', { hasText: 'Kaffeemaschine Siebträger' });
  await expect(card.getByText('Maschine ist defekt, nicht wie beschrieben')).toBeVisible();
  page.once('dialog', d => d.accept('Artikel entsprach nicht der Beschreibung.'));
  await card.getByRole('button', { name: 'Stornieren (Artikel wieder frei)' }).click();
  await expect(page.getByText('Keine Streitfälle. 🎉')).toBeVisible();
  const after = await (await request.get(`/api/market/purchases/${p.id}`, { headers: buyer })).json();
  expect(after.status).toBe('cancelled');
  expect(errors).toEqual([]);
});

test('Händlerprofil: Team prüft Pflichtangaben und gibt frei – Inserate erscheinen als „Händler“', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const h = await account(request, 'Hanna');
  const up = await (await request.post('/api/uploads', { headers: h, multipart: { file: { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: PHOTO } } })).json();
  const it = await (await request.post('/api/market/items', { headers: h, data: { title: 'Teakbank aufgearbeitet', category: 'garten', condition: 'good', priceType: 'fixed', price: 190, zip: '64289', size: 'L', pickup: true, bringmove: true, imageIds: [up.id] } })).json();
  const r = await request.put('/api/market/business', { headers: h, data: { name: 'Holzwerkstatt E2E', legalForm: 'Einzelunternehmen', street: 'Werkstraße 3', zip: '64289', city: 'Darmstadt', email: 'werkstatt@e2e.test', phone: '06151 999999',
    representative: 'Hanna Test (Inhaberin)', smallBusiness: true, withdrawal: 'Widerrufsrecht: Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Widerrufsfrist beträgt vierzehn Tage.', confirm: true } });
  expect(r.ok()).toBeTruthy();

  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  // Wartende Händler zählen im Menü mit, die Kachel führt direkt in die Händlerliste
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: /^Marktplatz/ }).locator('.badge-n')).toBeVisible();
  await page.getByRole('link', { name: /Händler in Prüfung/ }).click();
  await expect(page).toHaveURL(/#\/market\/business$/);
  await expect(page.getByRole('button', { name: 'Händler', exact: true })).toHaveAttribute('aria-pressed', 'true');
  // Zurück kommt man auch über Menü und Reiter dorthin; die Liste beginnt wieder bei „In Prüfung“
  await page.getByRole('button', { name: 'Freigegeben', exact: true }).click();
  await page.getByRole('button', { name: 'Streitfälle', exact: true }).click();
  await expect(page).toHaveURL(/#\/market\/disputes$/);
  await page.getByRole('button', { name: 'Händler', exact: true }).click();
  const card = page.locator('.card', { hasText: 'Holzwerkstatt E2E' });
  await expect(card.getByText('Kleinunternehmer (§ 19 UStG)')).toBeVisible();
  await card.getByRole('button', { name: 'Freigeben' }).click();
  await expect(page.getByText('Keine Händlerprofile in dieser Liste.')).toBeVisible();
  const item = await (await request.get(`/api/market/items/${it.id}`)).json();
  expect(item.business).toBe(true);
  expect(item.businessInfo.name).toBe('Holzwerkstatt E2E');
  expect(errors).toEqual([]);
});

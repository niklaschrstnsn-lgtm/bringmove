/* Konsole: Inserat mit Telefonnummer landet in der Prüfung, Support entfernt bzw. gibt frei */
import { test, expect, type APIRequestContext } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
const PHOTO = readFileSync(fileURLToPath(new URL('../../fixtures/foto.jpg', import.meta.url)));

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
  expect(pub.items.map((i: { title: string }) => i.title)).toEqual(['Stehlampe Messing']);
  expect(errors).toEqual([]);
});

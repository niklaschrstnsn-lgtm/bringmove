/* Konsole: Gemeldeter Transportauftrag landet in der Warteschlange, das Team sperrt ihn mit Begründung */
import { test, expect, type APIRequestContext } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
let k = 0;
async function account(request: APIRequestContext, role: 'customer' | 'driver', first: string) {
  const tag = `${Date.now()}${k++}`;
  const reg = await request.post('/api/auth/register', { data: { role, firstName: first, lastName: 'Melder', email: `${first.toLowerCase()}${tag}@e2e.test`, password: 'Sicher!Passwort1', acceptTerms: true, phone: `0151 5${tag.slice(-6)}` } });
  expect(reg.ok(), await reg.text()).toBeTruthy();
  const headers = { authorization: 'Bearer ' + (await reg.json()).token };
  const { devCode } = await (await request.post('/api/me/phone/send-code', { headers, data: {} })).json();
  expect((await request.post('/api/me/phone/verify', { headers, data: { code: devCode } })).ok()).toBeTruthy();
  return headers;
}

test('Gemeldeter Auftrag: Team sieht Grund und sperrt ihn', async ({ page, request }) => {
  const c = await account(request, 'customer', 'Karla'), d = await account(request, 'driver', 'Dirk');
  const meta = await (await request.get('/api/meta')).json();
  const date = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const res = await request.post('/api/orders', { headers: c, data: { title: 'Kiste ohne Angaben', category: 'Möbel', size: 'M', pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date, slot: meta.slots[3] } });
  expect(res.ok(), await res.text()).toBeTruthy();
  const o = await res.json();
  const rep = await request.post(`/api/orders/${o.id}/report`, { headers: d, data: { reason: 'illegal', details: 'Inhalt wirkt verdächtig' } });
  expect(rep.ok(), await rep.text()).toBeTruthy();

  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: /^Marktplatz/ }).click();
  await page.getByRole('button', { name: 'Gemeldete Aufträge' }).click();
  const card = page.locator('.card', { hasText: 'Kiste ohne Angaben' });
  await expect(card.getByText(/Unzulässiger Inhalt/)).toBeVisible();
  // Ampel: „Unzulässiger Inhalt“ ist rot vorgeschlagen, das Team kann umstufen
  await expect(card.getByLabel('Dringlichkeit')).toHaveValue('red');
  await card.getByLabel('Dringlichkeit').selectOption('yellow');
  await expect(card.getByText('Gelb – prüfen', { exact: true }).first()).toBeVisible();
  page.once('dialog', x => x.accept('Der Inhalt ist nicht erlaubt.'));
  await card.getByRole('button', { name: 'Auftrag sperren' }).click();
  await expect(page.locator('.card', { hasText: 'Kiste ohne Angaben' })).toHaveCount(0);
  expect((await (await request.get(`/api/orders/${o.id}`, { headers: c })).json()).status).toBe('cancelled');
});

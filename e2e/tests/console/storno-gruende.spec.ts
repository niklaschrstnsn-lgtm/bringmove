/* Konsole: Storno-Grund beim Auftrag und als Zählung in der Statistik */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
test('Storno-Grund des Kunden steht beim Auftrag und in der Statistik', async ({ page, request }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const ok = async (p: Promise<any>) => { const r = await p; expect(r.ok(), `${r.url()} → ${await r.text()}`).toBeTruthy(); return r.json(); };
  const tag = `${Date.now()}`;
  const reg = await ok(request.post('/api/auth/register', { data: { role: 'customer', firstName: 'Gina', lastName: 'Grund', email: `gina${tag}@e2e.test`, password: 'Sicher!Passwort1', acceptTerms: true, phone: `0151 6${tag.slice(-7)}` } }));
  const headers = { authorization: 'Bearer ' + reg.token };
  const { devCode } = await ok(request.post('/api/me/phone/send-code', { headers, data: {} }));
  await ok(request.post('/api/me/phone/verify', { headers, data: { code: devCode } }));
  const { devToken } = await ok(request.post('/api/me/email/send-verification', { headers, data: {} }));
  await ok(request.post('/api/auth/email/verify', { data: { token: devToken } }));
  const meta = await ok(request.get('/api/meta'));
  const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const o = await ok(request.post('/api/orders', { headers, data: { title: 'Lampe Grund', category: 'Sonstiges', size: 'S', value: 20, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: '', sellerPhone: '', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots[3] } }));
  await ok(request.post(`/api/orders/${o.id}/cancel`, { headers, data: { reason: 'no_offer' } }));

  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email); await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  await page.goto('/console/#/orders/' + o.id);
  await expect(page.getByText(/^Kunde: Keine passenden Angebote \(/)).toBeVisible();
  await page.goto('/console/#/stats');
  await expect(page.getByRole('heading', { name: 'Gründe beim Stornieren' })).toBeVisible();
  await expect(page.getByRole('row', { name: /^Kunde Keine passenden Angebote \d+$/ })).toBeVisible();
  expect(errors).toEqual([]);
});

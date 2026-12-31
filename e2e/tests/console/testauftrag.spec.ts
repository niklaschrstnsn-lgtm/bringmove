/* Konsole: Auftrag als Testauftrag markieren (testorders.ts) – Kuriere ohne Testkonto sehen ihn danach nicht */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
test('Testauftrag: in der Konsole markieren und wieder entfernen', async ({ page, request }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const ok = async (p: Promise<any>) => { const r = await p; expect(r.ok(), `${r.url()} → ${await r.text()}`).toBeTruthy(); return r.json(); };
  const tag = `${Date.now()}`;
  const reg = await ok(request.post('/api/auth/register', { data: { role: 'customer', firstName: 'Tessa', lastName: 'Test', email: `testa${tag}@e2e.test`, password: 'Sicher!Passwort1', acceptTerms: true, phone: `0151 6${tag.slice(-7)}` } }));
  const headers = { authorization: 'Bearer ' + reg.token };
  const { devCode } = await ok(request.post('/api/me/phone/send-code', { headers, data: {} }));
  await ok(request.post('/api/me/phone/verify', { headers, data: { code: devCode } }));
  const { devToken } = await ok(request.post('/api/me/email/send-verification', { headers, data: {} }));
  await ok(request.post('/api/auth/email/verify', { data: { token: devToken } }));
  const meta = await ok(request.get('/api/meta'));
  const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const o = await ok(request.post('/api/orders', { headers, data: { title: 'TEST – bitte nicht annehmen', category: 'Sonstiges', size: 'S', value: 20, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: '', sellerPhone: '', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots[3] } }));

  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email); await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  await page.goto('/console/#/orders/' + o.id);
  await expect(page.getByText('Echter Auftrag', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Als Testauftrag markieren' }).click();
  await expect(page.getByText('Testauftrag', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/^Markiert von .*Nur Kuriere mit Testkonto sehen ihn\.$/)).toBeVisible();
  const mine = await ok(request.get(`/api/orders/${o.id}`, { headers }));
  expect(mine.test).toBe(true);
  await page.goto('/console/#/orders');
  await page.getByRole('button', { name: 'Offen', exact: true }).click();
  await expect(page.getByRole('row', { name: /TEST – bitte nicht annehmen Test/ })).toBeVisible();
  await page.getByRole('row', { name: /TEST – bitte nicht annehmen/ }).first().click();
  await page.getByRole('button', { name: 'Markierung entfernen' }).click();
  await expect(page.getByText('Echter Auftrag', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

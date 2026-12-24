/* Konsole: Laden-Profile ansehen, mit Grund ausblenden und wieder einblenden */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };

test('Läden: ausblenden mit Grund und wieder einblenden', async ({ page, request }) => {
  const tag = String(Date.now()).slice(-6), name = `Blumen Konsole ${tag}`;
  const reg = await (await request.post('/api/auth/register', { data: { role: 'shop', phone: `0151 ${String(Date.now()).slice(-7)}`, firstName: 'Berta', lastName: 'Test', email: `laden${tag}@e2e.test`, password: 'Sicher!Passwort1', acceptTerms: true } })).json();
  const headers = { authorization: 'Bearer ' + reg.token };
  const { devCode } = await (await request.post('/api/me/phone/send-code', { headers, data: { phone: `0151 8${tag}` } })).json();
  expect((await request.post('/api/me/phone/verify', { headers, data: { code: devCode } })).ok()).toBeTruthy();
  expect((await request.put('/api/market/business', { headers, data: { name, legalForm: 'Einzelunternehmen', street: 'Testweg 3', zip: '64283', city: 'Darmstadt', email: 'laden@e2e.test', phone: '06151 654321', representative: 'Berta Test, Inhaberin', smallBusiness: true, withdrawal: 'Widerrufsbelehrung '.repeat(8), confirm: true } })).ok()).toBeTruthy();
  const mine = await (await request.put('/api/shop/mine', { headers, data: { name, category: 'flowers', about: 'Zum Testen', hours: {}, delivery: true } })).json();
  const staff = await (await request.post('/api/staff/login', { data: OWNER })).json();
  expect((await request.post(`/api/staff/market/businesses/${reg.user.id}/approve`, { headers: { authorization: 'Bearer ' + staff.token } })).ok()).toBeTruthy();
  const seen = async () => (await request.get(`/api/shops/${mine.shop.id}`)).status();
  expect(await seen()).toBe(200);

  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: /^Marktplatz/ }).click();
  await page.getByRole('button', { name: 'Läden', exact: true }).click();
  const card = page.locator('.card', { hasText: name });
  await expect(card.getByText('sichtbar', { exact: true })).toBeVisible();
  // Kostenloser Testzeitraum
  page.once('dialog', d => d.accept('90')); await card.getByRole('button', { name: 'Plus testen lassen' }).click();
  await expect(card.getByText(/^Plus \(Test\) bis/)).toBeVisible();
  page.once('dialog', d => d.accept()); await card.getByRole('button', { name: 'Test beenden' }).click();
  await expect(card.getByText('Kostenlos', { exact: true })).toBeVisible();
  page.once('dialog', d => d.accept('Angaben stimmen nicht'));
  await card.getByRole('button', { name: 'Ausblenden' }).click();
  await expect(card.getByText('Ausgeblendet: Angaben stimmen nicht')).toBeVisible();
  expect(await seen()).toBe(404);
  await card.getByRole('button', { name: 'Wieder einblenden' }).click();
  await expect(card.getByText('sichtbar', { exact: true })).toBeVisible();
  expect(await seen()).toBe(200);
});

test('Läden: offene Abo-Zahlung nach Geldeingang bestätigen', async ({ page }) => {
  // Bestellungen gibt es nur mit direktem Bezahlen (planorders.ts, Regeln in backend/test/direktbezahlen.test.ts) – hier nur die Oberfläche
  let open = [{ id: 'o1', code: 'BM-TEST1', plan: 'plus', interval: 'month', label: 'Plus, ein Monat', amount: 10, credit: 0, at: Date.now(), dueAt: Date.now() + 12e8, pay: { name: 'X', iban: 'X' }, shop: 'Blumen Abo' }];
  let sent: unknown = null;
  await page.route('**/api/staff/shop-orders', r => r.fulfill({ json: open }));
  await page.route('**/api/staff/shop-orders/o1/paid', r => { sent = r.request().postDataJSON(); open = []; return r.fulfill({ json: { ok: true } }); });
  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: /^Marktplatz/ }).click();
  await page.getByRole('button', { name: 'Läden', exact: true }).click();
  const card = page.locator('.card', { hasText: 'BM-TEST1' });
  await expect(card.getByText(/10,00.€ von Blumen Abo/)).toBeVisible();
  if (process.env.DIREKT_SHOTS) await page.screenshot({ path: `${process.env.DIREKT_SHOTS}/8-konsole.png` });
  let asked = ''; page.once('dialog', d => { asked = d.message(); return d.accept(); });
  await card.getByRole('button', { name: 'Zahlung eingegangen' }).click();
  await expect(card).toHaveCount(0);
  expect(asked).toContain('BM-TEST1'); expect(sent).toEqual({ confirm: true });
});

/* Konsole: Anzeigen von Geschäften freigeben, Geldeingang bestätigen, beenden (bizads.ts) */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };

test('Anzeigen: freigeben, Geld ist da, Kunde sieht sie, beenden', async ({ page, request }) => {
  const tag = String(Date.now()).slice(-6), name = `Blumen ${tag}`;
  const account = async (role: string, n: number) => {
    const reg = await (await request.post('/api/auth/register', { data: { role, phone: `0151 ${n}${tag}`, firstName: 'Berta', lastName: 'Test', email: `ad${role}${tag}@e2e.test`, password: 'Sicher!Passwort1', acceptTerms: true } })).json(), headers = { authorization: 'Bearer ' + reg.token };
    const { devCode } = await (await request.post('/api/me/phone/send-code', { headers, data: { phone: `0151 ${n}${tag}` } })).json(); await request.post('/api/me/phone/verify', { headers, data: { code: devCode } });
    const { devToken } = await (await request.post('/api/me/email/send-verification', { headers })).json(); await request.post('/api/auth/email/verify', { data: { token: devToken } }); return headers;
  };
  const shop = await account('shop', 5), kunde = await account('customer', 6);
  const doc = (await (await request.post('/api/local/mine', { headers: shop, data: { branch: 'flowers', name, zip: '64283' } })).json()).site.draft;
  Object.assign(doc, { services: [{ name: 'Sträuße', text: '' }], about: { text: 'Bei uns gibt es frische Sträuße für jeden Anlass. Komm gern vorbei, wir beraten dich in Ruhe und binden nach Wunsch.', image: null }, contact: { ...doc.contact, street: 'Testweg 3', city: 'Darmstadt', phone: '06151 654321', email: 'blumen@e2e.test' }, imprint: { ...doc.imprint, company: name, legalForm: 'Einzelunternehmen', representative: 'Berta Test' } });
  expect((await request.put('/api/local/mine', { headers: shop, data: { doc } })).ok()).toBeTruthy(); expect((await request.post('/api/local/mine/publish', { headers: shop, data: { confirm: true } })).ok()).toBeTruthy();

  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email); await page.getByLabel('Passwort').fill(OWNER.password); await page.getByRole('button', { name: 'Anmelden' }).click();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: /^Marktplatz/ }).click();
  await page.getByRole('button', { name: 'Webseiten', exact: true }).click(); const card = page.locator('.card', { hasText: name });
  page.once('dialog', d => d.accept()); await card.getByRole('button', { name: 'Freigeben' }).click(); await expect(card.getByText('online', { exact: true })).toBeVisible();

  const r = await request.post('/api/biz-ads', { headers: shop, data: { place: 'community', title: `Tulpen ${tag}`, text: 'Diese Woche zehn Stück für fünf Euro.', amount: 14.9, confirm: true } }); expect(r.ok(), await r.text()).toBeTruthy();
  const seen = async () => (await (await request.get('/api/ads/community', { headers: kunde })).json()).ad?.title ?? null; expect(await seen()).toBeNull();
  await page.getByRole('button', { name: 'Anzeigen', exact: true }).click();
  await expect(card.getByText('prüfen', { exact: true })).toBeVisible(); if (process.env.ADS_SHOTS) await page.screenshot({ path: `${process.env.ADS_SHOTS}/konsole.png` });
  await card.getByRole('button', { name: 'Anzeige freigeben' }).click(); await expect(card.getByText(/Verwendungszweck ANZ-/)).toBeVisible(); expect(await seen()).toBeNull();
  page.once('dialog', d => d.accept()); await card.getByRole('button', { name: 'Geld ist da' }).click(); await expect(card.getByText(/Rechnung RE-\d{4}-\d{4}/)).toBeVisible(); expect(await seen()).toBe(`Tulpen ${tag}`);
  page.once('dialog', d => d.accept('Angebot ist abgelaufen')); await card.getByRole('button', { name: 'Beenden' }).click(); await expect(card.getByText('Grund: Angebot ist abgelaufen')).toBeVisible(); expect(await seen()).toBeNull();
});

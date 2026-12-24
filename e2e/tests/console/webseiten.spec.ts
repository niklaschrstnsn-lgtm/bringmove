/* Konsole: kostenlose Webseiten von Geschäften prüfen, ablehnen, freigeben, ausblenden */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };

test('Webseiten: ablehnen mit Grund, freigeben, ausblenden und wieder einblenden', async ({ page, request }) => {
  const tag = String(Date.now()).slice(-6), name = `Radwerk ${tag}`;
  const reg = await (await request.post('/api/auth/register', { data: { role: 'shop', phone: `0151 ${String(Date.now()).slice(-7)}`, firstName: 'Berta', lastName: 'Test', email: `seite${tag}@e2e.test`, password: 'Sicher!Passwort1', acceptTerms: true } })).json();
  const headers = { authorization: 'Bearer ' + reg.token };
  // Ohne bestätigte E-Mail-Adresse und Handynummer lässt sich nichts veröffentlichen
  const { devCode } = await (await request.post('/api/me/phone/send-code', { headers, data: { phone: `0151 7${tag}` } })).json();
  expect((await request.post('/api/me/phone/verify', { headers, data: { code: devCode } })).ok()).toBeTruthy();
  const { devToken } = await (await request.post('/api/me/email/send-verification', { headers })).json();
  expect((await request.post('/api/auth/email/verify', { data: { token: devToken } })).ok()).toBeTruthy();
  const doc = (await (await request.post('/api/local/mine', { headers, data: { branch: 'bike', name, zip: '64283' } })).json()).site.draft;
  Object.assign(doc, { services: [{ name: 'Fahrradreparatur', text: '' }], about: { text: 'Wir reparieren Räder aller Marken und beraten dich in Ruhe. Komm einfach mit deinem Rad vorbei, wir schauen es uns an.', image: null },
    contact: { ...doc.contact, street: 'Testweg 3', city: 'Darmstadt', phone: '06151 654321', email: 'rad@e2e.test' }, imprint: { ...doc.imprint, company: name, legalForm: 'Einzelunternehmen', representative: 'Berta Test' } });
  expect((await request.put('/api/local/mine', { headers, data: { doc } })).ok()).toBeTruthy();
  const send = async () => { const r = await request.post('/api/local/mine/publish', { headers, data: { confirm: true } }), b = await r.json(); expect(r.ok(), JSON.stringify(b)).toBeTruthy(); return b.site; };
  const first = await send(); expect(first.status).toBe('review');
  const path = `/geschaefte/radwerk-${tag}-darmstadt`, status = async () => (await request.get(path)).status();
  expect(await status()).toBe(404);

  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email); await page.getByLabel('Passwort').fill(OWNER.password); await page.getByRole('button', { name: 'Anmelden' }).click();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: /^Marktplatz/ }).click();
  await page.getByRole('button', { name: 'Webseiten', exact: true }).click();
  const card = page.locator('.card', { hasText: name });
  await expect(card.getByText('neu, prüfen')).toBeVisible(); await expect(card.getByText('Testweg 3 64283 Darmstadt')).toBeVisible();
  if (process.env.LOCAL_SHOTS) await page.screenshot({ path: `${process.env.LOCAL_SHOTS}/konsole.png` });
  page.once('dialog', d => d.accept('Bitte die Hausnummer prüfen')); await card.getByRole('button', { name: 'Ablehnen' }).click();
  await expect(card).toHaveCount(0); expect(await status()).toBe(404);
  await send(); await page.reload(); await page.getByRole('button', { name: 'Webseiten', exact: true }).click();
  page.once('dialog', d => d.accept()); await card.getByRole('button', { name: 'Freigeben' }).click();
  await expect(card.getByText('online', { exact: true })).toBeVisible(); expect(await status()).toBe(200);
  page.once('dialog', d => d.accept('Angaben stimmen nicht')); await card.getByRole('button', { name: 'Ausblenden' }).click();
  await expect(card.getByText('Ausgeblendet: Angaben stimmen nicht')).toBeVisible(); expect(await status()).not.toBe(200);
  await card.getByRole('button', { name: 'Wieder einblenden' }).click();
  await expect(card.getByText('online', { exact: true })).toBeVisible(); expect(await status()).toBe(200);

  // Besucher über Google: Die Zahlen des Geschäfts ändern sich sofort, ein Tipp auf „Route“ wird gezählt
  const stats = async () => (await request.get('/api/local/mine/stats', { headers })).json(), before = await stats();
  const ctx = await page.context().browser()!.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', viewport: { width: 390, height: 844 } }), guest = await ctx.newPage();
  await guest.goto(path, { referer: 'https://www.google.com/' }); await expect(guest.locator('h1')).toHaveText('Fahrräder. Service. Leidenschaft.');
  await guest.locator('a[data-tipp="route"]').first().evaluate(a => { a.addEventListener('click', e => e.preventDefault()); (a as HTMLElement).click(); });
  await expect.poll(async () => { const s = await stats(); return [s.live - before.live, s.today.visitors - before.today.visitors, s.sources.find((x: { id: string }) => x.id === 'google')?.n, s.taps.route]; }).toEqual([1, 1, 1, 1]);
  for (const [n, u] of [['uebersicht', '/geschaefte'], ['stadt', '/geschaefte/darmstadt']]) { await guest.goto(u); await expect(guest.locator('h1')).toBeVisible(); expect(await guest.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); if (process.env.LOCAL_SHOTS) await guest.screenshot({ path: `${process.env.LOCAL_SHOTS}/${n}.png` }); }
  await ctx.close();
});

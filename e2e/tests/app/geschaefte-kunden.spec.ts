/* Geschäfte → Kunden: ein freigegebener Händler liefert an einen Empfänger; Empfänger bekommt nach der Buchung eine E-Mail */
import { test, expect } from '@playwright/test';
import { open, login, back, watchErrors, btn, createRequest, PASSWORD, PHOTO } from './helpers';

test('Händler übernimmt die Geschäftsadresse, gibt einen Empfänger an – Kurier sieht keine E-Mail, Empfänger wird bei Buchung informiert', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  // Händlerkonto und Kurier direkt in der Demo anlegen; die Freigabe des Händlerprofils (sonst Konsole) wird nachgestellt
  const acc = await page.evaluate(async ({ photo, PASSWORD }) => {
    const demo = (globalThis as any).BringMoveDemo; await demo.ready;
    const R = async (m: string, u: string, token?: string, body?: any) => {
      const r = await demo.request(m, '/api' + u, token ? { Authorization: 'Bearer ' + token } : {}, body);
      if (r.status >= 300) throw new Error(`${m} ${u} → ${r.status} ${JSON.stringify(r.body)}`);
      return r.body;
    };
    const tag = String(Date.now()).slice(-6);
    const account = async (role: string, first: string) => {
      const email = `${first.toLowerCase()}${tag}@e2e.test`;
      const { token, user } = await R('POST', '/auth/register', undefined, { role, firstName: first, lastName: 'Laden', email, password: PASSWORD, acceptTerms: true, phone: `0151 7${tag}${role === 'driver' ? 1 : 2}` });
      const { devCode } = await R('POST', '/me/phone/send-code', token, {});
      await R('POST', '/me/phone/verify', token, { code: devCode });
      const { devToken } = await R('POST', '/me/email/send-verification', token, {});
      await R('POST', '/auth/email/verify', undefined, { token: devToken });
      return { token, email, id: user.id };
    };
    const up = async (t: string) => (await R('POST', '/uploads', t, { __file: photo, mime: 'image/jpeg' })).id;
    const c = await account('customer', 'Hanna');
    await R('PUT', '/market/business', c.token, { name: 'Blumen Kranz', legalForm: 'Einzelunternehmen', street: 'Ludwigstraße 3', zip: '64283', city: 'Darmstadt', email: 'laden@e2e.test', phone: '06151 654321',
      representative: 'Hanna Laden (Inhaberin)', registerCourt: '', registerNo: '', vatId: 'DE123456789', withdrawal: 'Widerrufsbelehrung: Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.', confirm: true });
    (globalThis as any).__BM_DB.run(`UPDATE business_sellers SET status = 'approved' WHERE user_id = ?`, [c.id]);
    const d = await account('driver', 'Dirk');
    await R('POST', '/driver/onboarding', d.token, { trade: 'registered', tradePhotoId: await up(d.token), insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Dirk', lastName: 'Laden', birthDate: '12.03.1994',
      vehicleType: 'Kombi', vehiclePlate: 'DA-GK 22', idPhotoIds: [await up(d.token), await up(d.token)], licensePhotoIds: [await up(d.token), await up(d.token)], selfiePhotoId: await up(d.token) });
    await R('POST', '/driver/online', d.token, { online: true });
    return { shop: c.email, shopToken: c.token, driver: d.token };
  }, { photo: PHOTO, PASSWORD });

  await login(page, acc.shop);
  await createRequest(page, 'Blumenstrauß groß', { shop: 'Blumen Kranz', recipient: { name: 'Paula Empfänger', email: 'paula@e2e.test' } });
  await expect(page.getByText('Ludwigstraße 3', { exact: false }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/Paula Empfänger · paula@e2e\.test/).filter({ visible: true })).toBeVisible();
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText('Blumenstrauß groß').first()).toBeVisible();
  await page.getByText('Blumenstrauß groß').first().click();
  await expect(page.getByText('Paula Empfänger · wird nach der Buchung informiert').filter({ visible: true })).toBeVisible();

  // Kurier bietet an (ohne Empfängerdaten zu sehen), das Geschäft bucht → E-Mail an den Empfänger
  const res = await page.evaluate(async ({ driver, shop }) => {
    const demo = (globalThis as any).BringMoveDemo;
    const R = async (m: string, u: string, t?: string, body?: any) => (await demo.request(m, '/api' + u, t ? { Authorization: 'Bearer ' + t } : {}, body)).body;
    const market = await R('GET', '/driver/market?all=1', driver);
    const o = market.find((x: any) => x.title === 'Blumenstrauß groß');
    const job = await R('GET', `/orders/${o.id}`, driver);
    await R('POST', `/orders/${o.id}/offer`, driver, { price: 25 });
    const offer = (await R('GET', `/orders/${o.id}/offers`, shop))[0];
    await R('POST', `/orders/${o.id}/offers/${offer.id}/accept`, shop, { withdrawalConsent: true });
    await new Promise(r => setTimeout(r, 100));
    const db = (globalThis as any).__BM_DB;
    const st = db.prepare('SELECT subject FROM email_outbox WHERE to_email = ?'); st.bind(['paula@e2e.test']);
    const subjects: string[] = []; while (st.step()) subjects.push(String(st.getAsObject().subject)); st.free();
    return { leaked: JSON.stringify([market, job]).includes('paula@e2e.test'), subjects };
  }, { driver: acc.driver, shop: acc.shopToken });
  expect(res.leaked).toBe(false);
  expect(res.subjects).toEqual(['Blumen Kranz liefert dir „Blumenstrauß groß“']);
  // Ansicht neu laden (ohne Seiten-Reload: die Demo-Datenbank liegt im Speicher)
  await back(page);
  await page.getByText('Blumenstrauß groß').first().click();
  await expect(page.getByText('Paula Empfänger · per E-Mail informiert').filter({ visible: true })).toBeVisible({ timeout: 15_000 });
  expect(errors).toEqual([]);
});

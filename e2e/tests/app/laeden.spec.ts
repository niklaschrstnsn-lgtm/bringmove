/* Laden-Profile (vorerst aus): Laden anlegen, Artikel, sichtbar nach Freigabe, folgen, bewerten, antworten, liefern lassen */
import { test, expect, type Page } from '@playwright/test';
import { open, login, watchErrors, btn, fill, withPhoto, PASSWORD } from './helpers';

const text = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).last();
async function accounts(page: Page) {
  return page.evaluate(async PASSWORD => {
    const demo = (globalThis as any).BringMoveDemo; await demo.ready;
    const R = async (m: string, u: string, token?: string, body?: any) => {
      const r = await demo.request(m, '/api' + u, token ? { Authorization: 'Bearer ' + token } : {}, body);
      if (r.status >= 300) throw new Error(`${m} ${u} → ${r.status} ${JSON.stringify(r.body)}`);
      return r.body;
    };
    const tag = String(Date.now()).slice(-6);
    const account = async (first: string, k: number) => {
      const email = `${first.toLowerCase()}${tag}@e2e.test`;
      const { token, user } = await R('POST', '/auth/register', undefined, { role: 'customer', firstName: first, lastName: 'Test', email, password: PASSWORD, acceptTerms: true, phone: `0151 6${tag}${k}` });
      const { devCode } = await R('POST', '/me/phone/send-code', token, {}); await R('POST', '/me/phone/verify', token, { code: devCode });
      const { devToken } = await R('POST', '/me/email/send-verification', token, {}); await R('POST', '/auth/email/verify', undefined, { token: devToken });
      return { email, token, id: user.id };
    };
    const shop = await account('Berta', 1), kunde = await account('Kim', 2);
    await R('PUT', '/market/business', shop.token, { name: 'Blumen Test', legalForm: 'Einzelunternehmen', street: 'Testweg 3', zip: '64283', city: 'Darmstadt', email: 'laden@e2e.test', phone: '06151 654321',
      representative: 'Berta Test (Inhaberin)', registerCourt: '', registerNo: '', vatId: '', smallBusiness: true, withdrawal: 'Widerrufsbelehrung: Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.', confirm: true });
    return { shop, kunde };
  }, PASSWORD);
}
const approve = (page: Page, id: string) => page.evaluate(i => (globalThis as any).__BM_DB.run(`UPDATE business_sellers SET status = 'approved' WHERE user_id = ?`, [i]), id);
/** Konto wechseln: gleicher Browser, gleiche Datenbank */
async function as(page: Page, token: string) {
  await page.waitForTimeout(500); // Demo speichert die Datenbank kurz verzögert
  await page.evaluate(t => localStorage.setItem('bringmove.token', t), token);
  await page.goto('/');
  await btn(page, 'Läden in deiner Nähe').click();
}

test('Laden anlegen, Artikel zeigen, folgen, bewerten, antworten und liefern lassen', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem('bringmove.preview.shops', '1'));
  await open(page);
  const { shop, kunde } = await accounts(page);
  await login(page, shop.email);
  await btn(page, 'Läden in deiner Nähe').click();
  await btn(page, /Mein Laden/).click();
  await expect(text(page, /prüft noch deine Angaben/)).toBeVisible();
  await btn(page, /^Kategorie/).click(); await btn(page, 'Blumen & Geschenke').click();
  await fill(page, 'Über den Laden', 'Frische Sträuße.');
  await page.getByRole('switch', { name: 'Montag geöffnet' }).click();
  await btn(page, 'Mittagspause hinzufügen').click();
  await expect(page.getByLabel('Von (2)').filter({ visible: true })).toHaveValue('14:00');
  await btn(page, 'Laden anlegen').click();
  await btn(page, 'Artikel').click(); await btn(page, 'Artikel hinzufügen').click();
  await withPhoto(page, () => btn(page, 'Foto hinzufügen').click());
  await expect(btn(page, 'Foto ändern')).toBeVisible();
  await fill(page, 'Name', 'Rosenstrauß'); await fill(page, 'Preis (leer = auf Anfrage)', '24,90'); await fill(page, 'Abteilung (freiwillig)', 'Sträuße');
  await btn(page, 'Artikel speichern').click();
  await expect(text(page, '1 von 10')).toBeVisible();

  // Vor der Freigabe nicht zu finden, danach schon
  await as(page, kunde.token);
  await expect(text(page, 'Keinen Laden gefunden')).toBeVisible();
  await approve(page, shop.id);
  await page.getByPlaceholder('Laden oder Artikel suchen').fill('rosen');
  await btn(page, 'Laden Blumen Test').click();
  await btn(page, 'Folgen').click();
  await expect(btn(page, 'Du folgst')).toBeVisible();
  await btn(page, 'Bewertungen').click(); await btn(page, 'Laden bewerten').click();
  await btn(page, '4 Sterne').click(); await fill(page, 'Was möchtest du sagen? (freiwillig)', 'Schöner Strauß.');
  await btn(page, 'Bewertung veröffentlichen').click();
  await expect(text(page, 'Deine Bewertung')).toBeVisible();
  await btn(page, 'Artikel').click(); await btn(page, 'Artikel Rosenstrauß').click();
  await expect(text(page, /Gekauft und bezahlt wird direkt beim Laden/)).toBeVisible();
  await btn(page, 'Liefern lassen').click();
  await expect(page.getByLabel('Bezeichnung').filter({ visible: true }).last()).toHaveValue('Rosenstrauß');
  await page.waitForTimeout(300);

  // Laden veröffentlicht eine Neuigkeit und antwortet; der Follower bekommt eine Mitteilung
  await as(page, shop.token);
  await btn(page, /Mein Laden/).click();
  await btn(page, 'Neuigkeiten').click(); await fill(page, 'Was gibt es Neues?', 'Heute frische Tulpen.');
  await btn(page, 'Veröffentlichen').click();
  await expect(text(page, 'Noch 3 von 4 in 30 Tagen.')).toBeVisible();
  await btn(page, 'Laden ansehen').click(); await btn(page, 'Bewertungen').click();
  await btn(page, 'Antworten').click(); await fill(page, 'Deine Antwort', 'Danke dir!'); await btn(page, 'Antwort veröffentlichen').click();
  await expect(text(page, 'Danke dir!')).toBeVisible();
  const news = await page.evaluate(async t => { const r = await (globalThis as any).BringMoveDemo.request('GET', '/api/notifications', { Authorization: 'Bearer ' + t }); return JSON.stringify(r.body); }, kunde.token);
  expect(news).toContain('Neues von Blumen Test'); expect(news).toContain('Blumen Test hat geantwortet');
  expect(errors).toEqual([]);
});

test('Ohne Schalter bleiben Läden aus: „Shops“ ist nicht antippbar, die Seite zeigt „Bald“', async ({ page }) => {
  await open(page);
  const { kunde } = await accounts(page);
  await login(page, kunde.email);
  await expect(page.getByLabel('Shops – bald verfügbar').filter({ visible: true }).last()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Läden in deiner Nähe' })).toHaveCount(0);
});

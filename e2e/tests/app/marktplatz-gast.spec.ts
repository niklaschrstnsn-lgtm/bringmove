/* Marktplatz als Gast (Wunsch Eigentümer 25.12.2026, wie bei Kleinanzeigen): ansehen und suchen ohne Konto,
 * Schreiben, Kaufen, Merken und Verkaufen führen zu „Dafür brauchst du ein Konto“ und danach zurück zum Inserat. GAST_BILDER=<Ordner> speichert Bilder. */
import { test, expect, type Page } from '@playwright/test';
import { open, marketPreview, register, registerForm, verifyCustomer, logout, email, watchErrors, btn, fill, back, withPhoto, itemBasics, PASSWORD } from './helpers';

const text = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).first();
const shot = async (page: Page, name: string) => { if (process.env.GAST_BILDER) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.GAST_BILDER}/${name}.png` }); } };
const card = (page: Page) => page.getByRole('button', { name: /^Rennrad Peugeot, 120/ }).filter({ visible: true }).last();
const sheet = (page: Page) => text(page, 'Dafür brauchst du ein Konto');
/** Fenster ist da und lässt sich ohne Folgen schließen */
async function asks(page: Page, reason: RegExp) { await expect(sheet(page)).toBeVisible(); await expect(text(page, reason)).toBeVisible(); await btn(page, 'Weiter ansehen').click(); await expect(sheet(page)).toHaveCount(0); }

test('Gast: stöbern und suchen frei, Handeln nur mit Konto, danach zurück zum Inserat', async ({ page }) => {
  const errors = watchErrors(page), seller = email('gv');
  await marketPreview(page, { groups: true }); await open(page, { paymode: 'direct' });
  await register(page, 'customer', { first: 'Vera', last: 'Verkauf', email: seller }); await verifyCustomer(page, '0151 33336666');
  await page.getByRole('tab', { name: /^Anfragen:/ }).filter({ visible: true }).click(); await btn(page, 'Artikel verkaufen').click();
  await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click()); await expect(text(page, 'Titelbild')).toBeVisible();
  await fill(page, 'Titel', 'Rennrad Peugeot');
  await page.getByRole('button', { name: /Kategorie/ }).filter({ visible: true }).last().click(); await page.getByText('Möbel & Wohnen', { exact: true }).filter({ visible: true }).last().click();
  await itemBasics(page); await fill(page, 'Preis', '120'); await fill(page, 'PLZ', '64285'); await btn(page, 'Veröffentlichen').click();
  await expect(text(page, '120,00 €')).toBeVisible(); await back(page); await logout(page);

  // Startseite → Marktplatz ohne Konto
  await shot(page, '1-start'); await btn(page, 'Nur im Marktplatz stöbern').click();
  await expect(card(page)).toBeVisible(); await expect(btn(page, 'Anmelden')).toBeVisible(); await shot(page, '2-marktplatz');
  await page.getByLabel('Marktplatz durchsuchen').filter({ visible: true }).fill('rennrad'); await expect(btn(page, 'Suche speichern')).toBeVisible(); await expect(card(page)).toBeVisible();
  await btn(page, 'Suche speichern').click(); await asks(page, /speichern wir deine Suche/);
  await btn(page, 'Artikel verkaufen').click(); await asks(page, /Um etwas zu verkaufen/);

  // Inserat: alles sichtbar, jede Handlung fragt nach dem Konto
  await card(page).click(); await expect(text(page, 'Vera V.')).toBeVisible(); await shot(page, '3-inserat');
  await expect(page.getByText(seller)).toHaveCount(0); await expect(page.getByText(/3333 ?6666/)).toHaveCount(0);
  await btn(page, 'Merken').click(); await asks(page, /merken wir uns dieses Inserat/);
  await btn(page, /^Kaufen für/).click(); await asks(page, /Zum Kaufen/);
  if (await page.getByRole('button', { name: 'Preis vorschlagen' }).filter({ visible: true }).count()) { await btn(page, 'Preis vorschlagen').click(); await asks(page, /Preisvorschlag/); }
  // Melden bleibt ohne Konto möglich (beim Inserat und bei der Person)
  await btn(page, 'Inserat melden').click(); await expect(btn(page, 'Meldung senden')).toBeVisible(); await btn(page, 'Abbrechen').click();
  await text(page, 'Vera V.').click(); await btn(page, 'Verkäufer melden').click(); await page.getByRole('radio').filter({ visible: true }).first().click(); await btn(page, 'Meldung senden').click();
  await expect(text(page, 'Danke für deine Meldung')).toBeVisible(); await back(page);

  // Anschreiben → registrieren → bestätigen → wieder beim Inserat, jetzt geht die Nachricht
  await btn(page, 'Nachricht').click(); await expect(sheet(page)).toBeVisible(); await shot(page, '4-fenster');
  await btn(page, 'Kostenlos registrieren').click(); await expect(page.getByText('Werde Teil unserer Community').filter({ visible: true }).first()).toBeVisible();
  await registerForm(page, 'customer', { first: 'Kai', last: 'Kauf', email: email('gk') }); await verifyCustomer(page, '0151 55557777');
  await expect(text(page, 'Rennrad Peugeot')).toBeVisible(); await expect(page).toHaveURL(/\/market\/item\//); await shot(page, '5-zurueck');
  await btn(page, 'Nachricht').click(); await expect(page).toHaveURL(/\/chat\//);
  expect(errors).toEqual([]);
});

test('Gast: anmelden führt zurück, direkte Links zu eigenen Seiten zeigen den Weg zum Konto', async ({ page }) => {
  const errors = watchErrors(page), mail = email('ga'), go = (to: string) => page.evaluate(p => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, to);
  await marketPreview(page, { groups: true }); await open(page, { paymode: 'direct' });
  await register(page, 'customer', { first: 'Ada', last: 'Alt', email: mail }); await verifyCustomer(page, '0151 22224444'); await logout(page);
  for (const path of ['sell', 'mine', 'searches', 'payouts', 'business', 'purchase/gibtsnicht']) {
    await go(`/market/${path}`); await expect(sheet(page)).toBeVisible(); await expect(btn(page, 'Kostenlos registrieren')).toBeVisible();
    if (path === 'mine') await shot(page, '6-direkter-link');
  }
  // Registrieren und Anmelden behalten das Ziel; fremde Ziele zählen nicht
  await go('/market/sell'); await btn(page, 'Kostenlos registrieren').click(); await btn(page, 'Einloggen').click();
  await expect(btn(page, 'Noch kein Konto? Kostenlos registrieren')).toBeVisible();
  await fill(page, 'E-Mail', mail); await fill(page, 'Passwort', PASSWORD); await btn(page, 'Anmelden').click();
  await expect(btn(page, 'Fotos hinzufügen')).toBeVisible(); await back(page); await logout(page);
  await go('/login?weiter=https://example.org/market'); await expect(btn(page, 'Anmelden')).toBeVisible(); await expect(page.getByText('Noch kein Konto? Kostenlos registrieren')).toHaveCount(0);
  await fill(page, 'E-Mail', mail); await fill(page, 'Passwort', PASSWORD); await btn(page, 'Anmelden').click();
  await expect(page.getByRole('tab', { name: 'Community' }).filter({ visible: true })).toBeVisible(); await expect(page).toHaveURL(/\/customer$/);
  expect(errors).toEqual([]);
});

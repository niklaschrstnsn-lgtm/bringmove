/* Ansicht „Einfach & groß“: einschalten mit Rückfrage, am Konto gespeichert, gleiche Abläufe, wieder ausschalten */
import { test, expect, type Page } from '@playwright/test';
import { open, register, verifyCustomer, watchErrors, btn, fill, login, account, back } from './helpers';

const see = (page: Page, text: string | RegExp) => expect(page.getByText(text).filter({ visible: true }).last()).toBeVisible();
const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name }).filter({ visible: true }).last();
const shot = async (page: Page, name: string) => { if (process.env.SENIOR_BILDER) { await page.waitForTimeout(name === '09-konto' || name === '03-geschaefte' ? 4500 : 1500); await page.screenshot({ path: `${process.env.SENIOR_BILDER}/${name}.png` }); } };
async function turnOn(page: Page) {
  if (!new URL(page.url()).pathname.endsWith('/account')) await account(page);
  await page.getByRole('switch', { name: 'Ansicht Einfach und groß' }).filter({ visible: true }).last().click();
  await see(page, 'Einfache Ansicht einschalten?');
}

test('Seniorenmodus: Rückfrage, gespeichert nach Neuladen und Neuanmeldung, wieder ausschaltbar', async ({ page }) => {
  const errors = watchErrors(page), mail = `erna${Date.now()}@e2e.test`;
  await open(page);
  await register(page, 'customer', { first: 'Erna', last: 'Senior', email: mail, phone: '0151 33445566' });
  await verifyCustomer(page);
  // Nein ändert nichts
  await turnOn(page);
  await shot(page, '00-rueckfrage');
  await btn(page, 'Abbrechen').click(); await back(page);
  await expect(tab(page, 'Profil')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Entdecken' })).toHaveCount(0);
  // Ja stellt die ganze App um
  await turnOn(page);
  await btn(page, 'Einfache Ansicht einschalten').click();
  await see(page, 'Guten Tag!');
  await shot(page, '01-start');
  await expect(tab(page, 'Meine Aufträge')).toBeVisible();
  // bleibt nach Neuladen (die Demo sichert ihre Daten erst nach 250 ms im Browser)
  await page.waitForTimeout(800);
  await page.reload();
  await see(page, 'Guten Tag!');
  // Konto erreichbar, abmelden und neu anmelden: weiter an
  await btn(page, 'Mein Konto und Einstellungen').click();
  await shot(page, '09-konto');
  await btn(page, 'Abmelden').click();
  if (await btn(page, 'Abmelden').isVisible().catch(() => false)) await btn(page, 'Abmelden').click();
  await expect(page.getByText('Sie haben Fragen?').last()).toBeVisible();
  await login(page, mail);
  await see(page, 'Guten Tag!');
  // ausschalten
  await btn(page, 'Mein Konto und Einstellungen').click();
  await page.getByRole('switch', { name: 'Ansicht Einfach und groß' }).filter({ visible: true }).last().click();
  await btn(page, 'Normale Ansicht einschalten').click();
  await expect(tab(page, 'Profil')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Entdecken' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Seniorenmodus: Hilfe im Alltag, Geschäfte, Assistent und Anfrage führen in die gewohnten Abläufe', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Karl', last: 'Senior', email: `karl${Date.now()}@e2e.test`, phone: '0151 33445577' });
  await verifyCustomer(page);
  await turnOn(page);
  await btn(page, 'Einfache Ansicht einschalten').click();
  // Hilfe im Alltag: was es noch nicht gibt, ist nicht antippbar
  await btn(page, 'Hilfe im Alltag').click();
  await see(page, 'Unterstützung, wenn Sie sie brauchen.');
  await shot(page, '02-alltag');
  await expect(page.getByRole('button', { name: 'Gartenhilfe' })).toHaveCount(0);
  await btn(page, 'Abholung').click();
  // Ihre Anfrage: eine Frage pro Seite, ohne Eingabe geht es nicht weiter, nur ein Zurück
  await see(page, 'Was soll abgeholt werden?'); await see(page, 'Frage 1 von 7');
  await expect(page.getByRole('button', { name: 'Zurück', exact: true }).filter({ visible: true })).toHaveCount(1);
  await btn(page, 'Weiter').click();
  await see(page, 'Bitte schreiben Sie kurz, worum es geht.');
  const thing = page.getByPlaceholder('Zum Beispiel: Paket, Lampe').filter({ visible: true }).last();
  await thing.fill('P i s t o l e'); await btn(page, 'Weiter').click();
  await see(page, 'Was soll abgeholt werden?'); await see(page, /nicht/);
  await thing.fill('Stehlampe');
  await shot(page, '04-anfrage');
  await btn(page, 'Weiter').click();
  await see(page, /^Wie groß ist es\?$/);
  await page.goto('/');
  await see(page, 'Guten Tag!');
  // Geschäfte
  await tab(page, 'Entdecken').click();
  await see(page, 'Geschäfte in Ihrer Nähe');
  await shot(page, '03-geschaefte');
  // Leere Gruppen gibt es nicht; ohne Geschäfte steht nur ein Hinweis da
  await expect(page.getByRole('button', { name: 'Blumen ansehen' }).filter({ visible: true })).toHaveCount(0);
  // Assistent mit festen Regeln
  await tab(page, 'Start').click();
  await btn(page, 'Assistent: Tastatur').click();
  await fill(page, 'Ihr Wunsch', 'Ich brauche jemanden für Rasen mähen');
  await btn(page, 'Weiter').click();
  await see(page, /^Das können wir noch nicht\./);
  await fill(page, 'Ihr Wunsch', 'Bitte einen Sessel bei meiner Schwester abholen');
  await btn(page, 'Weiter').click();
  await shot(page, '08-assistent');
  await btn(page, 'Ja, Anfrage beginnen').click();
  await see(page, /^Was soll /);
  await expect.poll(() => page.locator('input:visible').evaluateAll(els => els.some(e => /Sessel/.test((e as HTMLInputElement).value)))).toBe(true);
  for (const [name, path] of [['10-auftraege', '/customer/orders'], ['11-nachrichten', '/customer/messages'], ['12-hilfe', '/help']] as const) { if (!process.env.SENIOR_BILDER) break;
    await page.evaluate(p => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path); await shot(page, name); }
  expect(errors).toEqual([]);
});

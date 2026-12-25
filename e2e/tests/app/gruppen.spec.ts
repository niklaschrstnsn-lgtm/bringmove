/* Gruppen (app/groups): suchen, beitreten mit Regeln und Alter, mit Foto schreiben, „Gefällt mir“, antworten, Anfragen beantworten, löschen, melden, verlassen.
 * In der Demo ist Admin, wer als Erstes beitritt (dort gibt es keine Konsole). */
import { expect, test, type Page } from '@playwright/test';
import { back, btn, email, fill, login, logout, open, register, watchErrors, withPhoto } from './helpers';

const SHOTS = process.env.GRUPPEN_BILDER, shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(900); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
if (SHOTS) test.use({ deviceScaleFactor: 2 });
const see = (page: Page, text: string | RegExp) => expect(page.getByText(text).filter({ visible: true }).last()).toBeVisible();
const gone = (page: Page, text: string | RegExp) => expect(page.getByText(text).filter({ visible: true })).toHaveCount(0);
const toGroups = async (page: Page) => { await btn(page, 'Gruppen aus deinem Ort').click(); await expect(btn(page, 'Gruppe Bessungen')).toBeVisible(); };
const tab = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
const home = async (page: Page) => { while (!(await page.getByText('Mehr bei BringMove').filter({ visible: true }).count())) { await back(page); await page.waitForTimeout(300); } };
async function join(page: Page, group: string, send = 'Beitreten') {
  await btn(page, `Gruppe ${group}`).click(); await see(page, 'So läuft es in der Gruppe');
  await btn(page, send === 'Beitreten' ? 'Gruppe beitreten' : 'Beitritt anfragen').click();
  await expect(btn(page, send)).toBeDisabled(); await page.getByRole('checkbox', { name: /mindestens 18 Jahre/ }).filter({ visible: true }).click(); await shot(page, `beitritt-${send === 'Beitreten' ? 'offen' : 'anfrage'}`); await btn(page, send).click();
}

test('Gruppe: beitreten, schreiben, Anfrage annehmen, antworten, melden, löschen', async ({ page }) => {
  const errors = watchErrors(page), anna = email('anna'), ben = email('ben');
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Anna', last: 'Berg', email: anna });
  await toGroups(page); if (SHOTS) await page.waitForTimeout(4000); await shot(page, 'liste');
  // Suchen und Umschalten
  await page.getByPlaceholder('Gruppe suchen').filter({ visible: true }).fill('schenk'); await expect(btn(page, 'Gruppe Zu verschenken Darmstadt')).toBeVisible(); await expect(page.getByRole('button', { name: 'Gruppe Bessungen' }).filter({ visible: true })).toHaveCount(0);
  await page.getByPlaceholder('Gruppe suchen').filter({ visible: true }).fill('gibtsnicht'); await see(page, 'Keine Gruppe gefunden'); await page.getByPlaceholder('Gruppe suchen').filter({ visible: true }).fill('');
  await tab(page, 'Städte').click(); await expect(page.getByRole('button', { name: 'Gruppe TU Darmstadt' }).filter({ visible: true })).toHaveCount(0); await tab(page, 'Meine Gruppen').click(); await see(page, 'Noch in keiner Gruppe'); await tab(page, 'Alle Gruppen').click();
  await join(page, 'Bessungen'); await see(page, 'Noch keine Beiträge');
  // Kontaktdaten kommen nicht durch, der Text bleibt stehen
  await btn(page, 'Beitrag schreiben').click(); await expect(btn(page, 'Beitrag veröffentlichen')).toBeDisabled(); await tab(page, 'Hilfe').click(); await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click()); await expect(page.getByLabel('Foto 1', { exact: true }).filter({ visible: true })).toBeVisible();
  await fill(page, 'Titel', 'Umzugshilfe am 1. März'); await btn(page, /Thema/).click(); await page.getByText('Umzugshilfe', { exact: true }).last().click();
  await fill(page, 'Beschreibung', 'Ruf mich an: 0151 23456789'); await btn(page, 'Beitrag veröffentlichen').click(); await see(page, /Telefonnummer erkannt/);
  await fill(page, 'Beschreibung', 'Ich ziehe am 1. März innerhalb von Bessungen um. Wer hilft mir zwei Stunden beim Tragen? Pizza gibt es auch.'); await gone(page, /Telefonnummer erkannt/); await shot(page, 'schreiben');
  await btn(page, 'Beitrag veröffentlichen').click(); await see(page, /Wer hilft mir zwei Stunden/); await see(page, 'Umzugshilfe am 1. März'); await expect(btn(page, 'Foto 1 von 1 vergrößern')).toBeVisible(); await shot(page, 'gruppe');
  await btn(page, 'Gefällt mir').click(); await expect(btn(page, 'Gefällt mir · 1')).toBeVisible();
  await tab(page, 'Info').click(); await see(page, 'So läuft es in der Gruppe'); await tab(page, 'Mitglieder').click(); await btn(page, 'Titelbild ändern').click(); await shot(page, 'titelbild'); await btn(page, 'Bild Café nehmen').click(); await see(page, 'Titelbild geändert');
  const sw = page.getByRole('switch', { name: 'Beitritt nur auf Anfrage' }).filter({ visible: true }); await sw.click(); await expect(sw).toBeChecked();
  await home(page); await logout(page);

  // Ben fragt an und sieht vorher nichts
  await register(page, 'customer', { first: 'Ben', last: 'Kurz', email: ben }); await toGroups(page); await join(page, 'Bessungen', 'Anfrage senden');
  await see(page, /Deine Anfrage ist gesendet/); await gone(page, /Wer hilft mir/); await home(page); await logout(page);
  await login(page, anna); await toGroups(page); await see(page, '1 Anfrage'); await btn(page, 'Gruppe Bessungen').click(); await btn(page, '1 Anfrage beantworten').click(); await see(page, 'Ben K.'); await shot(page, 'mitglieder');
  await btn(page, 'Annehmen').click(); await see(page, '2 Mitglieder'); await home(page); await logout(page);

  // Ben antwortet, meldet Annas Beitrag und verlässt die Gruppe
  await login(page, ben); await toGroups(page); await btn(page, 'Gruppe Bessungen').click(); await btn(page, 'Gefällt mir · 1').click(); await expect(btn(page, 'Gefällt mir · 2')).toBeVisible(); await btn(page, 'Beitrag von Anna B. öffnen').click();
  await see(page, 'Noch keine Antworten.'); await expect(page.getByRole('button', { name: 'Foto 1 von 1 vergrößern' }).filter({ visible: true })).toHaveCount(1); await btn(page, 'Foto 1 von 1 vergrößern').click(); await btn(page, 'Foto schließen').click();
  await fill(page, 'Deine Antwort', 'Ich habe Zeit und bringe Handschuhe mit.'); await btn(page, 'Antworten').click(); await expect(page.getByText('Ich habe Zeit und bringe Handschuhe mit.').filter({ visible: true }).first()).toBeVisible(); await shot(page, 'beitrag');
  await btn(page, 'Beitrag von Anna B. melden').click(); await expect(btn(page, 'Melden')).toBeDisabled(); await page.getByRole('radio', { name: 'Etwas anderes' }).filter({ visible: true }).click(); await shot(page, 'melden'); await btn(page, 'Melden').click(); await see(page, 'Meldung eingegangen');
  await back(page); await tab(page, 'Info').click(); await btn(page, 'Gruppe verlassen').click(); await btn(page, 'Verlassen').click(); await see(page, 'So läuft es in der Gruppe');
  await home(page); await logout(page);

  // Anna löscht als Admin Bens Antwort mit Grund und dann den eigenen Beitrag
  await login(page, anna); await toGroups(page); await btn(page, 'Gruppe Bessungen').click(); await btn(page, 'Beitrag von Anna B. öffnen').click();
  await btn(page, 'Antwort von Ben K. löschen oder melden').click(); await btn(page, 'Antwort löschen').click(); await expect(btn(page, 'Löschen')).toBeDisabled(); await fill(page, 'Grund (Ben K. sieht ihn)', 'Hat sich erledigt'); await btn(page, 'Löschen').click(); await see(page, 'Noch keine Antworten.');
  await btn(page, 'Beitrag löschen').click(); await btn(page, 'Löschen').click(); await see(page, 'Noch keine Beiträge');
  expect(errors).toEqual([]);
});

test('Ausgeschaltet: kein Einstieg, die Seite sagt „Bald verfügbar“', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bringmove.preview.groups', '0'));
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Cora', last: 'Test', email: email('cora') });
  await see(page, 'Mehr bei BringMove'); await gone(page, 'Gruppen aus deinem Ort'); await btn(page, 'Menü öffnen').click(); await see(page, 'Meine Aufträge'); await gone(page, /^Gruppen$/);
});

/* Community nach der Vorlage des Eigentümers (docs/GRUPPEN.md): Startseite, Gruppen, Beiträge, private Nachrichten, Mein Profil. Gruppen: suchen, beitreten mit Regeln und Alter, mit Foto schreiben, „Gefällt mir“, antworten, Anfragen beantworten, löschen, melden, verlassen.
 * In der Demo ist Admin, wer als Erstes beitritt (dort gibt es keine Konsole). */
import { expect, test, type Page } from '@playwright/test';
import { account, back, btn, email, fill, login, logout, open, register, watchErrors, withPhoto } from './helpers';

const SHOTS = process.env.GRUPPEN_BILDER, shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(900); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
if (SHOTS) test.use({ deviceScaleFactor: 2 });
const see = (page: Page, text: string | RegExp) => expect(page.getByText(text).filter({ visible: true }).last()).toBeVisible();
const gone = (page: Page, text: string | RegExp) => expect(page.getByText(text).filter({ visible: true })).toHaveCount(0);
const bar = (page: Page, name: string | RegExp) => page.getByRole('tab', { name }).filter({ visible: true }).last();
const community = async (page: Page) => { await bar(page, 'Community').click(); await see(page, 'Beliebte Gruppen'); };
const toGroups = async (page: Page) => { await community(page); await btn(page, 'Alle Gruppen ansehen').click(); await expect(btn(page, 'Gruppe Bessungen')).toBeVisible(); };
const tab = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
/** Zurück, bis die Leiste unten wieder da ist, dann zur Übersicht */
const home = async (page: Page) => { while (!(await page.getByRole('tab', { name: 'Community' }).filter({ visible: true }).count())) { await back(page); await page.waitForTimeout(300); } };
const post = async (page: Page, kind: string, title: string, text: string) => { await tab(page, kind).click(); await fill(page, 'Titel', title); await fill(page, 'Beschreibung', text); };
/** Unterhaltung in der Liste öffnen (nicht den Papierkorb daneben) */
const chat = (page: Page, name: string) => page.getByText(name, { exact: true }).filter({ visible: true }).last().click();
async function join(page: Page, group: string, send = 'Beitreten') {
  await btn(page, `Gruppe ${group}`).click(); await see(page, 'Nur für Mitglieder');
  await btn(page, send === 'Beitreten' ? 'Gruppe beitreten' : 'Beitritt anfragen').click();
  await expect(btn(page, send)).toBeDisabled(); await page.getByRole('checkbox', { name: /mindestens 18 Jahre/ }).filter({ visible: true }).click(); await shot(page, `beitritt-${send === 'Beitreten' ? 'offen' : 'anfrage'}`); await btn(page, send).click();
}

test('Gruppe: beitreten, schreiben, Anfrage annehmen, antworten, melden, löschen', async ({ page }) => {
  const errors = watchErrors(page), anna = email('anna'), ben = email('ben');
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Anna', last: 'Berg', email: anna });
  await toGroups(page); if (SHOTS) await page.waitForTimeout(4000); await shot(page, 'liste');
  // Suchen und Umschalten
  await btn(page, 'Gruppe suchen').click();
  await page.getByPlaceholder('Gruppe suchen').filter({ visible: true }).fill('schenk'); await expect(btn(page, 'Gruppe Zu verschenken Darmstadt')).toBeVisible(); await gone(page, /^Für alle aus Bessungen/);
  await page.getByPlaceholder('Gruppe suchen').filter({ visible: true }).fill('gibtsnicht'); await see(page, 'Keine Gruppe gefunden'); await btn(page, 'Suche schließen').click();
  await tab(page, 'Städte').click(); await expect(page.getByRole('button', { name: 'Gruppe TU Darmstadt' }).filter({ visible: true })).toHaveCount(0); await tab(page, 'Meine Gruppen').click(); await see(page, 'Noch in keiner Gruppe'); await tab(page, 'Alle Gruppen').click();
  await join(page, 'Bessungen'); await see(page, 'Noch keine Beiträge');
  // Kontaktdaten kommen nicht durch, der Text bleibt stehen
  await btn(page, 'Beitrag schreiben').click(); await expect(btn(page, 'Beitrag veröffentlichen')).toBeDisabled(); await tab(page, 'Hilfe').click(); await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click()); await expect(page.getByLabel('Foto 1', { exact: true }).filter({ visible: true })).toBeVisible();
  await fill(page, 'Titel', 'Umzugshilfe am 1. März'); await btn(page, /^Kategorie/).click(); await btn(page, 'Umzugshilfe').click(); await see(page, 'Umzugshilfe'); await btn(page, /^Standort/).click(); await btn(page, 'Darmstadt-Bessungen').click();
  await fill(page, 'Beschreibung', 'Ruf mich an: 0151 23456789'); await btn(page, 'Beitrag veröffentlichen').click(); await see(page, /Telefonnummer erkannt/);
  await fill(page, 'Beschreibung', 'Ich ziehe am 1. März innerhalb von Bessungen um. Wer hilft mir zwei Stunden beim Tragen? Pizza gibt es auch.'); await gone(page, /Telefonnummer erkannt/); await shot(page, 'schreiben');
  await btn(page, 'Beitrag veröffentlichen').click(); await see(page, /Wer hilft mir zwei Stunden/); await see(page, 'Umzugshilfe am 1. März'); await see(page, /Bessungen · Umzugshilfe/); await expect(btn(page, 'Foto 1 von 1 vergrößern')).toBeVisible(); await shot(page, 'gruppe');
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
  await btn(page, 'Mehr zu: Beitrag von Anna B.').click(); await btn(page, 'Dem Team melden').click(); await expect(btn(page, 'Melden')).toBeDisabled(); await page.getByRole('radio', { name: 'Etwas anderes' }).filter({ visible: true }).click(); await shot(page, 'melden'); await btn(page, 'Melden').click(); await see(page, 'Meldung eingegangen');
  await back(page); await tab(page, 'Info').click(); await btn(page, 'Gruppe verlassen').click(); await btn(page, 'Gruppe verlassen').click(); await see(page, 'Nur für Mitglieder');
  await home(page); await logout(page);

  // Anna löscht als Admin Bens Antwort mit Grund und dann den eigenen Beitrag
  await login(page, anna); await toGroups(page); await btn(page, 'Gruppe Bessungen').click(); await btn(page, 'Beitrag von Anna B. öffnen').click();
  await btn(page, 'Mehr zu: Antwort von Ben K.').click(); await btn(page, 'Antwort löschen').click(); await expect(btn(page, 'Antwort löschen')).toBeDisabled(); await fill(page, 'Grund (Ben K. sieht ihn)', 'Hat sich erledigt'); await btn(page, 'Löschen').click(); await see(page, 'Noch keine Antworten.');
  await btn(page, 'Beitrag löschen').click(); await btn(page, 'Beitrag löschen').click(); await see(page, 'Noch keine Beiträge');
  expect(errors).toEqual([]);
});

test('Community: Beitrag in der Nähe, privat schreiben, Foto, gelesen, blockieren, Mein Profil', async ({ page }) => {
  const errors = watchErrors(page), dora = email('dora'), emil = email('emil');
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Dora', last: 'Haus', email: dora }); await community(page); if (SHOTS) await page.waitForTimeout(3000); await shot(page, '1-community');
  // Ohne Gruppe führt der Knopf erst zu den Gruppen
  await tab(page, 'Verschenken').click(); await see(page, 'Gerade verschenkt niemand etwas.'); await btn(page, 'Beitrag schreiben').click(); await see(page, 'Erst einer Gruppe beitreten'); await btn(page, 'Gruppen ansehen').click(); await expect(btn(page, 'Gruppe Zu verschenken Darmstadt')).toBeVisible(); await shot(page, '2-gruppen');
  await btn(page, 'Gruppe Zu verschenken Darmstadt').click(); await see(page, 'Nur für Mitglieder'); await btn(page, 'Gruppe beitreten').click(); await page.getByRole('checkbox', { name: /mindestens 18 Jahre/ }).filter({ visible: true }).click(); await btn(page, 'Beitreten').click(); await see(page, 'Noch keine Beiträge'); await home(page);
  // Über das runde Plus schreiben, für alle in der Nähe sichtbar
  await bar(page, /^Anfragen:/).click(); await shot(page, 'plus'); await btn(page, /Beitrag schreiben/).click(); await see(page, 'Neuen Beitrag erstellen'); await post(page, 'Verschenken', 'Schreibtisch zu verschenken', 'Stabiler Schreibtisch aus Holz, 120 mal 60 cm. Abholung in Bessungen, zweiter Stock.');
  await page.getByRole('switch', { name: 'In meiner Nähe anzeigen' }).filter({ visible: true }).click(); await see(page, 'Alle in der Community sehen den Beitrag.'); await shot(page, '4-beitrag'); await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click()); await expect(page.getByLabel('Foto 1', { exact: true }).filter({ visible: true })).toBeVisible();
  await btn(page, 'Beitrag veröffentlichen').click(); await see(page, /Stabiler Schreibtisch/); await shot(page, '3-gruppe'); await home(page); await logout(page);

  // Emil ist in keiner Gruppe, sieht den Beitrag in der Nähe und schreibt privat. Mindestalter einmal bestätigen
  await register(page, 'customer', { first: 'Emil', last: 'Roth', email: emil }); await community(page); await tab(page, 'Verschenken').click(); await see(page, 'Schreibtisch zu verschenken'); await shot(page, 'verschenken');
  await expect(btn(page, 'Beitrag schreiben')).toBeVisible(); await page.waitForTimeout(500); // Seitenwechsel abwarten: Die Community darunter hat denselben Ort-Knopf
  await btn(page, 'Ort: Darmstadt und Umgebung').click(); await btn(page, 'Griesheim').click(); await see(page, 'Nichts aus Griesheim'); await btn(page, 'Alle Orte ansehen').click(); await see(page, 'Schreibtisch zu verschenken');
  await btn(page, 'Nachricht an Dora H. schreiben').click(); await expect(btn(page, 'Weiter')).toBeDisabled(); await page.getByRole('checkbox', { name: /mindestens 18 Jahre/ }).filter({ visible: true }).click(); await btn(page, 'Weiter').click();
  const field = page.getByPlaceholder('Nachricht schreiben …').filter({ visible: true }), send = async (t: string) => { await field.fill(t); await btn(page, 'Senden').click(); };
  await expect(btn(page, 'Beitrag Schreibtisch zu verschenken ansehen')).toBeVisible(); await send('Ruf an: 0151 23456789'); await expect(page.getByRole('alert').filter({ visible: true }).last()).toBeVisible(); await expect(field).toHaveValue(/0151/); await see(page, 'Schreib die erste Nachricht.');
  await field.fill('Hallo Dora, ist der Schreibtisch noch da? '); await btn(page, 'Smiley einfügen').click(); await btn(page, 'Smiley 😊').click(); await btn(page, 'Senden').click(); await see(page, /ist der Schreibtisch noch da\? 😊/); await expect(page.getByLabel(/gesendet$/).last()).toBeVisible();
  await back(page); await home(page); await logout(page);

  // Dora antwortet mit Foto, sieht die rote Zahl im Profil
  await login(page, dora); await bar(page, 'Profil').click(); await expect(btn(page, 'Beiträge: 1')).toBeVisible(); await expect(btn(page, 'Gruppen: 1')).toBeVisible(); await expect(btn(page, 'Meine Nachrichten, 2 neu')).toBeVisible(); await shot(page, '6-profil');
  await btn(page, 'Meine Beiträge').click(); await see(page, 'Schreibtisch zu verschenken'); await back(page); await btn(page, 'Meine Nachrichten, 2 neu').click(); await chat(page, 'Emil R.'); await see(page, /noch da/);
  await send('Ja, er ist noch da. Du kannst heute Abend kommen.'); await see(page, /heute Abend/); await withPhoto(page, () => btn(page, 'Foto anhängen').click()); await expect(page.getByLabel('Ausgewähltes Foto').filter({ visible: true })).toBeVisible(); await btn(page, 'Senden').click(); await expect(btn(page, 'Foto vergrößern')).toBeVisible(); await home(page); await logout(page);

  // Emil: gelesen, danach blockieren und wieder freigeben
  await login(page, emil); await bar(page, /^Nachrichten/).click(); await chat(page, 'Dora H.'); await see(page, /heute Abend/); await expect(page.getByLabel(/^\d\d:\d\d, gelesen$/).filter({ visible: true }).first()).toBeVisible(); await expect(btn(page, 'Foto vergrößern')).toBeVisible(); await send('Super, dann bin ich um 18 Uhr da.'); await see(page, 'Super, dann bin ich um 18 Uhr da.'); await shot(page, '5-chat');
  await btn(page, 'Mehr zum Chat mit Dora H.').click(); await tab(page, 'Blockieren').click(); await see(page, 'Dora H. blockieren?'); await tab(page, 'Blockieren').click(); await see(page, /Du hast Dora H\. blockiert/); await expect(field).toHaveCount(0); await home(page);
  await community(page); await tab(page, 'Verschenken').click(); await see(page, 'Gerade verschenkt niemand etwas.'); await home(page); await account(page); await shot(page, 'einstellungen'); await btn(page, 'Blockierte Personen').click(); await btn(page, 'Freigeben').click(); await see(page, 'Du hast niemanden blockiert');
  expect(errors).toEqual([]);
});

test('Ausgeschaltet: kein Einstieg, die Seite sagt „Bald verfügbar“', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bringmove.preview.groups', '0'));
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Cora', last: 'Test', email: email('cora') });
  await see(page, 'Mehr bei BringMove'); await gone(page, 'Gruppen aus deinem Ort'); await expect(page.getByRole('tab', { name: 'Community' })).toHaveCount(0); await expect(bar(page, 'Aufträge')).toBeVisible(); await btn(page, 'Menü öffnen').click(); await see(page, 'Meine Aufträge'); await gone(page, /^Gruppen$/);
});

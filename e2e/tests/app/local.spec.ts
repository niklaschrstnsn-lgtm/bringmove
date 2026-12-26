/* Eigene Webseite für Geschäfte (app/local): Testseite, Editor mit Vorschau, Bilder, Abschnitte, Veröffentlichen nur mit Bestätigung */
import { expect, test, type Page } from '@playwright/test';
import { fill, open, PASSWORD, PHOTO, register, registerForm, watchErrors } from './helpers';

const SHOTS = process.env.LOCAL_SHOTS, shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const frame = (page: Page) => page.frameLocator('iframe[title="Vorschau deiner Webseite"]').last();
if (SHOTS) test.use({ deviceScaleFactor: 2 });
const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
/** team = wie im echten Betrieb prüft das Team, sonst gibt die Demo sofort frei */
async function start(page: Page, email: string, team = false) {
  await open(page, { contact: false, autoBusiness: !team }); await register(page, 'shop', { first: 'Erika', last: 'Muster', email });
  await btn(page, 'Eigene Webseite (freiwillig)').click();
  await expect(page.getByText('Deine eigene Webseite, kostenlos')).toBeVisible();
  if (SHOTS) await btn(page, 'Schließen').click({ timeout: 2000 }).catch(() => {}); // Meldung „Konto erstellt“ verdeckt sonst das Bild
}
const saved = (page: Page) => expect(page.getByText('Entwurf gespeichert').filter({ visible: true }).first()).toBeVisible();

test('Testseite öffnen, ändern und nur mit Bestätigung veröffentlichen', async ({ page }) => {
  const errors = watchErrors(page); await start(page, 'local1@test.de'); await shot(page, 'handy-start');
  await btn(page, 'Testseite öffnen').click();
  await expect(page.getByText('Beispielzahlen der Testseite, letzte 30 Tage')).toBeVisible(); await shot(page, 'handy-uebersicht');
  await btn(page, 'Bearbeiten').click(); await expect(page.getByText('Testseite zum Ausprobieren')).toBeVisible(); await shot(page, 'handy-editor');
  // Name und Farbe
  await btn(page, 'Name, Logo und Titelbild bearbeiten').click(); await fill(page, 'Name deines Geschäfts', 'Blumenhaus Sonnenschein'); await saved(page);
  await btn(page, 'Zurück zur Übersicht').click(); await btn(page, 'Farben und Aufbau bearbeiten').click(); await btn(page, 'Farbe Rosé').click(); await saved(page); await shot(page, 'handy-farben');
  await btn(page, 'Vorschau').click(); await expect(frame(page).locator('.bar .home img')).toHaveAttribute('alt', 'Blumenhaus Sonnenschein'); await expect(frame(page).locator('h1')).toHaveText('Blumen, die Freude machen.'); await expect(frame(page).locator('.flag')).toContainText('frei erfunden');
  expect(await frame(page).locator('.btn.on').evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(184, 56, 106)'); await shot(page, 'handy-vorschau');
  // Abschnitt verschieben und ausblenden
  await btn(page, 'Bearbeiten').click(); await btn(page, 'Zurück zur Übersicht').click();
  await btn(page, 'Reihenfolge ändern bearbeiten').click(); for (let i = 0; i < 4; i++) await btn(page, 'Bildergalerie nach oben').click(); await page.getByRole('switch', { name: 'Produkte anzeigen' }).filter({ visible: true }).last().click(); await saved(page);
  await btn(page, 'Vorschau').click(); await expect(frame(page).locator('#highlights')).toHaveCount(0);
  const ids = await frame(page).locator('section[data-part]').evaluateAll(l => l.map(e => (e as HTMLElement).dataset.part)); expect(ids.indexOf('gallery')).toBeLessThan(ids.indexOf('services'));
  // Veröffentlichen: ohne Haken gesperrt
  await btn(page, 'Veröffentlichen').click(); await expect(btn(page, 'Jetzt veröffentlichen')).toBeDisabled(); await shot(page, 'handy-veroeffentlichen');
  await page.getByText('Meine Angaben stimmen, und ich darf alle Texte und Bilder verwenden.').click(); await btn(page, 'Jetzt veröffentlichen').click();
  await expect(btn(page, 'Alles veröffentlicht')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Eigene Seite von null: Vorlage, Vorschläge, Bild, fehlende Angaben, Prüfung', async ({ page }) => {
  await start(page, 'local2@test.de', true);
  await btn(page, 'Fahrradladen').click(); await shot(page, 'handy-branche'); await fill(page, 'Name deines Geschäfts', 'Radwerk Test'); await fill(page, 'Postleitzahl', '64283'); await btn(page, 'Seite anlegen').click();
  await btn(page, 'Leistungen bearbeiten').click(); await btn(page, 'Fahrradreparatur hinzufügen').click(); await saved(page); await btn(page, 'Zurück zur Übersicht').click();
  await btn(page, 'Bildergalerie bearbeiten').click(); const pick = page.waitForEvent('filechooser'); await btn(page, 'Bilder hinzufügen').click(); await (await pick).setFiles([PHOTO]); await expect(btn(page, 'Bild 1 löschen')).toBeVisible(); await saved(page);
  // Vorteile: Vorschlag antippen, eigenen schreiben, Symbol tauschen
  await btn(page, 'Zurück zur Übersicht').click(); await btn(page, 'Deine Vorteile bearbeiten').click(); await btn(page, 'Eigene Werkstatt hinzufügen').click(); await btn(page, 'Eigenen Vorteil schreiben').click(); await fill(page, 'Vorteil 2', 'Kaffee gratis'); await btn(page, 'Symbol für Vorteil 2 ändern').click(); await btn(page, 'Symbol coffee').click(); await saved(page); await shot(page, 'handy-vorteile');
  await btn(page, 'Vorschau').click(); await expect(frame(page).locator('.perks li')).toHaveText(['Eigene Werkstatt', 'Kaffee gratis']); await btn(page, 'Bearbeiten').click();
  await btn(page, 'Zurück zur Übersicht').click(); await btn(page, 'Knopf und Banner am Ende bearbeiten').click(); await page.getByRole('radio', { name: 'Route planen' }).last().click(); await expect(page.getByText('Dafür fehlt noch deine Adresse')).toBeVisible(); await saved(page);
  await btn(page, 'Zurück zur Übersicht').click(); await btn(page, 'Bildergalerie bearbeiten').click();
  await btn(page, 'Vorschau').click(); await expect(frame(page).locator('h1')).toHaveText('Fahrräder. Service. Leidenschaft.'); await expect(frame(page).locator('#services h3')).toHaveText('Fahrradreparatur');
  // Ohne eigenes Foto: Symbolbild der Branche mit Hinweis
  await expect(frame(page).getByText('Symbolbild, mit KI erstellt')).toBeVisible(); await expect.poll(() => frame(page).locator('img.cover').evaluate(e => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(1000); await shot(page, 'handy-titelbild');
  await expect(frame(page).locator('#gallery img')).toHaveCount(1); await expect(frame(page).locator('#about .hint')).toBeVisible();
  await btn(page, 'Bearbeiten').click(); await btn(page, 'Bild 1 löschen').click(); await saved(page); await expect(frame(page).locator('#gallery img')).toHaveCount(0);
  await btn(page, 'Veröffentlichen').click(); await expect(page.getByText('Das fehlt noch', { exact: true })).toBeVisible(); await shot(page, 'handy-fehlt');
  await btn(page, 'Ein paar Sätze „Über uns“ (mindestens 80 Zeichen) ergänzen').click(); await fill(page, 'Dein Text', 'Wir reparieren Räder aller Marken und beraten dich in Ruhe. Komm einfach mit deinem Rad vorbei, wir schauen es uns an.'); await btn(page, 'Zurück zur Übersicht').click();
  await btn(page, 'Adresse und Kontakt bearbeiten').click(); await fill(page, 'Straße und Hausnummer', 'Musterweg 1'); await fill(page, 'Telefon', '06151 1234567'); await fill(page, 'E-Mail', 'rad@test.de'); await btn(page, 'Zurück zur Übersicht').click();
  await btn(page, 'Impressum bearbeiten').click(); await fill(page, 'Firma oder Inhaber', 'Radwerk Test'); await page.getByRole('button', { name: /^Rechtsform/ }).filter({ visible: true }).last().click(); await page.getByText('Einzelunternehmen', { exact: true }).filter({ visible: true }).last().click(); await fill(page, 'Vertreten durch (Vor- und Nachname)', 'Erika Muster'); await saved(page);
  await btn(page, 'Veröffentlichen').click(); await page.getByText('Meine Angaben stimmen, und ich darf alle Texte und Bilder verwenden.').click(); await btn(page, 'Zur Prüfung senden').click();
  await expect(btn(page, 'Zur Prüfung senden')).toBeHidden(); await btn(page, 'Zurück zur Übersicht').click(); await btn(page, 'Zurück').click(); await expect(page.getByText('Wird geprüft', { exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test('Geschäft kommt von der Website: registrieren im Browser führt direkt zur eigenen Seite, später anmelden auch', async ({ page }) => {
  const errors = watchErrors(page), go = (to: string) => page.evaluate(p => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, to);
  await open(page, { contact: false }); await go('/local'); await btn(page, 'Als Geschäft registrieren').click();
  await registerForm(page, 'shop', { first: 'Erika', last: 'Muster', email: 'browser@test.de' });
  await expect(page.getByText('Was für ein Geschäft hast du?')).toBeVisible();
  // Abmelden, wieder über die Website kommen und anmelden: gleich bei der eigenen Seite
  await go('/shop'); await page.getByText('Mein Laden', { exact: true }).filter({ visible: true }).last().click(); await btn(page, 'Abmelden').click(); await btn(page, 'Abmelden').click(); await expect(page.getByText('Du hast Fragen?').last()).toBeVisible();
  await go('/local'); await btn(page, 'Anmelden').click(); await fill(page, 'E-Mail', 'browser@test.de'); await fill(page, 'Passwort', PASSWORD); await btn(page, 'Anmelden').click();
  await expect(page.getByText('Was für ein Geschäft hast du?')).toBeVisible(); expect(errors).toEqual([]);
});

test('Kunden sehen die Seite in der App, Zahlen kommen in Echtzeit', async ({ page }) => {
  const errors = watchErrors(page); await start(page, 'local4@test.de'); await btn(page, 'Testseite öffnen').click(); await expect(page.getByText('Beispielzahlen der Testseite, letzte 30 Tage')).toBeVisible();
  await expect(page.getByText('Woher sie kommen')).toBeVisible(); await expect(page.getByLabel(/^BringMove-App: \d+$/)).toBeVisible(); await expect(page.getByText('Gerade schaut niemand vorbei')).toBeVisible();
  await page.evaluate(() => { history.pushState({}, '', '/shops'); dispatchEvent(new PopStateEvent('popstate')); });
  await expect(page.getByText('Geschäfte stellen sich vor')).toBeVisible(); await shot(page, 'app-liste'); await btn(page, 'Webseite von Blumenhaus Müller').click();
  const site = page.frameLocator('iframe[title="Webseite von Blumenhaus Müller"]'); await expect(site.locator('h1')).toHaveText('Blumen, die Freude machen.'); await shot(page, 'app-seite');
  await expect(site.locator('.bar .btn')).toHaveAttribute('target', '_top'); await site.locator('.dark a', { hasText: 'Impressum' }).click(); await expect(site.locator('#impressum')).toBeInViewport(); await expect(site.locator('h1')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('Folgen steht direkt am Geschäft: in der Liste, auf der Seite und unter „Ich folge“', async ({ page }) => {
  const errors = watchErrors(page), go = (to: string) => page.evaluate(p => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, to);
  await start(page, 'local5@test.de'); await btn(page, 'Testseite öffnen').click(); await expect(page.getByText('Follower in der App')).toBeVisible();
  await go('/shops'); await expect(btn(page, 'Webseite von Blumenhaus Müller')).toBeVisible(); await expect(page.getByText('Folgen', { exact: true }).filter({ visible: true })).toHaveCount(0); // Geschäfte folgen nicht
  await go('/shop'); await page.getByText('Mein Laden', { exact: true }).filter({ visible: true }).last().click(); await btn(page, 'Abmelden').click(); await btn(page, 'Abmelden').click(); await expect(page.getByText('Du hast Fragen?').last()).toBeVisible();
  // Gast sieht den Knopf auch, er führt zur Anmeldung
  await go('/shops'); await btn(page, 'Blumenhaus Müller folgen').click(); await expect(btn(page, 'Anmelden')).toBeVisible(); await go('/');
  await register(page, 'customer', { first: 'Mia', last: 'Muster', email: 'folgt@test.de' });
  await go('/shops'); await btn(page, 'Blumenhaus Müller folgen').click(); await expect(btn(page, 'Blumenhaus Müller nicht mehr folgen')).toBeVisible(); await shot(page, 'folgen-liste');
  await page.getByText('Ich folge', { exact: true }).filter({ visible: true }).last().click(); await expect(btn(page, 'Webseite von Blumenhaus Müller')).toBeVisible();
  await btn(page, 'Webseite von Blumenhaus Müller').click(); await expect(page.getByText('1 Follower')).toBeVisible(); await shot(page, 'folgen-seite');
  await btn(page, 'Blumenhaus Müller nicht mehr folgen').click(); await expect(page.getByText('0 Follower')).toBeVisible(); await expect(btn(page, 'Blumenhaus Müller folgen')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Eigener Eingang für Geschäfte: Kunden kommen nicht weiter, Geschäfte registrieren sich direkt', async ({ page }) => {
  const errors = watchErrors(page), go = (to: string) => page.evaluate(p => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, to);
  // Kundenkonto aus der Zeit vor der Warteliste
  await open(page, { contact: false }); await register(page, 'customer', { first: 'Mia', last: 'Muster', email: 'kunde@test.de' }); await expect(page.getByText('Was möchtest du transportieren lassen?').or(page.getByText(/^Hallo Mia/)).first()).toBeVisible();
  await page.waitForTimeout(1500); // die Demo schreibt ihre Datenbank verzögert in den Browser
  await page.context().addCookies([{ name: 'bm_laden', value: '1', url: page.url() }]);
  await page.goto('/'); await expect(page.getByText('Für Kunden startet BringMove bald')).toBeVisible(); await shot(page, 'eingang-kunde');
  await btn(page, 'Geschäft registrieren').click(); await expect(page.getByText('Zeig dein Geschäft in deiner Region')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Als Kunde' })).toHaveCount(0); await expect(page.getByText('Du hast einen Einladungscode?')).toHaveCount(0); await shot(page, 'eingang-registrieren');
  await go('/register?role=driver'); await expect(page.getByText('Zeig dein Geschäft in deiner Region')).toBeVisible();
  await registerForm(page, 'shop', { first: 'Erika', last: 'Muster', email: 'eingang@test.de' }); await expect(btn(page, 'Eigene Webseite (freiwillig)')).toBeVisible();
  await expect.poll(async () => (await page.context().cookies()).filter(c => c.name === 'bm_laden').map(c => `${c.value} ${c.path}`)).toContain('2 /');
  await page.getByText('Mein Laden', { exact: true }).filter({ visible: true }).last().click(); await btn(page, 'Abmelden').click(); await btn(page, 'Abmelden').click();
  await expect(page.getByText('Melde dich als Geschäft an.')).toBeVisible(); await shot(page, 'eingang-anmelden');
  await go('/market'); await expect(page.getByText('Melde dich als Geschäft an.')).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe('am Computer', () => {
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });
  test('Geschäfte bleiben am PC auf einer Website: Menü oben, keine App-Leiste, Kunden sehen davon nichts', async ({ page }) => {
    const errors = watchErrors(page), go = (to: string) => page.evaluate(p => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, to);
    const menu = page.getByRole('tablist', { name: 'Menü für Geschäfte' }), low = page.getByRole('tablist', { name: 'Hauptnavigation' }).filter({ visible: true });
    const title = (t: string) => expect(page.getByRole('heading', { name: t }).filter({ visible: true }).last()).toBeVisible();
    await open(page, { contact: false }); await expect(menu).toHaveCount(0);
    await go('/login?ziel=webseite'); await title('Schön, dass du wieder da bist!');
    await btn(page, 'Geschäft registrieren').click(); await title('Dein Geschäft im Netz, kostenlos');
    await btn(page, 'Jetzt registrieren').click(); await expect(page.getByText(/^Es fehlt noch: Vorname, Nachname, E-Mail, Telefonnummer, Passwort, Zustimmung/)).toBeVisible();
    await fill(page, 'Vorname', 'Erika'); await fill(page, 'Nachname', 'Muster'); await fill(page, 'Geschäftliche E-Mail-Adresse', 'pc@test.de'); await fill(page, 'Telefonnummer *', '0151 11113333'); await fill(page, 'Passwort', PASSWORD); await fill(page, 'Passwort bestätigen', PASSWORD);
    await page.getByRole('checkbox').filter({ visible: true }).last().click(); await btn(page, 'Jetzt registrieren').click();
    await expect(page.getByText('Was für ein Geschäft hast du?')).toBeVisible(); await expect(page).toHaveTitle('Meine Webseite | BringMove'); await expect(low).toHaveCount(0);
    await menu.getByRole('tab', { name: /^Nachrichten/ }).click(); await expect(menu.getByRole('tab', { name: /^Nachrichten/ })).toHaveAttribute('aria-selected', 'true');
    await menu.getByRole('tab', { name: 'Konto' }).click(); await expect(page.getByText('pc@test.de').filter({ visible: true }).first()).toBeVisible(); await expect(low).toHaveCount(0);
    await menu.getByRole('tab', { name: 'Meine Webseite' }).click(); await btn(page, 'Testseite öffnen').click(); await expect(page.getByText('Auch unterwegs bearbeiten')).toBeVisible();
    for (const n of [/^Nachrichten/, 'Meine Webseite', 'Konto', 'Meine Webseite']) { await menu.getByRole('tab', { name: n }).click(); await expect(menu.getByRole('tab', { name: n })).toHaveAttribute('aria-selected', 'true'); }
    await expect(page.getByText('Auch unterwegs bearbeiten')).toHaveCount(1); // Seiten stapeln sich nicht
    await page.setViewportSize({ width: 390, height: 844 }); await expect(menu).toHaveCount(0); expect(errors).toEqual([]); // schmales Fenster: wieder die Ansicht fürs Handy
  });
  test('Editor zeigt Bereiche und Seite nebeneinander, ein Klick auf die Seite öffnet den Bereich', async ({ page }) => {
    const errors = watchErrors(page); await start(page, 'local3@test.de'); await btn(page, 'Testseite öffnen').click(); await expect(page.getByText('Beispielzahlen der Testseite, letzte 30 Tage')).toBeVisible(); await shot(page, 'computer-uebersicht');
    await btn(page, 'Bearbeiten').click(); await expect(frame(page).locator('h1')).toHaveText('Blumen, die Freude machen.'); await shot(page, 'computer-editor');
    const box = (await page.getByTestId('vorschau-flaeche').last().boundingBox())!; await page.mouse.click(box.x + 200, box.y + 300);
    await expect(page.getByText('Name, Logo und Titelbild')).toBeVisible(); await expect(page.getByLabel('Kurzer Spruch darunter').last()).toBeVisible(); await shot(page, 'computer-kopf');
    await btn(page, 'Zurück zur Übersicht').click(); await btn(page, 'Produkte bearbeiten').click(); await shot(page, 'computer-highlights');
    await btn(page, 'Produkt 1 löschen').click(); await expect(frame(page).locator('#highlights h3')).toHaveCount(3);
    await btn(page, 'Handy').click(); await shot(page, 'computer-handyansicht'); expect(errors).toEqual([]);
  });
});

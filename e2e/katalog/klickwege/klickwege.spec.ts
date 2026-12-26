/* Klickwege der App (Browser-Demo, leere Datenbank, nur Testdaten und Testzahlung).
 * Jeder Weg ist eine Folge von Bildern; das Element, auf das als Nächstes getippt wird, ist rot umrandet.
 * Ein Weg, der scheitert, wird protokolliert; die übrigen laufen weiter. Kein Test – nur Dokumentation des Ablaufs. */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { Weg, klickbar } from './weg';
import { open, back, confirmEmail, verifyCustomer, onboardDriver, login, logout, email, fill, withPhoto, itemBasics, pickSlot, skipBoost, PASSWORD, marketPreview } from '../../tests/app/helpers';

// Marktplatz ist vorerst aus – für diese Klicktests in der Demo eingeschaltet
test.beforeEach(async ({ page }) => { await marketPreview(page); });

const B = (page: Page, name: string | RegExp, exact = typeof name === 'string') => page.getByRole('button', { name, exact }).filter({ visible: true });
const TAB = (page: Page, name: string | RegExp) => page.getByRole('tab', { name }).filter({ visible: true });
const TXT = (page: Page, t: string | RegExp) => page.getByText(t, { exact: typeof t === 'string' }).filter({ visible: true });
const sieht = (page: Page, t: string | RegExp) => expect(page.getByText(t).filter({ visible: true }).first()).toBeVisible();

async function klick(loc: Locator) { await (await klickbar(loc)).click(); }
async function abschnitt(w: Weg, f: () => Promise<void>) {
  try { await f(); } catch (e) { w.fehler(e); }
}
async function code(page: Page, near: string | RegExp) {
  await sieht(page, near);
  const text = await page.locator('body').innerText();
  const from = typeof near === 'string' ? text.indexOf(near) : text.search(near);
  return text.slice(from).match(/(?:\d\s*){6}/)![0].replace(/\s/g, '');
}
async function zuStart(page: Page, rolle: 'customer' | 'driver') {
  await page.evaluate(x => { history.pushState(null, '', x); dispatchEvent(new PopStateEvent('popstate', { state: null })); }, rolle === 'customer' ? '/customer' : '/driver');
  await page.waitForTimeout(800);
}

test('Klickwege: Kunde, Kurier, Verkäufer und Käufer', async ({ page }) => {
  test.setTimeout(25 * 60_000);
  const kunde = email('kw-kunde'), kurier = email('kw-kurier'), kaeufer = email('kw-kaeufer');
  let abholcode = '', liefercode = '';

  // ── 1 Registrierung Kunde
  await open(page);
  let w = new Weg(page, '01-kunde-registrieren', 'Erster Besuch: als Kunde registrieren und Handynummer bestätigen', 'Gast → Kunde');
  await abschnitt(w, async () => {
    await w.tippe('Startseite für Gäste (ohne Anmeldung, ohne Tab-Leiste)', 'Tippen auf „Konto erstellen“', B(page, 'Konto erstellen'));
    await sieht(page, 'Werde Teil unserer Community');
    await fill(page, 'Vorname', 'Kim'); await fill(page, 'Nachname', 'Kunde'); await fill(page, 'E-Mail-Adresse', kunde); await fill(page, 'Telefonnummer', '0151 23456789');
    await fill(page, 'Passwort', PASSWORD); await fill(page, 'Passwort bestätigen', PASSWORD);
    await page.getByRole('checkbox', { name: /Ich akzeptiere die AGB|Testphase/ }).click();
    await w.tippe('Registrierung ausgefüllt (Auge zeigt das Passwort, Bestätigung, Zustimmung)', 'Tippen auf „Jetzt registrieren“', B(page, 'Jetzt registrieren'));
    await sieht(page, 'Registrierung abschließen');
    await confirmEmail(page);
    await w.tippe('Handynummer bestätigen (Pflicht, vorher kommt niemand in die App)', 'Tippen auf „Code per SMS senden“', B(page, 'Code per SMS senden'));
    const hint = page.getByText(/Entwicklungsmodus: Dein Code ist \d{6}/);
    await expect(hint).toBeVisible();
    await page.getByLabel('6-stelliger Code').fill((await hint.innerText()).match(/\d{6}/)![0]);
    await w.tippe('Code eingegeben (Demo zeigt den SMS-Code an)', 'Tippen auf „Bestätigen“', B(page, 'Bestätigen'));
    await sieht(page, 'Was möchtest du transportieren lassen?');
    await w.bild('Übersicht des Kunden nach der Registrierung (kein Punkt der Leiste aktiv)');
  });

  // ── 2 Navigation Kunde
  w = new Weg(page, '02-kunde-navigation', 'Navigation des Kunden: Leiste, Anfragen-Knopf, Postfach, Profil', 'Kunde');
  await abschnitt(w, async () => {
    await w.tippe('Übersicht', 'Tippen auf „Aufträge“ in der Leiste', TAB(page, 'Aufträge'));
    await w.tippe('Aufträge (Laufend / Vergangen), noch leer', 'Tippen auf „Markt“', TAB(page, 'Marktplatz'));
    await w.tippe('Marktplatz mit Suchkopf, Schnellfiltern und Kategorien', 'Tippen auf den Mittelknopf „Anfragen“', B(page, /^Anfragen:/));
    await w.bild('Auswahl „Was möchtest du machen?“: Transport anfragen (Hauptfunktion), Artikel verkaufen oder Gesuch aufgeben', 'Schließen und „Nachrichten“ antippen');
    await page.keyboard.press('Escape').catch(() => {});
    const abbr = page.getByRole('button', { name: /^(Abbrechen|Schließen)$/ }).filter({ visible: true });
    if (await abbr.count()) await abbr.last().click();
    await klick(TAB(page, /^Nachrichten/));
    await w.tippe('Nachrichten (Support-Chat ist immer da)', 'Tippen auf „Profil“', TAB(page, 'Profil'));
    await w.bild('Profil: Postfach, Verlauf, Marktplatz, Einstellungen, Hilfe & Support, Datenschutz, Abmelden');
    await w.tippe('Profil', 'Tippen auf „Hilfe & Support“', B(page, 'Hilfe & Support'));
    await w.bild('Hilfe & Support');
    await back(page);
    await klick(TAB(page, 'Profil')); // aktiven Punkt erneut antippen → Übersicht
    await page.waitForTimeout(600);
    await w.tippe('Übersicht (aktiven Punkt erneut antippen führt hierher)', 'Tippen auf die Glocke oben rechts', page.getByRole('button', { name: /^(Postfach|Benachrichtigungen öffnen)/ }).filter({ visible: true }).last());
    await w.bild('Postfach: Benachrichtigungen');
    await back(page);
  });

  // ── 3 Transport anfragen
  w = new Weg(page, '03-transport-anfragen', 'Transport anfragen in vier Schritten', 'Kunde');
  await abschnitt(w, async () => {
    await zuStart(page, 'customer');
    await w.tippe('Übersicht', 'Tippen auf den Pfeil im Suchfeld', page.getByRole('button', { name: 'Anfrage starten' }).filter({ visible: true }).last());
    await sieht(page, 'Schritt 1 von 4');
    await w.bild('Schritt 1 Gegenstand: oben „Online gekauft? Link einfügen“, darunter Bezeichnung, Kategorie, Größe, Gewicht, Fotos, Helfer, Montage');
    await fill(page, 'Bezeichnung', 'Kommode');
    await klick(TXT(page, '2 Helfer'));
    await w.tippe('Schritt 1 ausgefüllt', 'Tippen auf „Weiter“', B(page, /Weiter/, false));
    await sieht(page, 'Schritt 2 von 4');
    await fill(page, 'Straße und Hausnummer', 'Heidelberger Straße 12'); await fill(page, 'PLZ', '64285');
    await page.getByRole('checkbox', { name: 'Der Verkäufer möchte keine Handynummer angeben' }).filter({ visible: true }).click();
    await w.tippe('Schritt 2 Abholung: Adresse, PLZ (zeigt Stadtteil und Servicegebiet), Stockwerk, Verkäufer-Handynummer', 'Tippen auf „Weiter“', B(page, /Weiter/, false));
    await sieht(page, 'Schritt 3 von 4');
    await fill(page, 'Straße und Hausnummer', 'Rheinstraße 5'); await fill(page, 'PLZ', '64283');
    await klick(TXT(page, 'Morgen')); await pickSlot(page);
    await w.tippe('Schritt 3 Lieferung und Zeit: Adresse, Tag, Zeitfenster', 'Tippen auf „Weiter“', B(page, /Weiter/, false));
    await sieht(page, 'Schritt 4 von 4');
    await w.tippe('Schritt 4 Übersicht mit Richtwert und „Ändern“-Links', 'Tippen auf „Anfrage veröffentlichen“', B(page, 'Anfrage veröffentlichen'));
    await sieht(page, 'Kommode');
    await w.bild('Nach dem Veröffentlichen: Anfrage wartet auf Angebote');
  });
  await zuStart(page, 'customer'); await logout(page);

  // ── 4 Kurier werden
  w = new Weg(page, '04-kurier-werden', 'Als Kurier registrieren und Prüfung einreichen', 'Gast → Kurier');
  await abschnitt(w, async () => {
    await w.tippe('Startseite für Gäste', 'Tippen auf „Konto erstellen“', B(page, 'Konto erstellen'));
    await w.tippe('Registrierung: Umschalter Kunde/Kurier', 'Tippen auf „Als Kurier“', page.getByRole('radio', { name: /^Als Kurier/ }).filter({ visible: true }));
    await fill(page, 'Vorname', 'Fiona'); await fill(page, 'Nachname', 'Kurier'); await fill(page, 'E-Mail-Adresse', kurier);
    await fill(page, 'Telefonnummer *', '0151 11112222');
    await fill(page, 'Passwort', PASSWORD); await fill(page, 'Passwort bestätigen', PASSWORD);
    await page.getByRole('checkbox', { name: /Ich akzeptiere die AGB|Testphase/ }).click();
    await w.tippe('Registrierung als Kurier (Telefonnummer Pflicht, Schritt 1 von 4)', 'Tippen auf „Weiter“', B(page, 'Weiter'));
    await verifyCustomer(page);
    await sieht(page, /Schritt \d von \d/);
    await w.bild('Anmeldung Schritt 1: Geburtsdatum');
    await onboardSchritte(page, w);
    await page.waitForTimeout(1500);
    await w.bild('Start des Kuriers nach dem Einreichen (Demo gibt die Prüfung automatisch frei)');
  });

  // ── 5 Kurier gibt Angebot ab
  w = new Weg(page, '05-kurier-angebot', 'Kurier geht online und gibt ein Angebot ab', 'Kurier');
  await abschnitt(w, async () => {
    await zuStart(page, 'driver');
    await w.tippe('Start des Kuriers, offline', 'Tippen auf „Online gehen“', B(page, 'Online gehen'));
    await w.tippe('Online: passende Anfragen in der Nähe', 'Tippen auf die Anfrage „Kommode“', TXT(page, 'Kommode'));
    await sieht(page, 'Dein Angebot');
    await w.tippe('Anfrage: nur Stadtteil sichtbar, Preisvorschlag, Helfer, „Womit lieferst du?“', 'Tippen auf „Angebot abgeben“', B(page, 'Angebot abgeben'));
    await w.bild('Angebot abgegeben – wartet auf die Entscheidung des Kunden');
  });
  await zuStart(page, 'driver'); await logout(page);

  // ── 6 Kunde bucht
  w = new Weg(page, '06-kunde-bucht', 'Kunde vergleicht Angebote und bucht', 'Kunde');
  await abschnitt(w, async () => {
    await login(page, kunde);
    await w.tippe('Übersicht: laufende Anfrage mit neuem Angebot', 'Tippen auf „Kommode“ (führt direkt zu den Angeboten)', TXT(page, 'Kommode'));
    await sieht(page, 'Angebot wählen');
    await w.tippe('Angebote: Preis (Endpreis), Bewertung, Fahrzeug bzw. Transportart', 'Tippen auf „Angebot wählen“', B(page, 'Angebot wählen'));
    await sieht(page, 'Buchung abschließen');
    await page.getByRole('checkbox', { name: /vor Ablauf der Widerrufsfrist/ }).filter({ visible: true }).click();
    await w.tippe('Buchung abschließen: Preisbestandteile, Vertragshinweis, Widerrufs-Häkchen (Testzahlung)', 'Tippen auf „Zahlungspflichtig buchen“', B(page, 'Zahlungspflichtig buchen'));
    await sieht(page, 'Bestätigt');
    abholcode = await code(page, 'Abholcode für den Verkäufer');
    await w.bild('Auftrag gebucht: Kurier, Zeitfenster, Abholcode für den Verkäufer, Chat');
  });
  await zuStart(page, 'customer'); await logout(page);

  // ── 7 Kurier holt ab
  w = new Weg(page, '07-kurier-abholung', 'Kurier holt ab (Code des Verkäufers + Fotos) und fährt zum Lieferort', 'Kurier');
  await abschnitt(w, async () => {
    await login(page, kurier);
    await w.tippe('Start des Kuriers mit gebuchter Fahrt', 'Tippen auf „Lieferfahrt“', B(page, 'Lieferfahrt'));
    await w.tippe('Lieferfahrt: Abholort, Navigation, Chat', 'Tippen auf „Ich bin am Abholort“', B(page, 'Ich bin am Abholort'));
    await w.tippe('Rückfrage, weil der Termin erst später ist', 'Tippen auf „Ja, ich bin schon da“', B(page, 'Ja, ich bin schon da'));
    await expect(page.getByLabel('6-stelliger Code').last()).toBeVisible();
    await page.getByLabel('6-stelliger Code').last().fill(abholcode);
    await withPhoto(page, () => page.getByRole('button', { name: /^Foto Gegenstand/ }).last().click());
    await withPhoto(page, () => page.getByRole('button', { name: /^Foto Zustand/ }).last().click());
    await w.tippe('Abholung: Code des Verkäufers und zwei Fotos', 'Tippen auf „Abholung bestätigen“', B(page, 'Abholung bestätigen'));
    await sieht(page, /Abholung bestätigt/);
    await w.tippe('Unterwegs zum Lieferort', 'Tippen auf „Ich bin am Lieferort“', B(page, 'Ich bin am Lieferort'));
    await sieht(page, 'Übergabe-Code des Kunden eingeben');
    await w.bild('Am Lieferort: wartet auf den Übergabe-Code des Kunden');
  });
  await zuStart(page, 'driver'); await logout(page);

  // ── 8 Kunde gibt Übergabe-Code frei
  w = new Weg(page, '08-kunde-uebergabecode', 'Kunde prüft den Gegenstand und gibt den Übergabe-Code frei', 'Kunde');
  await abschnitt(w, async () => {
    await login(page, kunde);
    await w.tippe('Übersicht: Kurier ist da', 'Tippen auf „Kommode“ (führt direkt zur Übergabe)', TXT(page, 'Kommode'));
    await w.bild('Übergabe bestätigen: erst prüfen, dann Code zeigen – Knopf noch gesperrt', 'Beide Häkchen setzen');
    await page.getByRole('checkbox', { name: 'Der Gegenstand ist vollständig.' }).last().click({ timeout: 5000 });
    await page.getByRole('checkbox', { name: 'Ich habe keine Schäden festgestellt.' }).last().click();
    await w.tippe('Vor dem Code: Vollständigkeit und Schäden bestätigen', 'Tippen auf „Code anzeigen“', B(page, 'Code anzeigen'));
    liefercode = await code(page, /diesen Code:/);
    await w.bild('Übergabe-Code für den Kurier (Testdaten)');
  });
  await zuStart(page, 'customer'); await logout(page);

  // ── 9 Kurier schließt ab
  w = new Weg(page, '09-kurier-uebergabe', 'Kurier bestätigt die Übergabe und sieht den Verdienst', 'Kurier');
  await abschnitt(w, async () => {
    await login(page, kurier);
    await klick(B(page, 'Lieferfahrt'));
    await w.tippe('Lieferfahrt am Lieferort', 'Tippen auf „Übergabe bestätigen“', B(page, 'Übergabe bestätigen'));
    await page.getByLabel('6-stelliger Code').last().fill(liefercode);
    await withPhoto(page, () => page.getByRole('button', { name: /^Foto Gegenstand/ }).last().click());
    await withPhoto(page, () => page.getByRole('button', { name: /^Foto Zustand/ }).last().click());
    await w.tippe('Übergabe: Code des Kunden und zwei Fotos', 'Tippen auf „Übergabe bestätigen“', B(page, 'Übergabe bestätigen'));
    await sieht(page, 'Fahrt abgeschlossen!');
    await w.tippe('Fahrt abgeschlossen: vereinbarter Lieferpreis, Kunde bewerten', 'Tippen auf „5 Sterne“', page.getByRole('button', { name: '5 Sterne' }).last());
    await w.tippe('Bewertung gewählt', 'Tippen auf „Nächsten Auftrag finden“', B(page, 'Nächsten Auftrag finden'));
    await klick(TAB(page, 'Profil'));
    await w.tippe('Profil des Kuriers', 'Tippen auf „Meine Einnahmen“', B(page, 'Meine Einnahmen'));
    await w.bild('Meine Einnahmen');
  });
  await zuStart(page, 'driver'); await logout(page);

  // ── 10 Kunde bewertet, Beleg
  w = new Weg(page, '10-kunde-bewerten-beleg', 'Kunde bewertet den Kurier und öffnet den Beleg', 'Kunde');
  await abschnitt(w, async () => {
    await login(page, kunde);
    await w.bild('Übersicht nach der Lieferung (Hinweis zum Bewerten)');
    await klick(TAB(page, 'Aufträge'));
    await klick(TXT(page, 'Vergangen')).catch(() => {});
    await w.tippe('Aufträge → Vergangen', 'Tippen auf „Kommode“', TXT(page, 'Kommode'));
    await w.tippe('Zugestellter Auftrag', 'Tippen auf „Kurier bewerten“', B(page, 'Kurier bewerten'));
    await page.getByRole('button', { name: '5 Sterne' }).last().click();
    await w.tippe('Bewertung', 'Tippen auf „Bewertung abgeben“', B(page, 'Bewertung abgeben'));
    await page.waitForTimeout(800);
    await w.tippe('Nach dem Bewerten zurück auf der Übersicht', 'Tippen auf „Aufträge“', TAB(page, 'Aufträge'));
    await klick(TXT(page, 'Vergangen')).catch(() => {});
    await w.tippe('Aufträge → Vergangen', 'Tippen auf „Kommode“', TXT(page, 'Kommode'));
    await w.tippe('Zugestellter und bewerteter Auftrag', 'Tippen auf „Beleg ansehen“', B(page, 'Beleg ansehen'));
    await w.bild('Beleg für den Kunden (Endpreis, kein Steuerbeleg)');
  });
  await zuStart(page, 'customer');

  // ── 11 Verkaufen mit Entwurf
  w = new Weg(page, '11-verkaufen-entwurf', 'Artikel verkaufen: als Entwurf speichern, später veröffentlichen', 'Kunde als Verkäufer');
  await abschnitt(w, async () => {
    await w.tippe('Übersicht', 'Tippen auf den Mittelknopf „Anfragen“', B(page, /^Anfragen:/));
    await w.tippe('Auswahl', 'Tippen auf „Artikel verkaufen“', B(page, 'Artikel verkaufen'));
    await withPhoto(page, () => klick(B(page, 'Fotos hinzufügen')));
    await fill(page, 'Titel', 'Eichenkommode mit drei Schubladen');
    await w.tippe('Verkaufsformular, erst Foto und Titel', 'Tippen auf „Als Entwurf speichern“', B(page, 'Als Entwurf speichern'));
    await sieht(page, 'Entwurf gespeichert');
    await w.tippe('Nach dem Speichern zurück auf der Übersicht', 'Tippen auf „Markt“', TAB(page, 'Marktplatz'));
    await w.tippe('Marktplatz', 'Tippen auf „Mein Marktplatz“ (Etikett oben rechts)', B(page, 'Mein Marktplatz'));
    await sieht(page, /Entwürfe \(1\)/);
    await w.tippe('Mein Marktplatz → Inserate mit Liste „Entwürfe“', 'Tippen auf den Entwurf', B(page, 'Entwurf Eichenkommode mit drei Schubladen weiter bearbeiten'));
    await page.getByRole('button', { name: /Kategorie/ }).filter({ visible: true }).last().click();
    await klick(TXT(page, 'Möbel & Wohnen'));
    await itemBasics(page);
    await fill(page, 'Preis', '80'); await fill(page, 'PLZ', '64285');
    await w.tippe('Entwurf ergänzt: Kategorie, Zustand, Größe, Preis, PLZ', 'Tippen auf „Veröffentlichen“', B(page, 'Veröffentlichen'));
    await sieht(page, 'Dein Inserat ist online');
    await w.tippe('Direkt nach dem Veröffentlichen: Werbepakete (Top-Anzeige vorausgewählt)', 'Tippen auf „Nein danke“', B(page, 'Nein danke'));
    await w.bild('Eigenes Inserat aus Verkäufersicht');
  });
  await zuStart(page, 'customer'); await logout(page);

  // ── 12 Kaufen
  w = new Weg(page, '12-kaufen', 'Käufer findet den Artikel und sendet eine Kaufanfrage; Verkäufer nimmt an', 'Käufer / Verkäufer');
  await abschnitt(w, async () => {
    await klick(B(page, 'Konto erstellen'));
    await sieht(page, 'Werde Teil unserer Community');
    await fill(page, 'Vorname', 'Kai'); await fill(page, 'Nachname', 'Kauf'); await fill(page, 'E-Mail-Adresse', kaeufer);
    await fill(page, 'Passwort', PASSWORD); await fill(page, 'Passwort bestätigen', PASSWORD);
    await page.getByRole('checkbox', { name: /Ich akzeptiere die AGB|Testphase/ }).click();
    await klick(B(page, 'Jetzt registrieren'));
    await verifyCustomer(page, '0151 55556666');
    await w.tippe('Übersicht des Käufers', 'Tippen auf „Markt“', TAB(page, 'Marktplatz'));
    await w.tippe('Marktplatz mit einem Inserat', 'Tippen auf das Inserat', TXT(page, 'Eichenkommode mit drei Schubladen'));
    await w.tippe('Inserat: Fotos, Preis, Verkäuferprofil, Merken, Preis vorschlagen, Kaufen', 'Tippen auf „Kaufen für 80,00 €“', B(page, 'Kaufen für 80,00 €'));
    await w.bild('Zahlungsweg wählen: über BringMove (Testzahlung) oder privat');
    await page.getByRole('radio', { name: /Privat beim Verkäufer bezahlen/ }).filter({ visible: true }).click();
    await page.getByRole('checkbox', { name: /Ich zahle privat/ }).filter({ visible: true }).click();
    await w.tippe('Private Zahlung gewählt und bestätigt', 'Tippen auf „Kaufanfrage senden“', B(page, 'Kaufanfrage senden · 80,00 €'));
    await sieht(page, 'Privat – nicht über BringMove');
    await w.bild('Kaufanfrage gesendet – wartet auf den Verkäufer');
    await zuStart(page, 'customer'); await logout(page);
    await login(page, kunde);
    await klick(TAB(page, 'Marktplatz'));
    await w.tippe('Verkäuferin im Marktplatz', 'Tippen auf „Mein Marktplatz“', B(page, 'Mein Marktplatz'));
    await w.tippe('Mein Marktplatz', 'Tippen auf „Verkäufe“', B(page, 'Verkäufe'));
    await w.tippe('Verkäufe mit offener Kaufanfrage', 'Tippen auf die Anfrage', page.getByRole('button', { name: /Eichenkommode.*angefragt/i }).filter({ visible: true }).last());
    await w.tippe('Kaufanfrage', 'Tippen auf „Kaufanfrage annehmen“', B(page, 'Kaufanfrage annehmen'));
    await sieht(page, /Reserviert bis/);
    await w.bild('Angenommen: reserviert, nächste Schritte (Übergabe, Abholadresse für einen Transport)');
  });
});

/** Kurier-Anmeldung Schritt für Schritt mit Bild (Auto, Gewerbe „noch nicht“) */
async function onboardSchritte(page: Page, w: Weg) {
  await fill(page, 'Geburtsdatum (TT.MM.JJJJ)', '01.01.1990');
  await w.tippe('Geburtsdatum eingetragen', 'Tippen auf „Weiter“', B(page, /^Weiter/, false));
  await sieht(page, 'Wie bist du unterwegs?');
  await w.tippe('Wie bist du unterwegs? Auto, Lastenrad, Fahrrad, zu Fuß (mehrere möglich)', 'Tippen auf „Weiter“ (Auto gewählt)', B(page, /^Weiter/, false));
  for (const doc of ['Ausweis', 'Führerschein']) {
    await w.bild(`${doc}: Vorder- und Rückseite fotografieren`);
    await withPhoto(page, () => page.getByRole('button', { name: `${doc} Vorderseite fotografieren` }).click());
    await withPhoto(page, () => page.getByRole('button', { name: `${doc} Rückseite fotografieren` }).click());
    await w.tippe(`${doc}: beide Seiten aufgenommen`, 'Tippen auf „Weiter“', B(page, /^Weiter/, false));
  }
  await w.bild('Live-Selfie für den Abgleich mit dem Ausweis');
  await withPhoto(page, () => klick(B(page, 'Selfie aufnehmen')));
  await w.tippe('Selfie aufgenommen', 'Tippen auf „Weiter“', B(page, /^Weiter/, false));
  await page.getByRole('button', { name: /Marke/ }).first().click();
  await klick(TXT(page, 'Anderes Fahrzeug'));
  await fill(page, 'Marke und Modell', 'Testwagen Kombi');
  await fill(page, 'Kennzeichen', 'DA-E 2026');
  await w.tippe('Fahrzeug: Marke/Modell aus dem Katalog oder „Anderes Fahrzeug“, Kennzeichen', 'Tippen auf „Weiter“', B(page, /^Weiter/, false));
  await sieht(page, 'Hast du ein Gewerbe angemeldet?');
  await klick(B(page, 'Reiche ich nach'));
  await page.getByRole('checkbox', { name: /Mein Fahrzeug ist versichert|private Haftpflichtversicherung/ }).filter({ visible: true }).click();
  await page.getByRole('checkbox', { name: /gesetzliche Pflichten/ }).filter({ visible: true }).click();
  await page.getByRole('checkbox', { name: /Ich bin selbstständig tätig/ }).filter({ visible: true }).click();
  await w.tippe('Gewerbe, Versicherung & Eigenverantwortung (Gewerbe ja/nachreichen/ohne, zwei Pflicht-Bestätigungen)', 'Tippen auf „Zur Prüfung einreichen“', B(page, 'Zur Prüfung einreichen'));
}
// onboardDriver bleibt als Rückfall importiert, falls die Schritte sich ändern
void onboardDriver;

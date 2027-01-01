/* Hilfen für die App-Klicktests gegen die Browser-Demo.
 * Die Demo hat ihr Backend im Browser (localStorage) – jeder Test bekommt einen frischen Browser-Kontext und damit eine leere Datenbank.
 * Mehrere Rollen in einem Test: abmelden und mit einem anderen Konto anmelden (gleicher Kontext = gleiche Daten). */
import { expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export const PHOTO = fileURLToPath(new URL('../../fixtures/foto.jpg', import.meta.url));
export const PASSWORD = 'Sicher!Passwort1';
let n = 0;
export const email = (role: string) => `${role}${Date.now()}${n++}@e2e.test`;

/** Sammelt Seitenfehler; am Ende des Tests prüfen */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  return errors;
}

/** contact = false: wie die Demo für Tester (ohne Bestätigung von E-Mail und Handynummer); sonst mit den Regeln des Live-Betriebs */
/** contact: E-Mail/SMS-Prüfung an; autoBusiness: Angaben zum Geschäft sofort frei wie in der echten Demo (sonst wartet es wie im Live-Betrieb auf das Team) */
/** paymode: die meisten Tests prüfen weiter die Zahlung über BringMove (platform); direkt-bezahlen.spec.ts prüft das direkte Bezahlen */
export async function open(page: Page, { contact = true, autoBusiness = false, paymode = 'platform' as 'platform' | 'direct' } = {}) {
  await page.addInitScript(m => localStorage.setItem('bringmove.preview.paymode', m), paymode);
  if (contact) await page.addInitScript(() => localStorage.setItem('bringmove.preview.contact', '1'));
  if (!autoBusiness) await page.addInitScript(() => localStorage.setItem('bringmove.preview.business', 'manual'));
  await page.goto('/');
  await expect(page.getByText('Du hast Fragen?').last()).toBeVisible({ timeout: 30_000 });
}
/** Der Marktplatz ist in der Demo aus, bis der Gerätespeicher bringmove.preview.market = 1 ist – vor open() aufrufen.
 *  Die älteren Tests laufen ohne Community (Leiste mit „Markt“); marktschalter.spec.ts prüft beides zusammen wie live. */
export async function marketPreview(page: Page, { groups = false } = {}) {
  if (!groups) await page.addInitScript(() => localStorage.setItem('bringmove.preview.groups', '0'));
  await page.addInitScript(() => localStorage.setItem('bringmove.preview.market', '1'));
}
/** Leere Anfrage ohne Vorauswahl: Plus in der Leiste → „Transport anfragen“ */
export async function newRequest(page: Page) {
  await page.getByRole('tab', { name: /^Anfragen/ }).filter({ visible: true }).last().click();
  await btn(page, /^Transport anfragen/).click();
}
export const btn = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).filter({ visible: true }).last();
/** Zurück-Pfeil im Kopf (exakt, sonst trifft es z. B. „Buchung zurückziehen“) */
export async function back(page: Page) {
  // Während der Übergangsanimation kann der gefundene Pfeil gerade verschwinden → kurz neu suchen
  for (let i = 0; ; i++) {
    try { await page.getByRole('button', { name: 'Zurück', exact: true }).filter({ visible: true }).last().click({ timeout: 3000 }); return; }
    catch (e) { if (i >= 4) throw e; }
  }
}
/** Klick auf den sichtbaren Text (z. B. Kacheln ohne Button-Rolle) */
export const tap = (page: Page, text: string | RegExp) => page.getByText(text, { exact: typeof text === 'string' }).filter({ visible: true }).last().click();
export const fill = (page: Page, label: string, value: string) => page.getByLabel(label, { exact: true }).filter({ visible: true }).last().fill(value);

/** Wählt bei einem Klick, der den Datei-Dialog öffnet, das Testfoto */
export async function withPhoto(page: Page, click: () => Promise<unknown>) {
  const chooser = page.waitForEvent('filechooser');
  await click();
  await (await chooser).setFiles(PHOTO);
}

export async function register(page: Page, kind: 'customer' | 'driver' | 'company' | 'shop', p: { first: string; last: string; email: string; phone?: string; company?: string }, { easy = false } = {}) {
  // Startseite: „Konto erstellen“, dann im Formular die Kontoart wählen (Umschalter Kunde/Kurier/Geschäft, Transportfirma steht unter „Als Kurier“)
  await page.getByRole('button', { name: 'Konto erstellen', exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByText('Werde Teil unserer Community').filter({ visible: true }).first()).toBeVisible();
  const radio = (name: string) => page.getByRole('radio', { name, exact: true }).filter({ visible: true }).last().click();
  if (kind !== 'customer') await radio(kind === 'shop' ? 'Als Geschäft' : 'Als Kurier');
  if (kind === 'company') await radio('Als Transportfirma');
  if (easy) await page.getByRole('checkbox', { name: /^Große, einfache Ansicht/ }).filter({ visible: true }).click();
  await registerForm(page, kind, p);
}
/** Das Formular selbst, wenn die Kontoart schon gewählt ist (z. B. Link von der Website) */
export async function registerForm(page: Page, kind: 'customer' | 'driver' | 'company' | 'shop', p: { first: string; last: string; email: string; phone?: string; company?: string }) {
  const submit = kind === 'customer' || kind === 'shop' ? 'Jetzt registrieren' : 'Weiter';
  if (kind === 'company') {
    await fill(page, 'Firmenname (wie im Register)', p.company ?? 'E2E Transporte GmbH');
    await page.getByRole('button', { name: /Rechtsform/ }).filter({ visible: true }).last().click();
    await page.getByRole('button', { name: 'GmbH', exact: true }).filter({ visible: true }).last().click();
  }
  await fill(page, 'Vorname', p.first);
  await fill(page, 'Nachname', p.last);
  await fill(page, kind === 'company' || kind === 'shop' ? 'Geschäftliche E-Mail-Adresse' : 'E-Mail-Adresse', p.email);
  // Handynummer ist Pflicht (Eingangssperre); ohne Angabe bekommt jedes Konto eine eigene
  await fill(page, kind === 'customer' ? 'Telefonnummer' : 'Telefonnummer *', p.phone ?? `0152 ${10000000 + n++}`);
  await fill(page, 'Passwort', PASSWORD);
  // Auge zeigt das Passwort an und verbirgt es wieder
  const pw = page.getByLabel('Passwort', { exact: true }).filter({ visible: true }).last();
  await page.getByRole('button', { name: 'Passwort anzeigen' }).filter({ visible: true }).first().click();
  await expect(pw).not.toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Passwort verbergen' }).filter({ visible: true }).first().click();
  await expect(pw).toHaveAttribute('type', 'password');
  // Wiederholung muss passen
  await fill(page, 'Passwort bestätigen', PASSWORD + 'x');
  await page.getByRole('checkbox', { name: /Ich akzeptiere die AGB/ }).click();
  await btn(page, submit).click();
  await expect(page.getByText('Die Passwörter stimmen nicht überein.').filter({ visible: true }).first()).toBeVisible();
  await fill(page, 'Passwort bestätigen', PASSWORD);
  await btn(page, submit).click();
}

/** E-Mail-Adresse bestätigen (Demo zeigt statt der Mail einen Knopf) – in der Eingangssperre „Registrierung abschließen“ */
export async function confirmEmail(page: Page) {
  await btn(page, 'Erneut senden').click();
  await btn(page, 'E-Mail jetzt bestätigen').click();
  await expect(page.getByText('E-Mail-Adresse bestätigt').filter({ visible: true }).last()).toBeVisible();
  await btn(page, /^Weiter/).click();
  await expect(page.getByText('E-Mail noch nicht bestätigt').filter({ visible: true })).toHaveCount(0);
}
/** Eingangssperre: E-Mail und Handynummer bestätigen (Demo zeigt den Code an). phone: andere Nummer als bei der Registrierung */
export async function verifyCustomer(page: Page, phone: string | null = null, { mail = true } = {}) {
  await expect(page.getByText('Registrierung abschließen').filter({ visible: true }).last()).toBeVisible();
  if (mail) await confirmEmail(page);
  if (phone) { // die Nummer aus der Registrierung ist schon eingesetzt, eine andere geht über den Link
    const other = btn(page, 'Andere Nummer verwenden');
    await expect(btn(page, 'Code per SMS senden')).toBeVisible();
    if (await other.count()) await other.click();
    await fill(page, (await btn(page, 'Doch meine Nummer nehmen').count()) ? 'Andere Handynummer' : 'Handynummer', phone);
  }
  await btn(page, 'Code per SMS senden').click();
  const hint = page.getByText(/Entwicklungsmodus: (Dein|Ihr) Code ist \d{6}/);
  await expect(hint).toBeVisible();
  const code = (await hint.innerText()).match(/\d{6}/)![0];
  await page.getByLabel('6-stelliger Code').fill(code);
  await btn(page, 'Bestätigen').click();
  await expect(page.getByText('Registrierung abschließen').filter({ visible: true })).toHaveCount(0);
}

export async function login(page: Page, mail: string) {
  await tap(page, 'Anmelden');
  // Eine Anmeldung für alle: die App erkennt am Konto, ob Kunde oder Kurier
  await fill(page, 'E-Mail', mail);
  await fill(page, 'Passwort', PASSWORD);
  await btn(page, 'Anmelden').click();
}

/** Fahrer-Onboarding (privat): Geburtsdatum, Ausweis, Live-Selfie, Fahrzeug mit Führerschein-Bestätigung → Demo gibt automatisch frei */
/** Fahrer-Anmeldung. `modes`: Transportarten (Standard: nur Auto); ohne Auto entfällt der Schritt Fahrzeug */
export async function onboardDriver(page: Page, trade: 'registered' | 'later' | 'none' = 'later', modes: string[] = ['Auto'], { contact = true } = {}) {
  if (contact) await verifyCustomer(page); // Eingangssperre kommt vor den Unterlagen
  await expect(page.getByText(/Schritt \d von \d/).filter({ visible: true }).first()).toBeVisible();
  // Private Kuriere: zuerst „Wie bist du unterwegs?“ (Auto ist vorausgewählt); Unternehmen haben den Schritt nicht
  if (await page.getByText('Wie bist du unterwegs?').filter({ visible: true }).isVisible()) {
    for (const m of ['Auto', 'Lastenrad', 'Fahrrad', 'Zu Fuß']) if ((m === 'Auto') !== modes.includes(m)) await btn(page, m).click();
    // Die Zahl der Schritte steht ab hier fest: mit Auto 6, ohne 5
    await expect(page.getByText(`Schritt 1 von ${modes.includes('Auto') ? 6 : 5}`).filter({ visible: true }).last()).toBeVisible();
    await btn(page, /^Weiter/).click();
  }
  await fill(page, 'Geburtsdatum (TT.MM.JJJJ)', '01.01.1990');
  await btn(page, /^Weiter/).click();
  await expect(page.getByText('Was mit deinem Foto passiert').filter({ visible: true }).last()).toBeVisible();
  const car = modes.includes('Auto');
  for (const doc of ['Ausweis']) {
    await withPhoto(page, () => page.getByRole('button', { name: `${doc} Vorderseite fotografieren` }).click());
    await withPhoto(page, () => page.getByRole('button', { name: `${doc} Rückseite fotografieren` }).click());
    await btn(page, /^Weiter/).click();
  }
  await withPhoto(page, () => btn(page, 'Selfie aufnehmen').click());
  if (car) {
    await btn(page, /^Weiter/).click();
    await page.getByRole('button', { name: /Marke/ }).first().click();
    await page.getByText('Anderes Fahrzeug', { exact: true }).last().click();
    await fill(page, 'Marke und Modell', 'Testwagen Kombi');
    await fill(page, 'Kennzeichen', 'DA-E 2026');
    await page.getByRole('checkbox', { name: /gültigen Führerschein/ }).filter({ visible: true }).click();
  }
  // Private Kuriere: letzter Schritt „Gewerbe, Versicherung & Eigenverantwortung“ (Unternehmen reichen direkt ein)
  await expect(page.getByRole('button', { name: /^(Weiter|Zur Prüfung einreichen)/ }).filter({ visible: true }).last()).toBeEnabled();
  if (await btn(page, /^Weiter/).isVisible()) {
    await btn(page, /^Weiter/).click();
    // Zwei Status: privat (gelegentlich, bis 250 € im Jahr) oder gewerblich; dazu drei Pflicht-Bestätigungen
    await expect(page.getByText('Wie lieferst du?').filter({ visible: true })).toBeVisible();
    await expect(btn(page, 'Zur Prüfung einreichen')).toBeDisabled();
    await btn(page, trade === 'none' ? 'Privat ohne Gewerbe' : 'Gewerblich / Kleingewerbe').click();
    if (trade === 'registered') {
      await btn(page, 'Ja, angemeldet').click();
      await withPhoto(page, () => btn(page, 'Gewerbeanmeldung hochladen').click());
    } else if (trade === 'later') await expect(page.getByText('So meldest du ein Kleingewerbe an').filter({ visible: true })).toBeVisible();
    await page.getByRole('checkbox', { name: /auf eigene Rechnung handle/ }).filter({ visible: true }).click();
    await expect(btn(page, 'Zur Prüfung einreichen')).toBeDisabled();
    await page.getByRole('checkbox', { name: /Privathaftpflichtversicherungen/ }).filter({ visible: true }).click();
    await expect(btn(page, 'Zur Prüfung einreichen')).toBeDisabled();
    await page.getByRole('checkbox', { name: /nicht bei BringMove angestellt/ }).filter({ visible: true }).click();
  }
  await btn(page, 'Zur Prüfung einreichen').click();
  await expect(page.getByText('Prüfung bestanden').filter({ visible: true }).first()).toBeVisible(); // Demo gibt automatisch frei
}
export const dump = async (page: Page, tag = '') => console.log(`--- ${tag}\n`, (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 900), '\nBUTTONS:', (await page.getByRole('button').allInnerTexts()).join(' | '));

/** Abmelden über die Oberfläche: Tab „Profil“ → „Abmelden“ → bestätigen */
/** Kurier-Startseite: Regler oben von „Offline“ auf „Online“ stellen */
export async function goOnline(page: Page) {
  const sw = page.getByRole('switch', { name: 'Für Aufträge verfügbar' }).filter({ visible: true }).last();
  await sw.click();
  await expect(sw).toBeChecked();
}

/** Kunden: „Meine Aufträge“ über das runde Plus (in der Leiste steht dort „Community“, app/src/components/TabBar.tsx) */
export async function orders(page: Page) {
  await page.getByRole('tab', { name: /^Anfragen:/ }).filter({ visible: true }).last().click();
  await page.getByRole('button', { name: 'Meine Aufträge', exact: true }).filter({ visible: true }).last().click();
}
/** Persönliche Daten, Sicherheit, Konto: bei Kunden hinter dem Zahnrad in „Mein Profil“, sonst direkt im Profil */
export async function account(page: Page) {
  // Mit Community und Marktplatz steht das Profil nicht unten, sondern als Bild oben rechts auf der Startseite
  const start = page.getByRole('tab', { name: 'Start' }).filter({ visible: true });
  await page.getByRole('tab').filter({ visible: true }).first().waitFor(); // Leiste braucht nach „Zurück“ einen Moment
  if (await start.count() && !(await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).count())) {
    const mine = page.getByRole('button', { name: 'Mein Profil' }).filter({ visible: true }).first(); // Start liegt zuerst im Dokument, Community danach
    if (await start.last().getAttribute('aria-selected') !== 'true') await start.last().click();
    await mine.click();
  // Erneutes Tippen auf den aktiven Reiter führt zur Startseite, deshalb nur, wenn er es noch nicht ist
  } else if (!(await page.getByRole('tab', { name: 'Profil', selected: true }).filter({ visible: true }).count())) await tap(page, 'Profil');
  const gear = page.getByRole('button', { name: 'Konto und Einstellungen' }).filter({ visible: true }).last();
  await expect(gear.or(page.getByText('Abmelden', { exact: true }).filter({ visible: true }).last()).first()).toBeVisible();
  if (await gear.count()) await gear.click();
}
export async function logout(page: Page) {
  await account(page);
  await tap(page, 'Abmelden');
  await btn(page, 'Abmelden').click();
  await expect(page.getByText('Du hast Fragen?').last()).toBeVisible();
}

/** Kunde stellt eine Transportanfrage (4 Schritte) – wird auch im Gesamtablauf verwendet */
export async function createRequest(page: Page, title: string, opts: { helpers?: 0 | 1 | 2; value?: string; assembly?: string; size?: string | RegExp; vehicle?: string; express?: boolean; shop?: string; recipient?: { name: string; email: string } } = {}) {
  await newRequest(page);
  await fillRequest(page, title, opts);
  // Preis-Orientierung für Kunden vor dem Veröffentlichen
  await expect(page.getByText(/^Richtwert: ca\. /).filter({ visible: true })).toBeVisible();
}
/** Veröffentlichen, Erfolgsseite prüfen, zurück zur Startseite */
export async function publish(page: Page) {
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText(/^Transportanfrage\s+erfolgreich erstellt!$/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/^BM-\d{4}-[0-9A-Z_-]{8}$/).filter({ visible: true })).toBeVisible();
  await btn(page, 'Zur Übersicht').click();
  await expect(page.getByText(/erfolgreich erstellt!$/).filter({ visible: true })).toHaveCount(0);
}
/** Füllt die 4 Schritte des Buchungsassistenten aus (auch für Festpreis-Buchungen) */
export async function fillRequest(page: Page, title: string, opts: { helpers?: 0 | 1 | 2; value?: string; assembly?: string; size?: string | RegExp; vehicle?: string; express?: boolean; shop?: string; recipient?: { name: string; email: string } } = {}) {
  await expect(page.getByText('Schritt 1 von 4').filter({ visible: true })).toBeVisible();
  await fill(page, 'Bezeichnung', title);
  if (opts.size) { await page.getByRole('button', { name: /Größe \(ca\.\)/ }).filter({ visible: true }).first().click(); await page.getByText(opts.size).last().click(); }
  if (opts.value || opts.vehicle) await btn(page, 'Weitere Angaben').click(); // Fahrzeug, Warenwert, Umgang
  if (opts.value) await fill(page, 'Warenwert (optional)', opts.value);
  if (opts.vehicle) await btn(page, opts.vehicle).click(); // Fahrzeug auswählen (ab Größe Mittel)
  await btn(page, /Weiter/).click();
  await expect(page.getByText('Schritt 2 von 4').filter({ visible: true })).toBeVisible();
  if (opts.shop) await btn(page, `Adresse von ${opts.shop} übernehmen`).click(); // Händler: Geschäftsadresse, ohne Verkäufer-Handynummer
  else {
    await fill(page, 'Straße und Hausnummer', 'Heidelberger Straße 12');
    await fill(page, 'PLZ', '64285');
    await page.getByRole('checkbox', { name: 'Der Verkäufer möchte keine Handynummer angeben' }).filter({ visible: true }).click();
  }
  await btn(page, /Weiter/).click();
  await expect(page.getByText('Schritt 3 von 4').filter({ visible: true })).toBeVisible();
  await fill(page, 'Straße und Hausnummer', 'Rheinstraße 5');
  await fill(page, 'PLZ', '64283');
  if (opts.recipient) { // Geschäfte → Kunden: Empfänger per E-Mail informieren
    await page.getByRole('checkbox', { name: /^An einen Kunden liefern/ }).filter({ visible: true }).click();
    await fill(page, 'Name des Empfängers', opts.recipient.name);
    await fill(page, 'E-Mail des Empfängers', opts.recipient.email);
  }
  if (opts.express) await page.getByRole('radio', { name: 'Soforttransport' }).filter({ visible: true }).click(); // Sofort-Transport statt Zeitfenster
  else { await tap(page, 'Morgen'); await pickSlot(page); }
  // Zusatzleistungen
  if (opts.helpers) await tap(page, `${opts.helpers} Helfer`);
  if (opts.assembly) await btn(page, opts.assembly).click();
  await btn(page, /Weiter/).click();
  await expect(page.getByText('Schritt 4 von 4').filter({ visible: true })).toBeVisible();
}


/** Transportunternehmen: Firmendaten + Nachweis, danach die normale Fahrerprüfung (Demo gibt automatisch frei) */
export async function onboardCompany(page: Page) {
  await verifyCustomer(page);
  await expect(page.getByText(/Schritt 1 von \d/).filter({ visible: true }).first()).toBeVisible();
  await fill(page, 'Straße und Hausnummer', 'Rheinstraße 40');
  await fill(page, 'PLZ', '64283');
  await fill(page, 'Ort', 'Darmstadt');
  await fill(page, 'Steuernummer (falls keine USt-IdNr.)', '007/123/45678');
  await fill(page, 'Handelsregisternummer', 'HRB 12345');
  await fill(page, 'Registergericht', 'Amtsgericht Darmstadt');
  await fill(page, 'Anzahl Fahrzeuge', '2');
  await withPhoto(page, () => tap(page, 'Handelsregisterauszug hochladen'));
  await page.getByRole('checkbox', { name: /Betriebshaftpflicht/ }).filter({ visible: true }).click();
  await btn(page, /^Weiter/).click();
  await onboardDriver(page, 'later', ['Auto'], { contact: false });
}

/** Inserat: Zustand und Größe wählen (nichts ist vorausgewählt) */
export async function itemBasics(page: Page, condition = 'Gut', size = 'Mittel') {
  await page.getByRole('button', { name: condition, exact: true }).filter({ visible: true }).last().click();
  // „Mittel“ gibt es auch beim Gewicht (weiter unten) – die Größe steht davor
  await page.getByRole('button', { name: size, exact: true }).filter({ visible: true }).first().click();
}

/** Buchung: Zeitfenster ist nicht vorausgewählt – erstes freies wählen */
export async function pickSlot(page: Page) {
  await page.getByRole('button', { name: /^\d\d:\d\d–\d\d:\d\d$/, disabled: false }).filter({ visible: true }).first().click();
}

/** Postfach oben rechts öffnen und Bereich wählen (Nachrichten oder Benachrichtigungen) */
export async function inbox(page: Page, part: 'Nachrichten' | 'Benachrichtigungen') {
  await page.getByRole('button', { name: /^(Postfach|Benachrichtigungen öffnen)/ }).filter({ visible: true }).last().click();
  await page.getByRole('button', { name: new RegExp(`^${part}( \\(\\d+\\))?$`) }).filter({ visible: true }).last().click();
}

/** Kunden: zur Übersicht – aktiven Punkt der Leiste erneut antippen (auf der Übersicht ist keiner aktiv) */
export async function home(page: Page) {
  const on = page.getByRole('tab', { selected: true });
  await on.first().waitFor({ timeout: 3000 }).catch(() => {}); // Leiste braucht nach „Zurück“ einen Moment
  if (await on.count()) await on.last().click();
  const title = page.getByText('Wie können wir dir helfen?').filter({ visible: true }).first();
  await title.scrollIntoViewIfNeeded(); // die Seite ist länger als das Handy, sie kann weiter unten stehen
  await expect(title).toBeInViewport();
}

/** Marktplatz: verkaufen / Gesuch aufgeben – Kunden über „Anfragen“ in der Leiste, sonst über den Knopf auf der Seite */
export async function sell(page: Page, label: 'Artikel verkaufen' | 'Gesuch aufgeben' = 'Artikel verkaufen') {
  const direct = page.getByRole('button', { name: label === 'Gesuch aufgeben' ? /Gesuch aufgeben$/ : label, exact: label !== 'Gesuch aufgeben' }).filter({ visible: true });
  if (await direct.count()) { await direct.last().click(); return; }
  await page.getByRole('tab', { name: /^Anfragen:/ }).filter({ visible: true }).last().click();
  await page.getByRole('button', { name: label, exact: true }).filter({ visible: true }).last().click();
}

/** Nach dem Veröffentlichen eines Inserats: Werbe-Angebot ablehnen */
export async function skipBoost(page: Page) {
  await expect(page.getByText('Dein Inserat ist online').filter({ visible: true }).last()).toBeVisible();
  await page.getByRole('button', { name: 'Nein danke', exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByText('Dein Inserat ist online').filter({ visible: true })).toHaveCount(0);
}

/** Buchen: Zustimmung zum Widerrufshinweis (Pflicht-Häkchen, nicht vorausgewählt) */
export async function consentWithdrawal(page: Page) {
  await page.getByRole('checkbox', { name: /vor Ablauf der Widerrufsfrist/ }).filter({ visible: true }).click();
}

/** Wischknopf der Kuriere („Ich bin am Abholort“) ohne Wischen bestätigen: kurz antippen, dann der normale Knopf */
export async function arrive(page: Page, label: 'Ich bin am Abholort' | 'Ich bin am Lieferort' | 'Am Abholort angekommen') { await btn(page, label).click(); await btn(page, 'Ohne Wischen bestätigen').click(); }
/** Wirklich wischen: Griff mit gedrückter Maus nach rechts ziehen. teil = wie weit (1 = ganz) */
export async function swipe(page: Page, teil = 1) {
  const el = page.getByTestId('wischen').filter({ visible: true }).last(); await el.scrollIntoViewIfNeeded(); const b = (await el.boundingBox())!, y = b.y + b.height / 2, x = b.x + 28;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + (b.width - 56) * teil, y, { steps: 12 }); if (process.env.KNOPF_SHOTS && teil < 1) await page.screenshot({ path: `${process.env.KNOPF_SHOTS}/wischen.png` }); await page.mouse.up();
}
/** Inserat zum vollen Preis nehmen: „Angebot abgeben“ → „Für … nehmen“ */
export async function takeFull(page: Page) {
  await btn(page, 'Angebot abgeben').click();
  await btn(page, /^Für .* nehmen$/).click();
}

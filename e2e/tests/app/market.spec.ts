import { test, expect } from '@playwright/test';
import { type Page } from '@playwright/test';
import { open, back, register, verifyCustomer, login, logout, email, watchErrors, btn, fill, tap, withPhoto, itemBasics, pickSlot, sell, skipBoost, PASSWORD, marketPreview, takeFull } from './helpers';

// Marktplatz ist vorerst aus – für diese Klicktests in der Demo eingeschaltet
test.beforeEach(async ({ page }) => { await marketPreview(page); });

/** Klick mit Wiederholung: während des Screen-Wechsels kann noch die Karte des darunterliegenden Screens gefunden werden */
async function press(page: Page, name: string | RegExp) {
  for (let i = 0; ; i++) {
    try { await page.getByRole('button', { name }).filter({ visible: true }).last().click({ timeout: 3000 }); return; }
    catch (e) { if (i >= 5) throw e; }
  }
}

test('Marktplatz: verkaufen, suchen, merken, Preis vorschlagen, kaufen (privat), bewerten', async ({ page }) => {
  const errors = watchErrors(page);
  const verkaeufer = email('verkauf'), kaeufer = email('kauf');
  await open(page);

  // Verkäufer: Konto + Handy bestätigen, Artikel einstellen
  await register(page, 'customer', { first: 'Vera', last: 'Verkauf', email: verkaeufer });
  await verifyCustomer(page, '0151 33334444');
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await expect(page.getByText('Noch keine Inserate').filter({ visible: true })).toBeVisible();
  await sell(page);
  await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click());
  await expect(page.getByText('Titelbild').filter({ visible: true })).toBeVisible();
  await fill(page, 'Titel', 'Eichenkommode mit drei Schubladen');
  await press(page, /Kategorie/);
  await page.getByText('Möbel & Wohnen', { exact: true }).filter({ visible: true }).last().click();
  await itemBasics(page);
  await fill(page, 'Preis', '80');
  await tap(page, 'Verhandelbar (VB)');
  await fill(page, 'PLZ', '64285');
  await expect(page.getByText('Darmstadt-Bessungen – im Servicegebiet').filter({ visible: true }).last()).toBeVisible();
  await btn(page, 'Veröffentlichen').click();
  await skipBoost(page);
  await expect(page.getByText('80,00 € VB').filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await logout(page);

  // Käufer: suchen, merken, Preis vorschlagen
  await register(page, 'customer', { first: 'Kai', last: 'Kauf', email: kaeufer });
  await verifyCustomer(page, '0151 55556666');
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  const box = page.getByLabel('Marktplatz durchsuchen').filter({ visible: true });
  // Live-Suche: Treffer schon beim Tippen
  await box.fill('kommode');
  await expect(page.getByText('1 Inserat').filter({ visible: true })).toBeVisible();
  // Vorschläge aus echten Inseraten: Titel und Kategorie
  await expect(btn(page, '„kommode“ in Möbel & Wohnen')).toBeVisible();
  await btn(page, 'Vorschlag: Eichenkommode mit drei Schubladen').click();
  await expect(page.getByText('1 Inserat').filter({ visible: true })).toBeVisible();
  await box.fill('kommode');
  await btn(page, 'Suchen').click();
  // Zuletzt gesucht erscheint beim nächsten Antippen des leeren Felds
  await btn(page, 'Suche leeren').click();
  await box.click();
  await btn(page, 'Zuletzt gesucht: kommode').click();
  await expect(page.getByText('1 Inserat').filter({ visible: true })).toBeVisible();
  await press(page, /Eichenkommode/);
  await btn(page, 'Merken').click();
  await expect(btn(page, 'Von der Merkliste entfernen')).toBeVisible();
  await btn(page, 'Angebot abgeben').click();
  // Preisregler: beginnt beim Verkäuferpreis, Einschätzung folgt dem Abstand, Ungültiges lässt sich nicht senden
  const regler = page.getByRole('slider', { name: 'Preis einstellen' }).filter({ visible: true });
  await expect(btn(page, /^Für .* nehmen$/)).toBeVisible();
  await expect(page.getByText(/Verkäuferpreis erreicht/).filter({ visible: true })).toBeVisible();
  await regler.press('ArrowLeft');
  await expect(page.getByText(/Gute Ausgangslage/).filter({ visible: true })).toBeVisible();
  await regler.click({ position: { x: 5, y: 22 } });
  await expect(page.getByText(/Eher geringe Chance/).filter({ visible: true })).toBeVisible();
  await fill(page, 'Dein Angebot', '999');
  await expect(btn(page, 'Angebot senden')).toBeDisabled();
  await fill(page, 'Dein Angebot', '70');
  await expect(page.getByText(/%/).filter({ visible: true })).toHaveCount(0);
  await btn(page, /^70,00\s€ anbieten$/).click();
  await expect(page.getByText('Angebot gesendet').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Angebot abgeben').click();
  await expect(page.getByText('Dieses Angebot hast du schon gesendet.').filter({ visible: true })).toBeVisible();
  await expect(btn(page, 'Angebot senden')).toBeDisabled();
  await btn(page, 'Abbrechen').click();
  await back(page);
  await logout(page);

  // Verkäufer nimmt den Vorschlag an
  await login(page, verkaeufer);
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await btn(page, 'Mein Marktplatz').click();
  await press(page, /Eichenkommode/);
  await expect(page.getByText(/bietet 70,00\s€/).filter({ visible: true })).toBeVisible();
  await btn(page, 'Annehmen').click();
  await expect(page.getByText('Angenommen – wartet auf Kaufanfrage').filter({ visible: true })).toBeVisible();
  await back(page);
  await back(page);
  await logout(page);

  // Käufer: über die Merkliste zur Kaufanfrage zum vereinbarten Preis
  await login(page, kaeufer);
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await btn(page, 'Mein Marktplatz').click();
  await btn(page, 'Gemerkt').click();
  await press(page, /Eichenkommode/);
  await btn(page, 'Für 70,00 € nehmen').click();
  await page.getByRole('radio', { name: /Privat beim Verkäufer bezahlen/ }).filter({ visible: true }).click();
  await expect(btn(page, 'Kaufanfrage senden · 70,00 €')).toBeDisabled();
  await page.getByRole('checkbox', { name: /Ich zahle privat/ }).filter({ visible: true }).click();
  await btn(page, 'Kaufanfrage senden · 70,00 €').click();
  await expect(page.getByText('Privat – nicht über BringMove').filter({ visible: true })).toBeVisible();
  await back(page);
  await back(page);
  await back(page);
  await logout(page);

  // Verkäufer: annehmen, Übergabe bestätigen (Käufer muss noch bestätigen → noch keine Bewertung)
  await login(page, verkaeufer);
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await btn(page, 'Mein Marktplatz').click();
  await btn(page, 'Verkäufe').click();
  await press(page, /Eichenkommode.*angefragt/i);
  await btn(page, 'Kaufanfrage annehmen').click();
  await expect(page.getByText(/Reserviert bis/).filter({ visible: true })).toBeVisible();
  await btn(page, 'Übergeben und bezahlt').click();
  await btn(page, 'Ja, bestätigen').click();
  await expect(page.getByText(/Du hast bestätigt\. Wir warten auf den Käufer/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Wie war der Käufer?').filter({ visible: true })).toHaveCount(0);
  await back(page);
  await back(page);
  await logout(page);

  // Käufer bestätigt den Erhalt → verkauft, bewertet
  await login(page, kaeufer);
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await btn(page, 'Mein Marktplatz').click();
  await page.getByRole('button', { name: 'Käufe', exact: true }).filter({ visible: true }).click();
  await press(page, /Eichenkommode/);
  await expect(page.getByText(/Der Verkäufer hat Übergabe und Bezahlung bestätigt/).filter({ visible: true })).toBeVisible();
  await btn(page, 'Artikel erhalten').click();
  await btn(page, 'Ja, erhalten').click();
  await expect(page.getByText('Wie war der Verkäufer?').filter({ visible: true })).toBeVisible();
  await btn(page, '4 Sterne').click();
  await btn(page, 'Bewertung abgeben').click();
  await expect(page.getByText('Du hast bewertet. Danke!').filter({ visible: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Marktplatz: Transport aus dem Kauf – Verkäufer gibt Abholadresse frei, Käufer bucht ohne Abtippen', async ({ page }) => {
  const errors = watchErrors(page);
  const verkaeufer = email('tverkauf'), kaeufer = email('tkauf');
  await open(page);

  await register(page, 'customer', { first: 'Tina', last: 'Teller', email: verkaeufer });
  await verifyCustomer(page, '0151 44445555');
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await sell(page);
  await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click());
  await fill(page, 'Titel', 'Bücherregal aus Kiefer');
  await press(page, /Kategorie/);
  await page.getByText('Möbel & Wohnen', { exact: true }).filter({ visible: true }).last().click();
  await itemBasics(page);
  await fill(page, 'Preis', '40');
  await fill(page, 'PLZ', '64285');
  await expect(page.getByText('Darmstadt-Bessungen – im Servicegebiet').filter({ visible: true }).last()).toBeVisible();
  await btn(page, 'Veröffentlichen').click();
  await skipBoost(page);
  await expect(page.getByText('40,00 €').filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await logout(page);

  // Käufer: Kaufanfrage mit Lieferung durch BringMove
  await register(page, 'customer', { first: 'Ben', last: 'Bote', email: kaeufer });
  await verifyCustomer(page, '0151 66667777');
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await press(page, /Bücherregal/);
  await takeFull(page);
  await page.getByRole('radio', { name: /Lieferung mit BringMove/ }).filter({ visible: true }).click();
  await page.getByRole('radio', { name: /Privat beim Verkäufer bezahlen/ }).filter({ visible: true }).click();
  await page.getByRole('checkbox', { name: /Ich zahle privat/ }).filter({ visible: true }).click();
  await btn(page, /Kaufanfrage senden/).click();
  await expect(page.getByText('Privat – nicht über BringMove').filter({ visible: true })).toBeVisible();
  await back(page);
  await back(page);
  await logout(page);

  // Verkäufer: annehmen und Abholadresse freigeben
  await login(page, verkaeufer);
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await btn(page, 'Mein Marktplatz').click();
  await btn(page, 'Verkäufe').click();
  await press(page, /Bücherregal.*angefragt/i);
  await btn(page, 'Kaufanfrage annehmen').click();
  await btn(page, 'Abholadresse angeben').click();
  await fill(page, 'Straße und Hausnummer', 'Heinrichstraße 5');
  await btn(page, 'Abholadresse freigeben').click();
  await expect(page.getByText('Heinrichstraße 5', { exact: false }).filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await back(page);
  await logout(page);

  // Käufer bucht den Transport: Gegenstand und Abholung stehen schon fest
  await login(page, kaeufer);
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await btn(page, 'Mein Marktplatz').click();
  await page.getByRole('button', { name: 'Käufe', exact: true }).filter({ visible: true }).click();
  await press(page, /Bücherregal/);
  await expect(page.getByText(/Der Verkäufer hat die Abholadresse freigegeben/).filter({ visible: true })).toBeVisible();
  await press(page, 'Transport buchen');
  await expect(page.getByText('Schritt 1 von 4').filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Bücherregal aus Kiefer · Möbel/).filter({ visible: true })).toBeVisible();
  await btn(page, /Weiter/).click();
  await expect(page.getByText(/Heinrichstraße 5, Darmstadt-Bessungen/).filter({ visible: true })).toBeVisible();
  await btn(page, /Weiter/).click();
  await fill(page, 'Straße und Hausnummer', 'Rheinstraße 5');
  await fill(page, 'PLZ', '64283');
  await tap(page, 'Morgen');
  await pickSlot(page);
  await btn(page, /Weiter/).click();
  await expect(page.getByText('Schritt 4 von 4').filter({ visible: true })).toBeVisible();
  await btn(page, 'Anfrage veröffentlichen').click();
  await expect(page.getByText('BringMove-Transport').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Kuriere werden gesucht').filter({ visible: true })).toBeVisible();
  await expect(btn(page, 'Transport buchen')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Marktplatz: Händlerprofil anlegen – Pflichtangaben, Status „In Prüfung“', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Hugo', last: 'Handel', email: email('handel') });
  await verifyCustomer(page, '0151 88889999');
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await btn(page, 'Mein Marktplatz').click();
  await press(page, 'Gewerblich verkaufen? Händlerprofil');
  await fill(page, 'Firma', 'Hugos Trödel');
  await press(page, /Rechtsform/);
  await page.getByText('Einzelunternehmen', { exact: true }).filter({ visible: true }).last().click();
  await fill(page, 'Straße und Hausnummer', 'Marktplatz 1');
  await fill(page, 'PLZ', '64283');
  await fill(page, 'E-Mail für Kundenanfragen', 'troedel@e2e.test');
  await fill(page, 'Telefon', '06151 112233');
  await fill(page, 'Vertretungsberechtigte Person', 'Hugo Handel (Inhaber)');
  await page.getByRole('checkbox', { name: /Kleinunternehmer/ }).filter({ visible: true }).click();
  await fill(page, 'Widerrufsbelehrung', 'Widerrufsrecht: Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.');
  await expect(btn(page, 'Zur Prüfung senden')).toBeDisabled();
  await page.getByRole('checkbox', { name: /Ich verkaufe gewerblich/ }).filter({ visible: true }).click();
  await btn(page, 'Zur Prüfung senden').click();
  await expect(page.getByText('In Prüfung', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Impressum des Händlers').filter({ visible: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Marktplatz: Zahlung über BringMove (Testmodus) – bezahlen, übergeben, Erhalt gibt Auszahlung frei', async ({ page }) => {
  const errors = watchErrors(page);
  const verkaeufer = email('pverkauf'), kaeufer = email('pkauf');
  await open(page);
  await register(page, 'customer', { first: 'Pia', last: 'Platte', email: verkaeufer });
  await verifyCustomer(page, '0151 12121212');
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await sell(page);
  await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click());
  await fill(page, 'Titel', 'Schallplattenregal Nussbaum');
  await press(page, /Kategorie/);
  await page.getByText('Möbel & Wohnen', { exact: true }).filter({ visible: true }).last().click();
  await itemBasics(page);
  await fill(page, 'Preis', '40');
  await fill(page, 'PLZ', '64285');
  await expect(page.getByText('Darmstadt-Bessungen – im Servicegebiet').filter({ visible: true }).last()).toBeVisible();
  await btn(page, 'Veröffentlichen').click();
  await skipBoost(page);
  await expect(page.getByText('40,00 €').filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await logout(page);

  // Käufer: über BringMove bezahlen – 40 € + 2 € Servicegebühr
  await register(page, 'customer', { first: 'Paul', last: 'Preis', email: kaeufer });
  await verifyCustomer(page, '0151 34343434');
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await press(page, /Schallplattenregal/);
  await takeFull(page);
  await expect(page.getByRole('radio', { name: /Über BringMove bezahlen \(\+ 2,00 € Servicegebühr\)/ }).filter({ visible: true })).toBeVisible();
  await btn(page, 'Kaufanfrage senden · 42,00 €').click();
  await expect(page.getByText('Über BringMove · Testzahlung').filter({ visible: true })).toBeVisible();
  await back(page);
  await back(page);
  await logout(page);

  await login(page, verkaeufer);
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await btn(page, 'Mein Marktplatz').click();
  await btn(page, 'Verkäufe').click();
  await press(page, /Schallplattenregal.*angefragt/i);
  await btn(page, 'Kaufanfrage annehmen').click();
  await expect(page.getByText('Wartet auf Zahlung des Käufers').filter({ visible: true })).toBeVisible();
  await back(page);
  await back(page);
  await logout(page);

  await login(page, kaeufer);
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await btn(page, 'Mein Marktplatz').click();
  await page.getByRole('button', { name: 'Käufe', exact: true }).filter({ visible: true }).click();
  await press(page, /Schallplattenregal/);
  await expect(page.getByText(/Bitte bezahle bis .* Uhr\. Danach wird die Reservierung aufgehoben\./).filter({ visible: true })).toBeVisible();
  await btn(page, 'Jetzt bezahlen · 42,00 € (Test)').click();
  await btn(page, 'Bezahlen · 42,00 €').click();
  await expect(page.getByText(/BringMove hält das Geld zurück/).filter({ visible: true })).toBeVisible();
  await back(page);
  await back(page);
  await logout(page);

  await login(page, verkaeufer);
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await btn(page, 'Mein Marktplatz').click();
  await btn(page, 'Verkäufe').click();
  await press(page, /Schallplattenregal/);
  await expect(page.getByText(/Zurückgehalten bis zum Erhalt/).filter({ visible: true })).toBeVisible();
  await btn(page, 'Artikel übergeben').click();
  await btn(page, 'Ja, bestätigen').click();
  await back(page);
  await back(page);
  await logout(page);

  await login(page, kaeufer);
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await btn(page, 'Mein Marktplatz').click();
  await page.getByRole('button', { name: 'Käufe', exact: true }).filter({ visible: true }).click();
  await press(page, /Schallplattenregal/);
  await btn(page, 'Artikel erhalten').click();
  await btn(page, 'Ja, erhalten').click();
  await expect(page.getByText('Wie war der Verkäufer?').filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Auszahlung an den Verkäufer freigegeben/).filter({ visible: true })).toBeVisible();
  // Kaufbeleg für den Käufer: Artikel + Servicegebühr
  await btn(page, 'Kaufbeleg ansehen').click();
  await expect(page.getByText('Servicegebühr BringMove').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Gesamt', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('42,00 €', { exact: true }).filter({ visible: true })).toBeVisible();
  await back(page);
  await back(page);
  await back(page);
  await logout(page);

  // Verkäufer: Geld wartet, Auszahlungskonto einrichten → wird ausgezahlt
  await login(page, verkaeufer);
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
  await btn(page, 'Mein Marktplatz').click();
  await btn(page, 'Verkäufe').click();
  await btn(page, 'Verkaufserlöse & Auszahlungskonto').click();
  await expect(page.getByText('40,00 € warten auf dich.').filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Schallplattenregal Nussbaum, 40,00 €, Wartet auf dein Auszahlungskonto/ }).filter({ visible: true })).toBeVisible();
  await fill(page, 'IBAN', 'DE89370400440532013000');
  await expect(page.getByText('IBAN gültig').filter({ visible: true })).toBeVisible();
  await fill(page, 'Passwort zur Bestätigung', PASSWORD);
  await btn(page, 'Konto speichern').click();
  await expect(page.getByText('DE89 •••• •••• 3000', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Schallplattenregal Nussbaum, 40,00 €, Ausgezahlt/ }).filter({ visible: true })).toBeVisible();
  await press(page, /Schallplattenregal Nussbaum, 40,00 €/);
  await expect(page.getByText(/Überwiesen am .* an DE89 •••• •••• 3000/).filter({ visible: true })).toBeVisible();
  await btn(page, 'Kaufbeleg ansehen').click();
  await expect(page.getByText('Dein Erlös').filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/^Ausgezahlt am /).filter({ visible: true })).toBeVisible();
  expect(errors).toEqual([]);
});

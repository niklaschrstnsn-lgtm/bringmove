import { test, expect } from '@playwright/test';
import { open, back, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, fill, tap, withPhoto, fillRequest, consentWithdrawal } from './helpers';

// Festpreis je Transportart (backend/src/listings.ts, app/src/app/driver/listing.tsx)
test('Festpreis zu Fuß: kein Fahrzeugfoto, Grenzen vor dem Buchen sichtbar', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'driver', { first: 'Willi', last: 'Weg', email: email('fuss'), phone: '0151 44445555' });
  await onboardDriver(page, 'later', ['Zu Fuß']);
  await btn(page, 'Angebot erstellen').click();
  await expect(page.getByText(/^Zu Fuß: sehr Kleines bis/).filter({ visible: true })).toBeVisible();
  await expect(btn(page, 'Dein Fahrzeug')).toHaveCount(0);
  await expect(btn(page, 'Mittel (M)')).toHaveCount(0);
  await withPhoto(page, () => btn(page, 'Foto von dir').click());
  await fill(page, 'Titel', 'Botengang Innenstadt');
  await fill(page, 'Festpreis', '8');
  await page.screenshot({ path: test.info().outputPath('formular-fuss.png') });
  await btn(page, 'Veröffentlichen').click();
  await expect(page.getByText('Meine Festpreis-Angebote').filter({ visible: true }).first()).toBeVisible();
  await logout(page);

  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: email('kunde') });
  await verifyCustomer(page);
  await tap(page, 'Kurier-Angebote durchstöbern');
  await expect(page.getByText(/^Kommt zu Fuß · bis 5/).filter({ visible: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('karte-fuss.png') });
  await tap(page, 'Botengang Innenstadt');
  await btn(page, 'Für 10,99 € buchen').click();
  await expect(page.getByRole('radio', { name: /^Schwer/ }).filter({ visible: true })).toHaveCount(0);
  await fillRequest(page, 'Umschlag', { size: /^Sehr klein/ });
  await consentWithdrawal(page);
  const pay = btn(page, 'Zahlungspflichtig buchen');
  await expect(pay).toBeEnabled();
  // Zu weit für zu Fuß: Hinweis und kein Buchen
  await back(page);
  await fill(page, 'PLZ', '64297');
  await btn(page, /Weiter/).click();
  await expect(page.getByText(/^Das passt nicht zu diesem Angebot\. Kommt zu Fuß: höchstens 2 Teile/).filter({ visible: true })).toBeInViewport();
  await expect(pay).toBeDisabled();
  await page.screenshot({ path: test.info().outputPath('zu-weit.png') });
  expect(errors).toEqual([]);
});

test('Auto gewechselt: Festpreis pausiert bis zum neuen Foto, Fahrrad-Angebot ohne Fahrzeugfoto', async ({ page }) => {
  const errors = watchErrors(page), fahrer = email('beides');
  await open(page);
  await register(page, 'driver', { first: 'Bea', last: 'Beides', email: fahrer, phone: '0151 55556666' });
  await onboardDriver(page, 'later', ['Auto', 'Fahrrad']);
  await btn(page, 'Angebot erstellen').click();
  await withPhoto(page, () => btn(page, 'Foto von dir').click());
  await fill(page, 'Titel', 'Kleintransport Darmstadt');
  await fill(page, 'Festpreis', '30');
  await expect(page.getByText(/Es fehlt noch: Foto von deinem Fahrzeug/).filter({ visible: true })).toBeVisible();
  // Fahrrad: Foto freiwillig, kleinere Größen
  await tap(page, 'Fahrrad');
  await expect(btn(page, 'Veröffentlichen')).toBeEnabled();
  await expect(page.getByText('Mittel (M)', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await tap(page, 'Auto');
  await withPhoto(page, () => btn(page, 'Dein Fahrzeug').click());
  await page.screenshot({ path: test.info().outputPath('formular-auto.png') });
  await btn(page, 'Veröffentlichen').click();
  await tap(page, 'Profil');
  await page.getByRole('button', { name: /Bearbeiten/ }).filter({ visible: true }).last().click();
  await fill(page, 'Marke und Modell', 'Neuer Testwagen');
  await btn(page, 'Speichern').click();
  await expect(page.getByText('Festpreis-Angebot pausiert').filter({ visible: true }).first()).toBeVisible();
  await tap(page, 'Meine Festpreis-Angebote');
  await expect(page.getByText('Anderes Fahrzeug: bitte neues Foto aufnehmen').filter({ visible: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('pausiert.png') });
  await tap(page, 'Kleintransport Darmstadt');
  await expect(page.getByText(/^Du hast ein anderes Fahrzeug eingetragen/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Es fehlt noch: Foto von deinem Fahrzeug/).filter({ visible: true })).toBeVisible();
  // Bearbeitet wird der eigene Preis, nicht der Kundenpreis inkl. Servicegebühr
  await expect(page.getByLabel('Festpreis', { exact: true }).filter({ visible: true }).last()).toHaveValue('30');
  await withPhoto(page, () => btn(page, 'Dein Fahrzeug').click());
  await expect(btn(page, 'Speichern')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('Festpreis: Profilbild ist als Foto schon eingesetzt; Nachrichten zeigen den Gesprächspartner', async ({ page }) => {
  const errors = watchErrors(page);
  const kurier = email('bild-f');
  await open(page);
  await register(page, 'driver', { first: 'Paula', last: 'Porträt', email: kurier, phone: '0151 44447777' });
  await onboardDriver(page, 'later', ['Zu Fuß']);
  await tap(page, 'Profil');
  await btn(page, 'Profilbild hinzufügen').click();
  await withPhoto(page, () => btn(page, 'Aus Mediathek wählen').click());
  await expect(btn(page, 'Profilbild ändern')).toBeVisible();
  await tap(page, 'Start');
  await btn(page, 'Angebot erstellen').click();
  const photo = btn(page, 'Foto von dir');
  await expect(photo.getByText('Tippen zum Ersetzen')).toBeVisible();
  // Das eingesetzte Profilbild allein ist keine Eingabe → Zurück fragt nicht nach
  await back(page);
  await expect(page.getByText('Änderungen verwerfen?').filter({ visible: true })).toHaveCount(0);
  await btn(page, 'Angebot erstellen').click();
  const src = () => photo.locator('img').first().getAttribute('src');
  const profile = await src();
  await photo.click();
  await withPhoto(page, () => btn(page, 'Neues Foto aufnehmen').click());
  await expect.poll(src).not.toBe(profile);
  await photo.click();
  await btn(page, 'Profilbild verwenden').click();
  await expect.poll(src).toBe(profile);
  await fill(page, 'Titel', 'Botengang mit Bild');
  await fill(page, 'Festpreis', '8');
  await btn(page, 'Veröffentlichen').click();
  await expect(page.getByText('Meine Festpreis-Angebote').filter({ visible: true }).first()).toBeVisible();
  await logout(page);

  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: email('bild-k') });
  await verifyCustomer(page);
  await tap(page, 'Kurier-Angebote durchstöbern');
  await tap(page, 'Botengang mit Bild');
  await btn(page, 'Kurier anschreiben').click();
  await btn(page, 'Ist morgen noch frei?').click();
  await expect(page.getByText('Ist morgen noch frei?').filter({ visible: true }).first()).toBeVisible();
  await back(page); await back(page);
  await tap(page, 'Nachrichten');
  await expect(btn(page, /Paula P\./).getByLabel('Profilbild')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('nachrichten-kunde.png') });
  await logout(page);

  // Kurier: Kunde ohne Profilbild → Anfangsbuchstaben
  await login(page, kurier);
  await tap(page, 'Nachrichten');
  await expect(btn(page, /Kim K\. \(Kunde\)/).getByText('KK', { exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('nachrichten-kurier.png') });
  expect(errors).toEqual([]);
});

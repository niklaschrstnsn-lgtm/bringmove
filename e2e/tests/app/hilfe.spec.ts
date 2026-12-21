import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, email, watchErrors, btn, fill, tap, back, withPhoto } from './helpers';

// Hilfe & Support im neuen Design: Gast sieht den Hub, Kunde schreibt über „Kontakt aufnehmen“ → Support-Fall
test('Hilfe: Hub für Gäste, Kurier-Themen, Kontaktformular legt einen Fall an', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  // Gast: „Du hast Fragen? Hilfe“ → Hub mit Suche und Karten
  await tap(page, 'Hilfe');
  await expect(page.getByText('Wir sind für dich da!').filter({ visible: true }).first()).toBeVisible();
  await fill(page, 'Deine Frage suchen …', 'Abholcode');
  await expect(page.getByRole('button', { name: /Abhol- und Übergabe-Code/ }).filter({ visible: true }).first()).toBeVisible();
  await fill(page, 'Deine Frage suchen …', '');
  await btn(page, 'Ich bin Kurier').click();
  await btn(page, 'Preise & Bezahlung').click();
  await expect(page.getByText(/BringMove nimmt keine Provision/).filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await back(page);
  // Kontakt als Gast: Hinweis zum Anmelden
  await btn(page, 'Kontakt aufnehmen').click();
  await expect(page.getByText('Bitte melde dich an').filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await back(page);

  // Kunde schreibt dem Support
  await register(page, 'customer', { first: 'Hanna', last: 'Hilfe', email: email('hilfe') });
  await verifyCustomer(page);
  await page.getByRole('button', { name: /^Profil/ }).filter({ visible: true }).last().click();
  await tap(page, 'Hilfe & Support');
  await btn(page, 'Kontakt aufnehmen').click();
  await expect(page.getByText('Anliegen auswählen *').filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Nachricht senden').click();
  await expect(page.getByText('Bitte wähle dein Anliegen aus.').filter({ visible: true })).toBeVisible();
  await btn(page, /^Anliegen/).click();
  await btn(page, 'Zahlung & Gebühren').click();
  await fill(page, 'Deine Nachricht', 'Wann wird meine Vormerkung wieder freigegeben?');
  await expect(page.getByText('46/1000').filter({ visible: true })).toBeVisible();
  await withPhoto(page, () => btn(page, 'Datei auswählen').click());
  await expect(page.getByText('Datei angehängt').filter({ visible: true })).toBeVisible();
  await btn(page, 'Nachricht senden').click();
  await expect(page.getByText(/^Fall-Nr\./).filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

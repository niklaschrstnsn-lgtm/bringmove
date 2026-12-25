import { test, expect } from '@playwright/test';
import { open, verifyCustomer, register, onboardDriver, onboardCompany, email, watchErrors, btn, back, goOnline } from './helpers';

test('Fahrer: registrieren, Unterlagen einreichen, online gehen', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: email('fahrer'), phone: '0151 11112222' });
  await verifyCustomer(page);
  // Vor dem Einreichen gilt nichts als geprüft (Fehler vom 21.12.2026: Selfie stand grün auf „Geprüft“)
  await expect(page.getByText('Schritt 1 von 6').filter({ visible: true })).toBeVisible();
  await back(page);
  await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click();
  await btn(page, /^Meine Angaben & Prüfung/).click();
  for (const doc of ['Ausweis', 'Live-Selfie', 'Fahrzeug']) await expect(page.getByLabel(`${doc}: Fehlt`).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Geprüft', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await btn(page, 'Unterlagen einreichen').click();
  await onboardDriver(page, 'registered', ['Auto'], { contact: false });
  await goOnline(page);
  await expect(page.getByText('Du bist online').filter({ visible: true }).first()).toBeVisible();
  // Verfügbarkeit: über das Profil feste Zeiten wählen und eine Abwesenheit eintragen
  await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click();
  await btn(page, /^Verfügbarkeit/).click();
  await page.getByRole('radio', { name: 'Nur zu festen Zeiten' }).filter({ visible: true }).click();
  await btn(page, '+ Wochenende').click();
  await btn(page, 'Montag 08:00–10:00').click();
  await page.getByRole('checkbox', { name: /eine Zeit lang nicht da/ }).filter({ visible: true }).click();
  await btn(page, 'Speichern').click();
  await expect(page.getByText(/Mo, Sa, So · abwesend/).filter({ visible: true }).first()).toBeVisible();
  await btn(page, /^Meine Angaben & Prüfung/).click();
  await expect(page.getByLabel('Ausweis: Geprüft').filter({ visible: true })).toBeVisible();
  await back(page);
  // Neutraler Hinweis zu Gewerbe und Steuern: 10 Aufträge in diesem Jahr nachstellen (nur Demo-Datenbank im Browser)
  await page.evaluate(async () => {
    const db = (globalThis as any).__BM_DB;
    db.run(`INSERT INTO courier_hints (id, user_id, year, stage, text_version, title, text, created_at) SELECT 'ch_test', user_id, 2026, 1, 'test', 'Gut zu wissen: Gewerbe und Steuern', 'Kurzer Text zum Test.', ? FROM drivers`, [Date.now()]);
  });
  await btn(page, /^Hinweis ansehen: Gut zu wissen/).click();
  await expect(page.getByText('Kurzer Text zum Test.').filter({ visible: true })).toBeVisible();
  await btn(page, 'Gelesen').click();
  await expect(btn(page, /^Hinweis ansehen/)).toHaveCount(0);
  // Kurier-Abo: nur Vorschau, kein Abschluss möglich
  await btn(page, /^Kurier-Abo/).click();
  await expect(page.getByText('Preis noch offen').filter({ visible: true })).toHaveCount(3);
  await expect(page.getByText(/Platzhalter für den Anwalt/).filter({ visible: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Transportunternehmen: Firmendaten, Nachweise, Freigabe', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'company', { first: 'Uwe', last: 'Unternehmer', email: email('firma'), phone: '0151 33334444', company: 'E2E Transporte GmbH' });
  await onboardCompany(page);
  expect(errors).toEqual([]);
});

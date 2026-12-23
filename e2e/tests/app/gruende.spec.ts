/* Gründe beim Stornieren: Kurier muss wählen (nichts vorausgewählt), Kunde darf wählen; Kunde sieht den Grund des Kuriers im Verlauf */
import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, back, createRequest, consentWithdrawal, publish } from './helpers';

test('Kurier storniert mit Grund, Kunde sieht ihn und zieht die Anfrage danach mit freiwilligem Grund zurück', async ({ page }) => {
  const errors = watchErrors(page);
  const kunde = email('kunde'), fahrer = email('fahrer');
  const radio = (name: string) => page.getByRole('radio', { name, exact: true }).filter({ visible: true });
  await open(page);
  await register(page, 'customer', { first: 'Kira', last: 'Kunde', email: kunde });
  await verifyCustomer(page);
  await createRequest(page, 'Regal'); await publish(page);
  await logout(page);
  await register(page, 'driver', { first: 'Fred', last: 'Fahrer', email: fahrer, phone: '0151 11113333' });
  await onboardDriver(page);
  await btn(page, 'Online gehen').click();
  await page.getByText('Regal', { exact: true }).last().click();
  await btn(page, 'Angebot abgeben').click();
  await expect(page.getByText('Angebot abgegeben').filter({ visible: true }).first()).toBeVisible();
  await back(page);
  await logout(page);
  await login(page, kunde);
  await page.getByText('Angebote vergleichen', { exact: true }).first().click();
  await btn(page, 'Angebot wählen').click();
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen').click();
  await expect(page.getByText('Bestätigt').first()).toBeVisible();
  // Gebuchter Auftrag: eigene Gründe; Abbrechen ändert nichts
  await page.getByText('Regal', { exact: true }).last().click();
  await btn(page, 'Auftrag stornieren').click();
  await expect(page.getByText('Den Grund sieht nur unser Team.').filter({ visible: true })).toBeVisible();
  await expect(radio('Verkäufer hat abgesagt')).toBeVisible();
  await expect(radio('Preise zu hoch')).toHaveCount(0);
  await btn(page, 'Abbrechen').click();
  await expect(page.getByTestId('sheet-overlay')).toHaveCount(0);
  await back(page);
  await logout(page);

  await login(page, fahrer);
  await page.getByText('Lieferfahrt', { exact: true }).last().click();
  await btn(page, /Lieferfahrt\s+stornieren/).click();
  await expect(page.getByText('Bitte wähle einen Grund').filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Krankheit/)).toHaveCount(0);
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(btn(page, 'Lieferfahrt stornieren')).toBeDisabled();
  await radio('Persönlicher Grund').click();
  await btn(page, 'Lieferfahrt stornieren').click();
  await expect(page.getByText('Lieferfahrt storniert').filter({ visible: true }).first()).toBeVisible();
  await logout(page);

  await login(page, kunde);
  await page.getByText('Regal', { exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByText(/hat storniert \(Persönlicher Grund\)/).filter({ visible: true }).first()).toBeVisible();
  await btn(page, 'Anfrage zurückziehen').click();
  await radio('Anders gelöst').click();
  await expect(radio('Anders gelöst')).toBeChecked();
  await radio('Anders gelöst').click(); // freiwillig: noch einmal tippen nimmt die Auswahl zurück
  await expect(radio('Anders gelöst')).not.toBeChecked();
  await radio('Anders gelöst').click();
  await btn(page, /^Zurückziehen$/).click();
  await expect(page.getByText('Anfrage zurückgezogen').filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

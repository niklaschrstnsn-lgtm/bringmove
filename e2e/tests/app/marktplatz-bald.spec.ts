import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, email, btn, watchErrors } from './helpers';

// Marktplatz vorerst aus (Wunsch Eigentümer 21.12.2026): Leiste mit „Start“ statt „Markt“; seit dem App-Test
// vom 25.12.2026 ganz ausgeblendet statt „Bald verfügbar“
test('Marktplatz aus: nirgends ein Eintrag, der nichts tut', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Bea', last: 'Bald', email: email('markt-bald') });
  await verifyCustomer(page, '0151 44443333');
  const tabs = page.getByRole('tab').filter({ visible: true });
  await expect(tabs.filter({ hasText: 'Start' })).toHaveCount(1);
  await expect(tabs.filter({ hasText: 'Markt' })).toHaveCount(0);
  await expect(page.getByText(/^Marktplatz|bald verfügbar/i).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByLabel('Im Marktplatz suchen')).toHaveCount(0);
  // Anfragen: Transport bleibt, Verkaufen/Gesuch sind weg, Marktplatz „bald“
  await page.getByRole('tab', { name: /^Anfragen:/ }).filter({ visible: true }).last().click();
  await expect(page.getByText('Was möchtest du machen?').filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Transport anfragen', exact: true }).filter({ visible: true }).last()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Artikel verkaufen' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Gesuch aufgeben' })).toHaveCount(0);
  await expect(page.getByText(/^Marktplatz|bald verfügbar|Dienstleistung buchen/i).filter({ visible: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

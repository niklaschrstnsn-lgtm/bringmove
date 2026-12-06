import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, email, watchErrors, createRequest } from './helpers';

test('Kunde: registrieren, Identität bestätigen, Transport anfragen (ohne Warenwert-Grenze)', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: email('kunde') });
  await verifyCustomer(page);
  await expect(page.getByText(/Identität bestätigt/).first()).toBeVisible();
  await createRequest(page, 'Sessel', { helpers: 2, value: '250' });
  await expect(page.getByText(/Warenwert 250,00/)).toBeVisible();
  await expect(page.getByText(/2 Helfer zum Tragen/)).toBeVisible();
  expect(errors).toEqual([]);
});

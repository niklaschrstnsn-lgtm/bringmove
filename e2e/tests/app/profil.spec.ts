/* Profil: Profilbild (wird vor dem Hochladen verkleinert) und „Über mich“ – für Kunden; Verkäuferprofil zeigt beides */
import { test, expect } from '@playwright/test';
import { open, register, withPhoto, btn, verifyCustomer, fill } from './helpers';

test('Kunde: Profilbild und Über mich speichern', async ({ page }) => {
  await open(page);
  await register(page, 'customer', { first: 'Pia', last: 'Profil', email: `pia${Date.now()}@e2e.test`, phone: '0151 23456789' });
  await verifyCustomer(page);
  await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click();
  await btn(page, 'Profilbild hinzufügen').click();
  await withPhoto(page, () => btn(page, 'Aus Mediathek wählen').click());
  await expect(btn(page, 'Profilbild ändern')).toBeVisible();

  await btn(page, 'Konto und Einstellungen').click(); // „Über mich“ steht hinter dem Zahnrad
  await btn(page, 'Über mich hinzufügen').click();
  await fill(page, 'Über mich', 'Meine Nummer ist 0151 12345678');
  await btn(page, 'Speichern').click();
  await expect(page.getByText(/keine Kontaktdaten/).filter({ visible: true }).first()).toBeVisible();
  await fill(page, 'Über mich', 'Ich verkaufe gut erhaltene Sachen aus unserem Haushalt.');
  await btn(page, 'Speichern').click();
  await expect(page.getByText('Ich verkaufe gut erhaltene Sachen aus unserem Haushalt.').filter({ visible: true }).first()).toBeVisible();
});

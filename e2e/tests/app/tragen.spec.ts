/* Tragen im Angebot: Kurier muss wählen, Kunde sieht es vor der Buchung, danach steht es als vereinbart da. Dazu das kleine Kundenprofil. */
import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, login, logout, email, watchErrors, btn, back, createRequest, consentWithdrawal, publish } from './helpers';

test('Kurier sagt, ob er trägt, Kunde sieht es vor und nach der Buchung; Kurier sieht das Kundenprofil', async ({ page }) => {
  const errors = watchErrors(page);
  const kunde = email('kunde'), fahrer = email('fahrer');
  const radio = (name: string) => page.getByRole('radio', { name, exact: true }).filter({ visible: true });
  const seen = (text: string | RegExp) => page.getByText(text).filter({ visible: true });
  await open(page);
  await register(page, 'customer', { first: 'Kira', last: 'Geheimname', email: kunde });
  await verifyCustomer(page);
  await createRequest(page, 'Waschmaschine', { helpers: 1 });
  await expect(seen('Tragehilfe gewünscht')).toBeVisible();
  await publish(page);
  await logout(page);

  await register(page, 'driver', { first: 'Fred', last: 'Fahrer', email: fahrer, phone: '0151 11114444' });
  await onboardDriver(page);
  await btn(page, 'Online gehen').click();
  await page.getByText('Waschmaschine', { exact: true }).last().click();
  // Kleines Kundenprofil: Vorname ja, Nachname nie
  await expect(seen('Noch keine Bewertungen')).toBeVisible();
  await expect(seen(/^0 Transporte · Aktiv seit /)).toBeVisible();
  await expect(page.getByText(/Geheimname/)).toHaveCount(0);
  await seen('Noch keine Bewertungen').scrollIntoViewIfNeeded();
  // BILD kurier-kundenprofil
  // Ohne Auswahl geht kein Angebot raus
  await btn(page, 'Angebot abgeben').click();
  await expect(seen('Bitte wähle noch aus, ob und wie weit du trägst.')).toBeVisible();
  // „Trage nicht“ und Helfer schließen sich aus
  await radio('Nein, ich trage nicht').click();
  await expect(seen('Der Kunde wünscht 1 Helfer. Er sieht, dass du weniger mitbringst.')).toBeVisible();
  await btn(page, '1 Helfer').click();
  await expect(radio('Nein, ich trage nicht')).not.toBeChecked();
  await radio('Ja, bis in die Wohnung').click();
  await expect(radio('Ja, bis in die Wohnung')).toBeChecked();
  // BILD kurier-auswahl
  await btn(page, 'Angebot abgeben').click();
  await expect(seen('Angebot abgegeben').first()).toBeVisible();
  await back(page);
  await logout(page);

  await login(page, kunde);
  await page.getByText('Angebote vergleichen', { exact: true }).first().click();
  await expect(seen('Trägt bis in die Wohnung').first()).toBeVisible();
  // BILD kunde-angebot
  await btn(page, 'Angebot wählen').click();
  await expect(seen('Buchung abschließen')).toBeVisible();
  await expect(seen('Trägt bis in die Wohnung').last()).toBeVisible();
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen').click();
  await expect(page.getByText('Bestätigt').first()).toBeVisible();
  await page.getByText('Waschmaschine', { exact: true }).last().click();
  await expect(seen(/Vereinbart: Trägt bis in die Wohnung/).last()).toBeVisible();
  await seen(/Vereinbart: Trägt bis in die Wohnung/).last().scrollIntoViewIfNeeded();
  // BILD kunde-auftrag
  await back(page);
  await logout(page);

  await login(page, fahrer);
  await page.getByText('Lieferfahrt', { exact: true }).last().click();
  await expect(seen(/Vereinbart: Trägt bis in die Wohnung/).last()).toBeVisible();
  await expect(seen(/^0 Transporte · Aktiv seit /).last()).toBeVisible();
  // BILD kurier-fahrt
  expect(errors).toEqual([]);
});

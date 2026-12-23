import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, email, watchErrors, btn, fill, tap } from './helpers';

// Läden aus der Region (nur Demo/Entwicklung): Inhaber legt Ladenprofil + Artikel an, Kunde findet den Laden, folgt, bewertet, lässt liefern
test('Laden anlegen, Artikel, Folgen, Bewertung, Antwort, Liefern lassen', async ({ page }) => {
  const errors = watchErrors(page);
  const shopName = `Blumen Test ${Date.now() % 100000}`;
  await open(page);
  const ownerMail = email('laden');
  await register(page, 'customer', { first: 'Flora', last: 'Laden', email: ownerMail });
  await verifyCustomer(page);

  // Inhaber: Profil → Mein Laden → anlegen
  await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click();
  await tap(page, 'Mein Laden');
  await btn(page, 'Ladenprofil anlegen').click();
  await fill(page, 'Name des Ladens', shopName);
  await btn(page, /^Kategorie/).click();
  await btn(page, 'Blumen & Pflanzen').click();
  await fill(page, 'Straße und Hausnummer', 'Luisenplatz 1');
  await fill(page, 'Postleitzahl', '64283');
  await fill(page, 'Über deinen Laden (optional)', 'Frische Blumen jeden Tag.');
  await btn(page, 'Laden anlegen').click();
  await expect(page.getByText(shopName).filter({ visible: true }).first()).toBeVisible();

  // Artikel mit Preis
  await btn(page, 'Artikel hinzufügen').click();
  await fill(page, 'Name des Artikels', 'Rosenstrauß');
  await fill(page, 'Preis in € (leer = Preis auf Anfrage)', '24,90');
  await btn(page, /^Artikel hinzufügen$/).click();
  await expect(page.getByText('Rosenstrauß').filter({ visible: true }).first()).toBeVisible();
  await page.waitForTimeout(800); // Demo speichert verzögert
  await page.reload(); // frischer Navigationsstapel, angemeldet bleibt man
  await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click();
  await btn(page, 'Abmelden').click();
  await btn(page, 'Abmelden').click();
  await expect(page.getByText('Du hast Fragen?').last()).toBeVisible();

  // Kunde findet den Laden, folgt und bewertet
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: email('ladenkunde') });
  await verifyCustomer(page);
  await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click();
  await tap(page, 'Läden aus der Region');
  await fill(page, 'Laden, Ort oder Stichwort', shopName);
  await btn(page, shopName).click();
  await expect(page.getByText('Frische Blumen jeden Tag.').filter({ visible: true })).toBeVisible();
  await btn(page, 'Folgen').click();
  await expect(btn(page, 'Gefolgt')).toBeVisible();
  await expect(page.getByText('1 Follower').filter({ visible: true })).toBeVisible();

  await btn(page, /^Bewertungen/).click();
  await btn(page, 'Laden bewerten').click();
  await btn(page, '5 Sterne').click();
  await fill(page, 'Was hat dir gefallen? (optional)', 'Sehr freundlich!');
  await btn(page, 'Bewertung speichern').click();
  await expect(page.getByText('Sehr freundlich!').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Kim K.').filter({ visible: true }).first()).toBeVisible();

  // Artikel → Liefern lassen öffnet die Transportanfrage mit Bezeichnung
  await btn(page, /^Sortiment/).click();
  await btn(page, 'Rosenstrauß').click();
  await expect(page.getByText('24,90\u00a0€').filter({ visible: true }).last()).toBeVisible();
  await btn(page, 'Liefern lassen').click();
  await expect(page.getByLabel(/Was soll transportiert werden|Bezeichnung/).filter({ visible: true }).last()).toHaveValue('Rosenstrauß');
  expect(errors).toEqual([]);
});

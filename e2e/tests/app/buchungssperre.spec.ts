/* Buchungssperre bis zum Start (Eigentümer 24.12.2026): umsehen und vorbereiten ja, anfragen, anbieten und buchen nein */
import { test, expect, type Page } from '@playwright/test';
import { open, register, verifyCustomer, onboardDriver, goOnline, createRequest, publish, logout, home, email, watchErrors, btn, fillRequest, tap } from './helpers';

test.use({ actionTimeout: 15_000 });
const visible = (page: Page, text: string | RegExp) => expect(page.getByText(text).filter({ visible: true }).last()).toBeVisible();
/** Sperre umschalten und neu laden; vorher kurz warten, bis die Demo ihren Stand gespeichert hat */
async function lock(page: Page, on: boolean) {
  await page.waitForTimeout(1500);
  await page.evaluate(v => localStorage.setItem('bringmove.preview.booking', v), on ? '0' : '1');
  await page.goto('/');
}

test('Gesperrt: Kunde bereitet die Anfrage als Entwurf vor und veröffentlicht sie zum Start', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await open(page); await lock(page, true);
  await register(page, 'customer', { first: 'Kim', last: 'Vorab', email: email('sperre') });
  await verifyCustomer(page);
  await visible(page, 'Buchen startet bald');
  await btn(page, 'Möbel transportieren').click();
  await visible(page, 'Schritt 1 von 4');
  await fillRequest(page, 'Wandregal');
  await visible(page, 'Schritt 4 von 4');
  await visible(page, 'Veröffentlichen kannst du sie zum Start.');
  await expect(page.getByRole('button', { name: 'Anfrage veröffentlichen' }).filter({ visible: true })).toHaveCount(0);
  await btn(page, 'Als Entwurf speichern').click();
  await visible(page, 'Entwurf gespeichert');
  const draft = page.getByRole('button', { name: 'Entwurf Wandregal weiter bearbeiten' }).filter({ visible: true }).last();
  await expect(draft).toBeVisible();
  // Zum Start: Der Entwurf ist noch da und lässt sich veröffentlichen
  await lock(page, false);
  await expect(draft).toBeVisible();
  await expect(page.getByText('Buchen startet bald').filter({ visible: true })).toHaveCount(0);
  await draft.click();
  await expect(btn(page, 'Anfrage veröffentlichen')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Gesperrt: Kurier sieht den Auftrag, kann aber kein Angebot abgeben', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page), kunde = email('kunde'), kurier = email('kurier');
  await open(page);
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: kunde }); await verifyCustomer(page);
  await createRequest(page, 'Beistelltisch'); await publish(page); await home(page); await logout(page);
  await register(page, 'driver', { first: 'Kai', last: 'Kurier', email: kurier }); await onboardDriver(page); await goOnline(page);
  await lock(page, true);
  await visible(page, 'Aufträge starten bald');
  await tap(page, 'Beistelltisch');
  await visible(page, 'Angebote abgeben geht zum Start.');
  await expect(page.getByRole('button', { name: 'Angebot abgeben' }).filter({ visible: true })).toHaveCount(0);
  await lock(page, false);
  await tap(page, 'Beistelltisch');
  await expect(btn(page, 'Angebot abgeben')).toBeVisible();
  expect(errors).toEqual([]);
});

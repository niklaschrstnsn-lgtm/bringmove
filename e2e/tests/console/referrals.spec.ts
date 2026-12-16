/* Empfehlungsprogramm in der Konsole: standardmäßig aus und serverseitig gesperrt (keine echte Zahlung),
 * Prämien und Budget lassen sich vorbereiten, das Budget ist auf 150 € begrenzt – auf dem Handy */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };

test('Inhaber: Empfehlungen – gesperrt, Einstellungen vorbereiten, Budget-Obergrenze', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto('/console/#/referrals');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('heading', { name: 'Empfehlungen', level: 1 })).toBeVisible();

  // Ohne REFERRALS=on und echten Zahlungsanbieter: gesperrt, Schalter lässt sich nicht einschalten
  await expect(page.getByText('Serverseitig gesperrt')).toBeVisible();
  await expect(page.getByLabel('Programm aktiv')).not.toBeChecked();
  await expect(page.getByLabel('Programm aktiv')).toBeDisabled();
  await expect(page.getByText('Noch keine Empfehlungen.')).toBeVisible();

  // Einschalten direkt über die Schnittstelle wird ebenfalls abgelehnt
  const token = await page.evaluate(() => sessionStorage.getItem('bm-staff') || localStorage.getItem('bm-staff'));
  expect(token).toBeTruthy();
  {
    const r = await page.request.put('/api/staff/referrals/settings', { headers: { authorization: `Bearer ${token}` }, data: { enabled: true } });
    expect(r.status()).toBe(409);
  }

  // Budget über 150 € → Fehler
  await page.getByLabel(/Aktionsbudget/).fill('200');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText(/Budget: erlaubt sind 0 bis 150,00/)).toBeVisible();

  // Werte vorbereiten (bleibt ausgeschaltet)
  await page.getByLabel(/Prämie Werber/).fill('4');
  await page.getByLabel(/Aktionsbudget/).fill('100');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Gespeichert')).toBeVisible();
  await expect(page.getByText('0,00 € / 100,00 €')).toBeVisible();
  await expect(page.getByLabel('Programm aktiv')).not.toBeChecked();

  // zurück auf die Standardwerte, damit andere Läufe gleich starten
  await page.getByLabel(/Prämie Werber/).fill('5');
  await page.getByLabel(/Aktionsbudget/).fill('150');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('0,00 € / 150,00 €')).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

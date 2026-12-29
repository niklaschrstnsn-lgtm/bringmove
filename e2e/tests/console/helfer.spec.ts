/* Konsole → Helfer & Handwerker. Der Testserver läuft mit Zahlung über BringMove, dort ist der Bereich zu; die Liste prüft eine nachgestellte Antwort. */
import { test, expect } from '@playwright/test';
import { zu } from './menu';

test('Helfer & Handwerker: Liste ansehen und eine Anfrage entfernen', async ({ page }) => {
  let sent = '', left = true;
  await page.goto('/console/'); await page.getByLabel('E-Mail').fill('inhaber@e2e.test'); await page.getByLabel('Passwort').fill('E2e!Passwort123'); await page.getByRole('button', { name: 'Anmelden' }).click();
  await zu(page, 'Helfer'); await expect(page.getByText(/solange Kunden über BringMove bezahlen/)).toBeVisible(); await expect(page.getByText('Noch keine Anfragen.')).toBeVisible();
  await page.route('**/api/staff/services', r => r.fulfill({ json: { live: true, directPay: true, counts: { open: 1, booked: 0, done: 0, helpers: 1 },
    jobs: [{ id: 'sv1', title: 'Hecke schneiden', details: 'Acht Meter lang', kindLabel: 'Gartenhilfe', when: 'Morgen', zip: '64283', place: 'Darmstadt', status: left ? 'open' : 'cancelled', photos: [], customer: { id: 'u1', name: 'Kim K.' }, helper: null, offers: 1, price: null, reason: left ? null : 'Nicht erlaubt', cancelledBy: left ? null : 'team' }],
    helpers: [{ id: 'u2', name: 'Hugo H.', about: '', active: true, skills: ['Gartenhilfe'], done: 2, rating: 4.5, ratingCount: 2 }] } }));
  await page.route('**/api/staff/services/jobs/sv1/remove', r => { sent = r.request().postDataJSON().reason; left = false; return r.fulfill({ json: { ok: true } }); });
  page.on('dialog', d => d.accept('Nicht erlaubt')); await page.reload();
  await expect(page.getByText('4,5 Sterne (2)', { exact: false })).toBeVisible(); await page.getByRole('button', { name: 'Anfrage entfernen' }).click();
  await expect(page.getByText('Beendet von Team: Nicht erlaubt')).toBeVisible(); expect(sent).toBe('Nicht erlaubt');
});

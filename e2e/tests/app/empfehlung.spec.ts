/* Empfehlungsprogramm „Freunde werben Freunde“ – standardmäßig AUS.
 * Für diesen Klicktest wird der Testschalter der Demo gesetzt (localStorage), den es nur in Demo und Tests gibt. */
import { test, expect, type Page } from '@playwright/test';
import { open, register, verifyCustomer, logout, login, back, btn, tap, fill, email, PASSWORD, watchErrors } from './helpers';

const on = (page: Page) => page.addInitScript(() => localStorage.setItem('bringmove.demo.referrals', '1'));

test('Standard: ohne Freischaltung kein Empfehlungsfeld und kein Profilbereich', async ({ page }) => {
  await open(page);
  await tap(page, 'Als Kunde registrieren');
  await expect(page.getByText('Konto erstellen').first()).toBeVisible();
  await expect(page.getByText('Von Freunden eingeladen?')).toHaveCount(0);
  await expect(page.getByLabel('Empfehlungscode (optional)')).toHaveCount(0);
  await open(page);
  await register(page, 'customer', { first: 'Ohne', last: 'Programm', email: email('ohne'), phone: '0151 31000001' });
  await verifyCustomer(page, '0151 31000001');
  await tap(page, 'Profil');
  await expect(page.getByText('Datenschutz & meine Daten').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Freunde werben' })).toHaveCount(0);
});

test('Freunde werben: Code teilen, Freund registriert sich über den Link, Guthaben wird angezeigt', async ({ page }) => {
  const errors = watchErrors(page);
  await on(page);
  await open(page);
  const werber = email('werber');
  await register(page, 'customer', { first: 'Wera', last: 'Werber', email: werber, phone: '0151 32000001' });
  await verifyCustomer(page, '0151 32000001');
  await tap(page, 'Profil');
  await btn(page, 'Freunde werben').click();
  await expect(page.getByText('Ihr bekommt beide 5,00 €').first()).toBeVisible();
  const codeEl = page.getByLabel(/^Empfehlungscode [A-Z0-9]{6}$/).filter({ visible: true }).first();
  const code = (await codeEl.getAttribute('aria-label'))!.replace('Empfehlungscode ', '');
  await expect(btn(page, 'Link teilen')).toBeVisible();

  // Freund öffnet den Link (…/app/register?ref=CODE): Die App merkt sich den Code auf dem Gerät und trägt ihn ein.
  // Die Demo leitet jede Adresse auf die Startseite um – daher hier der gemerkte Code statt des Links.
  // Zurück aufs Profil (aktiver Reiter – erneut tippen würde zur Übersicht führen)
  await back(page);
  await tap(page, 'Abmelden');
  await btn(page, 'Abmelden').click();
  await expect(page.getByText('Du hast bereits ein Konto?').last()).toBeVisible();
  await page.evaluate(c => localStorage.setItem('bringmove.ref', c), code);
  await tap(page, 'Als Kunde registrieren');
  await expect(page.getByLabel('Empfehlungscode (optional)').filter({ visible: true }).last()).toHaveValue(code);
  await expect(page.getByText(/bekommt ihr beide Guthaben/).first()).toBeVisible();
  await fill(page, 'Vorname', 'Frieda');
  await fill(page, 'Nachname', 'Freund');
  await fill(page, 'E-Mail', email('freund'));
  await fill(page, 'Handynummer', '0151 32000002');
  await fill(page, 'Passwort', PASSWORD);
  await fill(page, 'Passwort wiederholen', PASSWORD);
  await page.getByRole('checkbox', { name: /Ich akzeptiere die AGB/ }).click();
  await btn(page, 'Konto erstellen').click();
  await verifyCustomer(page, '0151 32000002');
  await logout(page);

  // Werber sieht die Empfehlung („Angemeldet“)
  await login(page, werber);
  await tap(page, 'Profil');
  await btn(page, 'Freunde werben').click();
  await expect(page.getByText('Frieda').first()).toBeVisible();
  await expect(page.getByText('Angemeldet').first()).toBeVisible();

  // Gutschrift (in der Demo direkt gebucht – die echte Gutschrift kommt 14 Tage nach der Zustellung, siehe Backend-Tests)
  await page.evaluate(() => {
    const db = (window as any).__BM_DB;
    const uid = db.exec("SELECT id FROM users WHERE first_name = 'Wera'")[0].values[0][0];
    db.run(`INSERT INTO credit_ledger (id, user_id, kind, amount_cents, budget_cents, lot_id, expires_at, uniq, note, test, created_at)
            VALUES ('cl_e2e', '${uid}', 'bonus', 500, 500, 'cl_e2e', ${Date.now() + 700 * 86400000}, 'e2e', 'Prämie: Freund geworben', 1, ${Date.now()})`);
  });
  await back(page);
  await btn(page, /Freunde werben/).click();
  await expect(page.getByLabel('Guthaben 5,00 €').filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Prämie: Freund geworben').first()).toBeVisible();
  await expect(page.getByText(/gültig bis/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

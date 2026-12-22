/* Passwort vergessen: Der Link aus der Mail öffnet die App (nicht die Website), danach ist man direkt angemeldet */
import { test, expect } from '@playwright/test';
import { open, register, logout, email, watchErrors, btn, fill, tap } from './helpers';

test.use({ actionTimeout: 10_000 });

test('Passwort zurücksetzen: Link öffnet die App, neues Passwort speichern, direkt angemeldet; Link gilt nur einmal', async ({ page }) => {
  const errors = watchErrors(page), mail = email('passwort');
  await open(page, { contact: false });
  await register(page, 'customer', { first: 'Petra', last: 'Passwort', email: mail });
  await expect(page.getByText('Hallo Petra!').filter({ visible: true })).toBeVisible();
  await logout(page);
  await tap(page, 'Anmelden');
  await btn(page, 'Als Kunde weiter').click();
  await btn(page, 'Passwort vergessen?').click();
  await expect(page.getByText('Passwort zurücksetzen').filter({ visible: true })).toBeVisible(); // erst nach dem Seitenwechsel ausfüllen, sonst trifft es das Feld der Anmeldung
  await fill(page, 'E-Mail', mail);
  await btn(page, 'Link senden').click();
  await expect(page.getByText('Schau in dein Postfach').filter({ visible: true })).toBeVisible();
  // Die Demo verschickt nichts: Link aus dem Entwicklungs-Postausgang in ihrer Browser-Datenbank
  const token = await page.evaluate(() => {
    const r = (globalThis as any).__BM_DB.exec("SELECT body_text FROM email_outbox WHERE template = 'passwordReset' ORDER BY id DESC LIMIT 1");
    return decodeURIComponent(String(r[0].values[0][0]).match(/token=([\w.%-]+)/)![1]);
  });
  const oeffnen = () => page.evaluate(t => { history.pushState(null, '', '/reset?token=' + encodeURIComponent(t)); dispatchEvent(new PopStateEvent('popstate')); }, token);
  await oeffnen();
  await expect(page.getByText('Neues Passwort festlegen').filter({ visible: true })).toBeVisible();
  await fill(page, 'Neues Passwort', 'kurz');
  await btn(page, 'Passwort speichern').click();
  await expect(page.getByText('Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen.').filter({ visible: true })).toHaveCount(2);
  await fill(page, 'Neues Passwort', 'Neu!Passwort22');
  await fill(page, 'Passwort wiederholen', 'Neu!Passwort23');
  await btn(page, 'Passwort speichern').click();
  await expect(page.getByText('Die Passwörter stimmen nicht überein.').filter({ visible: true })).toBeVisible();
  await fill(page, 'Passwort wiederholen', 'Neu!Passwort22');
  await btn(page, 'Passwort speichern').click();
  await expect(page.getByText('Hallo Petra!').filter({ visible: true })).toBeVisible();
  await oeffnen(); // zweiter Klick auf denselben Link
  await fill(page, 'Neues Passwort', 'Noch!Passwort33');
  await fill(page, 'Passwort wiederholen', 'Noch!Passwort33');
  await btn(page, 'Passwort speichern').click();
  await expect(page.getByText('Dieser Link funktioniert nicht mehr').filter({ visible: true })).toBeVisible();
  await expect(btn(page, 'Neuen Link anfordern')).toBeVisible();
  expect(errors).toEqual([]);
});

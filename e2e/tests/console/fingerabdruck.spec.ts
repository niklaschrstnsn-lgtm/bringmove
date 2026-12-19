/* Konsole: Anmeldung mit Fingerabdruck (Passkey) einrichten, damit anmelden, Gerät entfernen – mit virtuellem Fingerabdruck-Sensor des Browsers */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };

test('Mitarbeiter richtet Fingerabdruck ein, meldet sich ohne Passwort an und entfernt das Gerät wieder', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });

  const email = `fp${Date.now()}@e2e.test`, pw = 'Start!Passwort123';
  const { token } = await (await page.request.post('/api/staff/login', { data: OWNER })).json();
  expect((await page.request.post('/api/staff/team', { data: { email, password: pw, firstName: 'Fina', lastName: 'Print', role: 'admin' }, headers: { authorization: `Bearer ${token}` } })).ok()).toBe(true);

  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(email);
  await page.getByLabel('Passwort', { exact: true }).fill(pw);
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  // Cockpit empfiehlt das Einrichten
  await page.getByRole('link', { name: 'Cockpit' }).first().click();
  await page.getByRole('link', { name: /Anmeldung mit Fingerabdruck einrichten/ }).click();
  await expect(page.getByRole('heading', { name: 'Mein Zugang', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Anmeldung mit Fingerabdruck/ })).toContainText('aus');

  await page.getByLabel('Name des Geräts').fill('Testgerät');
  await page.getByLabel('Dein Passwort').fill('falsch');
  await page.getByRole('button', { name: 'Fingerabdruck hinzufügen' }).click();
  await expect(page.getByText('Das Passwort stimmt nicht.')).toBeVisible();
  await page.getByLabel('Dein Passwort').fill(pw);
  await page.getByRole('button', { name: 'Fingerabdruck hinzufügen' }).click();
  await expect(page.getByRole('heading', { name: /Anmeldung mit Fingerabdruck/ })).toContainText('eingerichtet');
  await expect(page.getByText('Testgerät', { exact: true })).toBeVisible();

  // Abmelden und nur mit Fingerabdruck wieder rein
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await page.getByRole('button', { name: 'Fingerabdruck statt Passwort' }).click();
  await expect(page.getByRole('link', { name: 'Mein Zugang' })).toBeVisible();
  const audit = await (await page.request.get('/api/staff/audit', { headers: { authorization: `Bearer ${token}` } })).json();
  expect(audit.some((a: any) => a.action === 'Anmeldung mit Fingerabdruck')).toBe(true);

  // Gerät entfernen → Fingerabdruck geht nicht mehr
  await page.getByRole('link', { name: 'Mein Zugang' }).click();
  await page.getByRole('button', { name: 'Testgerät entfernen' }).click();
  await expect(page.getByRole('heading', { name: /Anmeldung mit Fingerabdruck/ })).toContainText('aus');
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await page.getByRole('button', { name: 'Fingerabdruck statt Passwort' }).click();
  await expect(page.getByText(/nicht \(mehr\) eingerichtet/)).toBeVisible();
  expect(errors).toEqual([]);
});

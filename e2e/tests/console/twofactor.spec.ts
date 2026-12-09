/* Konsole: Zwei-Faktor-Anmeldung einrichten (Mein Zugang) und mit Code anmelden */
import { test, expect } from '@playwright/test';
import { createHmac } from 'node:crypto';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
/** TOTP wie eine Authenticator-App (RFC 6238, SHA1, 30 s) */
function totp(secret: string, step: number) {
  let bits = 0, value = 0; const key: number[] = [];
  for (const c of secret.replace(/\s/g, '')) { value = (value << 5) | ALPHA.indexOf(c); bits += 5; if (bits >= 8) { key.push((value >>> (bits - 8)) & 255); bits -= 8; } }
  const msg = Buffer.alloc(8); msg.writeUInt32BE(step >>> 0, 4);
  const h = createHmac('sha1', Buffer.from(key)).update(msg).digest(), o = h[h.length - 1] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1_000_000).padStart(6, '0');
}

test('Mitarbeiter schaltet 2FA ein und meldet sich mit Code an; Inhaber sieht den Status im Team', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const email = `tf${Date.now()}@e2e.test`, pw = 'Start!Passwort123';
  const { token } = await (await page.request.post('/api/staff/login', { data: OWNER })).json();
  expect((await page.request.post('/api/staff/team', { data: { email, password: pw, firstName: 'Tara', lastName: 'Faktor', role: 'support' }, headers: { authorization: `Bearer ${token}` } })).ok()).toBe(true);

  const signIn = async () => {
    await page.getByLabel('E-Mail').fill(email);
    await page.getByLabel('Passwort', { exact: true }).fill(pw);
    await page.getByRole('button', { name: 'Anmelden' }).click();
  };
  await page.goto('/console/');
  await signIn();
  await page.getByRole('link', { name: 'Mein Zugang' }).click();
  await expect(page.getByRole('heading', { name: /Zwei-Faktor-Anmeldung/ })).toContainText('aus');
  await page.getByLabel('Passwort zur Bestätigung').fill(pw);
  await page.getByRole('button', { name: 'Einrichten' }).click();
  await expect(page.getByRole('link', { name: 'In Authenticator-App öffnen' })).toHaveAttribute('href', /^otpauth:\/\/totp\//);
  const secret = (await page.locator('p.mono').textContent())!.replace(/\s/g, '');
  const step = Math.floor(Date.now() / 30_000);
  await page.getByLabel('2. Code aus der App eingeben').fill('000000');
  await page.getByRole('button', { name: 'Einschalten' }).click();
  await expect(page.getByText('Der Code stimmt nicht')).toBeVisible();
  await page.getByLabel('2. Code aus der App eingeben').fill(totp(secret, step));
  await page.getByRole('button', { name: 'Einschalten' }).click();
  await expect(page.getByRole('heading', { name: /Zwei-Faktor-Anmeldung/ })).toContainText('eingeschaltet');

  await page.getByRole('button', { name: 'Abmelden' }).click();
  await signIn();
  await expect(page.getByText('Bitte gib den 6-stelligen Code')).toBeVisible();
  await page.getByLabel('Code aus deiner Authenticator-App').fill(totp(secret, step + 1));
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('link', { name: 'Mein Zugang' })).toBeVisible();

  // Inhaber sieht „2FA an“ im Team
  const team = await (await page.request.get('/api/staff/team', { headers: { authorization: `Bearer ${token}` } })).json();
  expect(team.find((s: any) => s.email === email).twoFactor).toBe(true);
  expect(errors).toEqual([]);
});

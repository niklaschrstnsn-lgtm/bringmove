/* Konsole: Prüfunterlagen sind privat (Fotoschutz P1) – Fahrer reicht ein, das Team sieht die Fotos in der Konsole,
 * gibt frei; von außen ist nichts abrufbar. Echtes Backend mit frischer Datenbank, nur Testfoto aus e2e/fixtures. */
import { test, expect, type APIRequestContext } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
const PHOTO = readFileSync(fileURLToPath(new URL('../../fixtures/foto.jpg', import.meta.url)));
const PW = 'Sicher!Passwort1';

async function upload(request: APIRequestContext, headers: Record<string, string>, doc: boolean) {
  const r = await request.post('/api/uploads' + (doc ? '?purpose=document' : ''), { headers, multipart: { file: { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: PHOTO } } });
  expect(r.ok(), await r.text()).toBeTruthy();
  return await r.json() as { id: string; url: string | null };
}

test('Fahrer reicht private Prüfunterlagen ein, Inhaber sieht sie in der Konsole und gibt frei', async ({ page, request }) => {
  const tag = String(Date.now());
  const reg = await request.post('/api/auth/register', { data: { role: 'driver', firstName: 'Paula', lastName: 'Prüfung', email: `paula${tag}@e2e.test`, password: PW, acceptTerms: true, phone: `0151 8${tag.slice(-6)}` } });
  expect(reg.ok(), await reg.text()).toBeTruthy();
  const { token, user } = await reg.json();
  const h = { authorization: 'Bearer ' + token };

  // neuer Weg: privat, ohne Link
  const docs = [];
  for (let i = 0; i < 5; i++) { const u = await upload(request, h, true); expect(u.url).toBeNull(); docs.push(u.id); }
  // alter Weg (ältere App-Version): Link existiert bis zum Einreichen, danach nicht mehr
  const old = await upload(request, h, false);
  expect(old.url).toBeTruthy();
  const oldPath = new URL(old.url!).pathname;
  expect((await request.get(oldPath)).status()).toBe(200);

  const ob = await request.post('/api/driver/onboarding', { headers: h, data: { firstName: 'Paula', lastName: 'Prüfung', birthDate: '01.02.1990', vehicleType: 'Kombi', vehiclePlate: 'DA-PP 1',
    idPhotoIds: [old.id, docs[0]], licensePhotoIds: [docs[1], docs[2]], selfiePhotoId: docs[3], trade: 'registered', tradePhotoId: docs[4], insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true } });
  expect(ob.ok(), await ob.text()).toBeTruthy();
  expect((await request.get(oldPath)).status()).toBe(404);
  for (const id of [old.id, ...docs]) expect((await request.get(`/api/staff/files/${id}`)).status()).toBe(401);

  // Konsole: Unterlagen werden angemeldet geladen und als Bild angezeigt
  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  await page.goto(`/console/#/users/${user.id}`);
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'Prüfunterlagen' }) });
  await expect(card.locator('img')).toHaveCount(6);
  for (const label of ['Ausweis Vorderseite', 'Ausweis Rückseite', 'Führerschein Vorderseite', 'Führerschein Rückseite', 'Selfie', 'Gewerbenachweis / Registerauszug'])
    await expect(card.getByText(label, { exact: false }).first()).toBeVisible();
  await expect.poll(() => card.locator('img').evaluateAll(imgs => imgs.every(i => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await expect(card.getByText('Datei nicht verfügbar')).toHaveCount(0);

  // Freigabe funktioniert wie bisher
  await page.getByRole('button', { name: 'Freigeben', exact: true }).click();
  await expect(page.getByText('Freigegeben').first()).toBeVisible();
  const me = await (await request.get('/api/me', { headers: h })).json();
  expect(me.driver.verification).toBe('verified');
});

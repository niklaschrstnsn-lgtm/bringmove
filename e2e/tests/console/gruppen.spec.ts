/* Konsole: Gruppen – Gruppe anlegen, Admin ernennen, Meldung mit Grund löschen */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };

test('Gruppen: anlegen, Admin ernennen, gemeldeten Beitrag löschen', async ({ page, request }) => {
  const tag = String(Date.now()).slice(-6), name = `Testort ${tag}`;
  const person = async (first: string, k: number) => {
    const reg = await (await request.post('/api/auth/register', { data: { role: 'customer', phone: `0151 ${k}${tag}1`, firstName: first, lastName: 'Test', email: `gr${k}${tag}@e2e.test`, password: 'Sicher!Passwort1', acceptTerms: true } })).json(), headers = { authorization: 'Bearer ' + reg.token };
    const { devCode } = await (await request.post('/api/me/phone/send-code', { headers, data: { phone: `0151 ${k}${tag}1` } })).json(); expect((await request.post('/api/me/phone/verify', { headers, data: { code: devCode } })).ok()).toBeTruthy();
    const { devToken } = await (await request.post('/api/me/email/send-verification', { headers })).json(); expect((await request.post('/api/auth/email/verify', { data: { token: devToken } })).ok()).toBeTruthy();
    return async (url: string, data: any = {}) => { const r = await request.post('/api' + url, { headers, data }), b = await r.json(); expect(r.ok(), JSON.stringify(b)).toBeTruthy(); return b; };
  };
  const mia = await person('Mia', 6), tom = await person('Tom', 8);

  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email); await page.getByLabel('Passwort').fill(OWNER.password); await page.getByRole('button', { name: 'Anmelden' }).click();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: /^Marktplatz/ }).click();
  await page.getByRole('button', { name: 'Gruppen', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Kranichstein' })).toBeVisible();
  const answers: (string | undefined)[] = [name, undefined, 'Für alle aus dem Testort.']; // Name, Ort oder Hochschule (Abbrechen = Ort), Beschreibung
  const onDialog = (d: import('@playwright/test').Dialog) => { const a = answers.shift(); return a === undefined ? d.dismiss() : d.accept(a); };
  page.on('dialog', onDialog); await page.getByRole('button', { name: 'Gruppe anlegen' }).click();
  const card = page.locator('.group-card', { hasText: name }); await expect(card.getByText(/Ort · 0 Mitglieder/)).toBeVisible();

  const gid = `testort-${tag}`; await mia(`/groups/${gid}/join`, { adult: true }); await tom(`/groups/${gid}/join`, { adult: true });
  await card.getByRole('button', { name: 'Mitglieder', exact: true }).click(); const row = card.getByRole('row', { name: /Mia Test/ });
  await row.getByRole('button', { name: 'Zum Admin machen' }).click(); await expect(row.getByText('Admin', { exact: true })).toBeVisible(); await expect(card.getByText(/Admins: Mia Test/)).toBeVisible();
  const { id } = await tom(`/groups/${gid}/posts`, { kind: 'offer', topic: 'ride', title: `Titel ${tag}`, text: `Fahrten gegen Geld ${tag}` }); await mia(`/group-posts/${id}/report`, { reason: 'no_trade' });
  await page.reload(); await page.getByRole('button', { name: 'Gruppen', exact: true }).click();
  const rep = page.locator('.card:not(.group-card)', { hasText: `Fahrten gegen Geld ${tag}` }); await expect(rep.getByText('1 Meldung', { exact: true })).toBeVisible(); await expect(rep.getByText(`Titel ${tag}`, { exact: true })).toBeVisible();
  if (process.env.GRUPPEN_BILDER) await page.screenshot({ path: `${process.env.GRUPPEN_BILDER}/konsole.png` });
  answers.push('Bezahlte Fahrten sind hier nicht erlaubt'); await rep.getByRole('button', { name: 'Löschen' }).click(); await expect(rep).toHaveCount(0);
  await expect(page.locator('.group-card', { hasText: name }).getByText(/0 Beiträge/)).toBeVisible();
});

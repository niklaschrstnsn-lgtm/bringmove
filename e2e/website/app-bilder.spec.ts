import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { open, back, register, verifyCustomer, onboardDriver, login, logout, email, btn, fillRequest, publish, goOnline, marketPreview, account } from '../tests/app/helpers';

const file = (p: string) => fileURLToPath(new URL(`../../website/src/assets/img/${p}`, import.meta.url));
const SESSEL = file('kategorien/k-sessel.webp');

/** Bildschirm in den Handyrahmen setzen (916 × 1944, wie bisher). Statusleiste und Rahmen sind gezeichnet, der Rest ist die echte App. */
async function framed(page: Page, name: string) {
  await page.waitForTimeout(3500); await expect(page.locator('[role="alert"]').filter({ visible: true })).toHaveCount(0);
  const shot = (await page.screenshot()).toString('base64'), p = await page.context().newPage();
  const data = await p.evaluate(async b64 => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = 916; c.height = 1944; const x = c.getContext('2d')!;
    const box = (l: number, t: number, w: number, h: number, r: number) => { x.beginPath(); x.roundRect(l, t, w, h, r); };
    x.fillStyle = '#394157'; box(0, 0, 916, 1944, 132); x.fill(); x.fillStyle = '#0a0d15'; box(3, 3, 910, 1938, 129); x.fill();
    x.save(); box(28, 28, 860, 1888, 106); x.clip();
    x.drawImage(img, 0, 0, img.width, 1, 28, 28, 860, 98); x.drawImage(img, 28, 124, 860, 1792); x.restore();
    x.fillStyle = '#0a0d15'; box(343, 54, 230, 64, 32); x.fill();
    x.fillStyle = '#101a33'; x.font = '600 32px system-ui, sans-serif'; x.textBaseline = 'middle'; x.fillText('9:41', 108, 87);
    [10, 16, 22, 28].forEach((h, i) => { box(726 + i * 11, 101 - h, 7, h, 2); x.fill(); });
    x.lineWidth = 3; x.strokeStyle = '#101a33'; box(784, 75, 46, 24, 7); x.stroke(); box(789, 80, 32, 14, 3); x.fill(); box(833, 82, 4, 10, 2); x.fill();
    return c.toDataURL('image/webp', 0.86).split(',')[1];
  }, shot);
  writeFileSync(file(`app/${name}.webp`), Buffer.from(data, 'base64')); await p.close();
}
const setup = async (page: Page) => { await marketPreview(page, { groups: true }); await open(page, { paymode: 'direct' }); };

test('Kunde, Kurier und Angebote', async ({ page }) => {
  const kunde = email('kunde'); await setup(page);
  await register(page, 'customer', { first: 'Lea', last: 'Beispiel', email: kunde }); await verifyCustomer(page, '0151 44440001');
  await page.waitForTimeout(500); await framed(page, 'app-start');
  await btn(page, 'Möbel').click(); const chooser = page.waitForEvent('filechooser'); await page.getByText(/^Fotos\s+hinzufügen$/).filter({ visible: true }).last().click(); await (await chooser).setFiles(SESSEL); await page.waitForTimeout(1500);
  await fillRequest(page, 'Sessel', { size: /^Mittel/ }); await publish(page); await logout(page);
  await register(page, 'driver', { first: 'Murat', last: 'Beispiel', email: email('murat'), phone: '0151 44440002' }); await onboardDriver(page); await goOnline(page);
  await framed(page, 'app-fahrer');
  await page.getByText('Sessel', { exact: true }).last().click(); await expect(page.getByText('Dein Angebot', { exact: true })).toBeVisible();
  const carry = page.getByText('Ja, bis in die Wohnung', { exact: true }).filter({ visible: true }); if (await carry.count()) await carry.last().click();
  await btn(page, 'Angebot abgeben').click(); await page.waitForTimeout(1500); await back(page); await logout(page);
  await login(page, kunde); await page.getByText('Angebote vergleichen', { exact: true }).first().click(); await expect(btn(page, 'Angebot wählen')).toBeVisible();
  await framed(page, 'app-buchung');
});

test('Einfach & groß', async ({ page }) => {
  await setup(page); await register(page, 'customer', { first: 'Erna', last: 'Beispiel', email: email('erna') }); await verifyCustomer(page, '0151 44440003');
  await account(page); await page.getByRole('switch', { name: 'Ansicht Einfach und groß' }).filter({ visible: true }).last().click(); await btn(page, 'Ja, einschalten').click();
  await expect(page.getByText(/^Guten /).filter({ visible: true }).last()).toBeVisible(); await framed(page, 'app-einfach');
});

import { expect, test } from '@playwright/test';
import { btn, open, register, verifyCustomer, withPhoto } from './helpers';

/* Ladezeichen am Foto (Wunsch Eigentümer 26.12.2026): sichtbar, bis das Bild da ist, und kein zweites Hochladen nebenher */
test('Foto hinzufügen: Ladezeichen, bis das Bild zu sehen ist', async ({ page }) => {
  // Verkleinern künstlich bremsen, damit das Ladezeichen sicher zu sehen ist
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.toBlob, w = window as unknown as { slow?: boolean };
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () { return decode.call(this).then(() => new Promise<void>(r => { if (w.slow) setTimeout(r, 1200); else r(); })); };
    HTMLCanvasElement.prototype.toBlob = function (cb, ...a) { real.call(this, b => { if (w.slow) setTimeout(() => cb(b), 1500); else cb(b); }, ...a); };
  });
  await open(page);
  await register(page, 'customer', { first: 'Lea', last: 'Foto', email: 'lea.foto@example.org' });
  await verifyCustomer(page);
  await page.getByRole('button', { name: 'Möbel', exact: true }).filter({ visible: true }).last().click();
  await page.evaluate(() => { (window as unknown as { slow: boolean }).slow = true; });
  const add = page.getByRole('button', { name: /Fotos\s*hinzufügen/ }).filter({ visible: true });
  await withPhoto(page, () => add.click());
  const busy = page.getByRole('progressbar', { name: 'Foto wird hochgeladen' }).filter({ visible: true });
  await expect(busy).toBeVisible();
  await expect(add).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/1.png` });
  await expect(btn(page, 'Foto 1 entfernen')).toBeVisible();
  await expect(busy).toHaveCount(0);
  // hochgeladen, aber noch nicht zu sehen
  await expect(page.getByLabel('Foto wird geladen').filter({ visible: true })).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/2.png` });
  await expect(page.getByLabel('Foto wird geladen').filter({ visible: true })).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/3.png` });
});

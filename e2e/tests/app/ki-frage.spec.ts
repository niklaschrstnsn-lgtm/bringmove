/* Fenster „Soll die KI dir helfen?“: einmal beim ersten Anfragen, nur wenn die KI-Hilfe angeboten wird, danach nie wieder */
import { test, expect, type Page } from '@playwright/test';
import { back, btn, email, open, register, verifyCustomer, watchErrors } from './helpers';

const seen = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).last();

test('KI-Frage: Vorteile, Nein bleibt im Formular und kommt nicht wieder, Ja öffnet die Zustimmung', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem('bringmove.preview.ki', '1'));
  await open(page); await register(page, 'customer', { first: 'Frida', last: 'Beispiel', email: email('kifrage') }); await verifyCustomer(page);
  await btn(page, 'Transport selbst anfragen').click();
  await expect(seen(page, 'Soll die KI dir helfen?')).toBeVisible();
  if (process.env.BILDER) { await page.waitForTimeout(800); await page.screenshot({ path: `${process.env.BILDER}/ki-frage.png` }); }
  for (const t of ['Einfach erzählen statt Formular', 'Fragt nur, was noch fehlt', 'Du prüfst alles vor dem Abschicken']) await expect(seen(page, t)).toBeVisible();
  await btn(page, 'Nein, selbst ausfüllen').click();
  await expect(seen(page, 'Soll die KI dir helfen?')).toHaveCount(0);
  await expect(page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await back(page); await btn(page, 'Transport selbst anfragen').click();
  await expect(page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await page.waitForTimeout(600); await expect(seen(page, 'Soll die KI dir helfen?')).toHaveCount(0);
  // Auf einem anderen Gerät noch nicht gefragt: Ja führt zur Zustimmung
  await page.evaluate(() => localStorage.removeItem('bringmove.kiask')); await back(page); await btn(page, 'Transport selbst anfragen').click();
  await btn(page, 'Ja, KI hilft mir').click();
  await expect(btn(page, 'KI-Hilfe einschalten')).toBeVisible();
  expect(errors).toEqual([]);
});

test('KI-Frage: ohne angebotene KI-Hilfe erscheint kein Fenster', async ({ page }) => {
  await open(page); await register(page, 'customer', { first: 'Olga', last: 'Beispiel', email: email('kifrage2') }); await verifyCustomer(page);
  await btn(page, 'Transport selbst anfragen').click();
  await expect(page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await page.waitForTimeout(600); await expect(seen(page, 'Soll die KI dir helfen?')).toHaveCount(0);
});

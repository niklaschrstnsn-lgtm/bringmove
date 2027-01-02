/* Kunde sieht den Kurier auf einen Blick (Vorlage des Eigentümers, 02.01.2027): Karte, große Meldung, Ort, Kurier mit Foto, Auto und Kennzeichen */
import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { open, login, btn, watchErrors } from './helpers.ts';
import { go, seen, setup, shot } from './abholung.ts';

/** Stand des Auftrags direkt in der Demo-Datenbank setzen */
const set = (page: Page, sql: string) => page.evaluate(q => { (globalThis as any).__BM_DB.run(q); }, sql);

test('Verfolgen: am Abholort, unterwegs, angekommen mit Code, Sicherheit und Nachricht', async ({ page }) => {
  const errors = watchErrors(page);
  if (process.env.ABHOL_BILDER) await page.addInitScript({ content: readFileSync(new URL('../../../demo/vorfuehr-karte.js', import.meta.url), 'utf8') }); // nur für Bilder: Karte ohne Netz
  await open(page); const a = await setup(page);
  await login(page, a.customer); await go(page, `/customer/order/${a.id}`);
  await seen(page, 'Rafi ist am Abholort').click();
  await expect(seen(page, 'Dein Gegenstand wird gerade abgeholt.')).toBeVisible(); await expect(seen(page, /^Heidelberger Straße 12$/)).toBeVisible();
  await expect(seen(page, /^DA.RF.18$/)).toBeVisible(); await expect(seen(page, 'Neu bei BringMove')).toBeVisible(); await shot(page, 'k1-abholort');

  await set(page, `UPDATE orders SET status = 'in_transit', pickup_at = ${Date.now()} WHERE id = '${a.id}'`);
  await expect(seen(page, /^Rafi kommt in ca\. \d+ Min\.$/)).toBeVisible({ timeout: 25_000 }); await expect(seen(page, 'Rheinstraße 5')).toBeVisible();
  await expect(seen(page, /Kein Live-Standort für diesen Auftrag/)).toBeVisible(); await expect(page.getByText('Top bewertet')).toHaveCount(0); await shot(page, 'k2-unterwegs');

  await set(page, `UPDATE orders SET status = 'at_dropoff', at_dropoff_at = ${Date.now()} WHERE id = '${a.id}'`);
  await expect(seen(page, 'Rafi ist angekommen')).toBeVisible({ timeout: 25_000 }); await shot(page, 'k3-angekommen');
  await btn(page, 'Sicherheit').click(); await expect(btn(page, 'Notruf 112 anrufen')).toBeVisible(); await expect(seen(page, /Vergleiche Name und Kennzeichen/)).toBeVisible(); await shot(page, 'k4-sicherheit');
  await btn(page, 'Schließen').click(); await expect(page.getByRole('button', { name: 'Notruf 112 anrufen' })).toHaveCount(0);
  await btn(page, 'Mehr zum Kurier').click(); await expect(btn(page, 'Bewertungen ansehen')).toBeVisible(); await btn(page, 'Schließen').click(); await expect(page.getByRole('button', { name: 'Bewertungen ansehen' })).toHaveCount(0);
  await btn(page, 'Nachricht').click(); await expect(page).toHaveURL(/\/chat\//); await page.goBack();
  await btn(page, 'Übergabe-Code anzeigen').click(); await expect(page).toHaveURL(/\/customer\/code\//);
  expect(errors).toEqual([]);
});

/* Abholung bestätigen (Meldung des Eigentümers 25.12.2026): Code und Fotos bleiben stehen, wenn das Handy die Seite neu lädt.
 * Dazu: Kunde schickt den Abholcode in den Chat, beide schreiben frei. */
import { test, expect } from '@playwright/test';
import { open, login, btn, fill, watchErrors, withPhoto } from './helpers.ts';
import { go, reload, seen, setup, shot, toPickup } from './abholung.ts';

test('Seite lädt während der Abholung neu: Code und Foto sind noch da', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page); const a = await setup(page);
  await login(page, a.driver); await toPickup(page, a.id);
  await page.getByLabel(/Code/).filter({ visible: true }).last().fill(a.code);
  await withPhoto(page, () => btn(page, 'Foto Gegenstand gesamt').click());
  await expect(page.getByText('Foto aufnehmen').filter({ visible: true })).toHaveCount(1);
  await reload(page, a.id);
  await expect(page.getByText('Foto aufnehmen').filter({ visible: true })).toHaveCount(1);
  await expect(page.getByText('Mach noch beide Fotos.').filter({ visible: true })).toBeVisible(); // der Code fehlt also nicht mehr
  // Kamera-App offen, Seite wird beendet: beim Zurückkommen steht, dass das Foto fehlt
  const chooser = page.waitForEvent('filechooser'); await btn(page, 'Foto Zustand / Details').click(); await chooser;
  await reload(page, a.id);
  await expect(seen(page, 'Das letzte Foto ist nicht angekommen.')).toBeVisible();
  await withPhoto(page, () => btn(page, 'Foto Zustand / Details').click());
  await btn(page, 'Abholung bestätigen').click();
  await expect(seen(page, /Abholung bestätigt/)).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('bringmove.handover')))).toEqual([]);
  expect(errors).toEqual([]);
});

test('Falscher Code leert nur den Code, die Fotos bleiben', async ({ page }) => {
  await open(page); const a = await setup(page);
  await login(page, a.driver); await toPickup(page, a.id);
  await page.getByLabel(/Code/).filter({ visible: true }).last().fill(a.code === '123456' ? '654321' : '123456');
  for (const n of ['Foto Gegenstand gesamt', 'Foto Zustand / Details']) await withPhoto(page, () => btn(page, n).click());
  await btn(page, 'Abholung bestätigen').click();
  await expect(seen(page, /Der Code stimmt nicht/)).toBeVisible();
  await expect(page.getByText('Foto aufnehmen').filter({ visible: true })).toHaveCount(0);
  await expect(seen(page, 'Gib den 6-stelligen Code ein.')).toBeVisible();
});

test('Kunde schickt den Abholcode in den Chat, der Kurier übernimmt ihn; beide schreiben frei', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page); const a = await setup(page);
  await login(page, a.customer); await expect(btn(page, 'Code ansehen und schicken')).toBeVisible();
  await btn(page, 'Code ansehen und schicken').click();
  await btn(page, 'Code an Rafi schicken').scrollIntoViewIfNeeded(); await shot(page, '1-kunde-code');
  await btn(page, 'Code an Rafi schicken').click(); await shot(page, '2-nachfrage');
  await btn(page, 'Ja, in den Chat schicken').click();
  await expect(seen(page, 'Rafi hat den Code im Chat bekommen.')).toBeVisible();
  await btn(page, 'Chat öffnen').click();
  await expect(seen(page, `Abholcode: ${a.code}`)).toBeVisible();
  await fill(page, 'Nachricht schreiben', 'Der Verkäufer wartet im Hof.'); await btn(page, 'Senden').click();
  await expect(seen(page, 'Der Verkäufer wartet im Hof.')).toBeVisible(); await shot(page, '3-chat');
  await fill(page, 'Nachricht schreiben', 'Lass uns das ohne die App regeln'); await btn(page, 'Senden').click();
  await expect(seen(page, /Nicht gesendet/)).toBeVisible();
  await page.waitForTimeout(600); // die Demo speichert erst 250 ms nach der letzten Aktion, sonst fehlt die Nachricht nach dem Neuladen
  await page.evaluate(() => localStorage.removeItem('bringmove.token')); await page.goto('/');
  await login(page, a.driver);
  // Im Chat: Code kopieren oder antippen, dann ist er schon eingetragen
  await expect(page.getByText('Abholung bestätigen').first()).toBeVisible();
  await go(page, `/chat/${encodeURIComponent(`order:${a.id}`)}`);
  await expect(btn(page, 'Abholcode kopieren')).toBeVisible(); await shot(page, '4-kurier-chat');
  await btn(page, 'Code eintragen').click();
  await expect(seen(page, /Der Code aus dem Chat ist eingetragen/)).toBeVisible();
  await expect(page.getByLabel(/6-stelliger Code/).filter({ visible: true }).last()).toHaveValue(a.code);
  await expect(page.getByLabel(/6-stelliger Code/).filter({ visible: true }).last()).toHaveCSS('outline-style', 'none'); await shot(page, '5-eingetragen');
  // Der andere Weg über „Lieferfahrt“ bleibt
  await page.getByLabel(/6-stelliger Code/).filter({ visible: true }).last().fill('');
  await expect(seen(page, 'Mona hat dir den Code geschickt')).toBeVisible(); await shot(page, '4-kurier-code');
  await btn(page, 'Code übernehmen').click();
  await expect(seen(page, 'Mach noch beide Fotos.')).toBeVisible();
  await expect(btn(page, 'Code übernehmen')).toHaveCount(0);
  expect(errors).toEqual([]);
});

/* Nachrichten und Benachrichtigungen: Ton bei Neuem, Zähler nicht doppelt, Tagesüberschrift, kein doppeltes Senden, Ton abschaltbar */
import { expect, test, type Page } from '@playwright/test';
import { back, btn, email, open, register, verifyCustomer, watchErrors } from './helpers';

/** Zählt die Töne, statt sie abzuspielen */
const fakeAudio = (page: Page) => page.addInitScript(() => {
  (window as any).__tones = 0;
  const param = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  (window as any).AudioContext = class { state = 'suspended'; currentTime = 0; destination = {}; async resume() { this.state = 'running'; } createGain() { return { gain: param, connect() {} }; } createOscillator() { return { frequency: param, connect() {}, stop() {}, start() { (window as any).__tones++; } }; } };
});
const tones = (page: Page) => page.evaluate(() => (window as any).__tones as number);
/** Antwort des Supports nachstellen (nur Demo-Datenbank im Browser) */
const supportWrites = (page: Page, body: string, at = Date.now()) => page.evaluate(([text, t]) => {
  const db = (globalThis as any).__BM_DB, id = 'x' + Math.random().toString(36).slice(2);
  const sel = `SELECT '${id}', `;
  db.run(`INSERT INTO messages (id, thread, sender_id, body, system, created_at) ${sel} 'support:' || id, NULL, ?, 0, ? FROM users WHERE role = 'customer' ORDER BY created_at DESC LIMIT 1`, [text, t]);
  db.run(`INSERT INTO notifications (id, user_id, type, title, body, data, important, created_at) ${sel} id, 'message', 'BringMove Support', ?, '{"link":{"screen":"chat","params":{"thread":"support:' || id || '"}}}', 0, ? FROM users WHERE role = 'customer' ORDER BY created_at DESC LIMIT 1`, [text, t]);
}, [body, at] as const);

test('Neue Nachricht: Ton, ein Zähler, Chat mit Tagen, kein doppeltes Senden, Ton ausschalten', async ({ page }) => {
  const errors = watchErrors(page);
  await fakeAudio(page);
  await open(page);
  await register(page, 'customer', { first: 'Nele', last: 'Nachricht', email: email('nachricht') });
  await verifyCustomer(page);
  await page.waitForTimeout(500);
  const before = await tones(page);

  await supportWrites(page, 'Hallo von gestern', Date.now() - 86400_000);
  await supportWrites(page, 'Hallo Nele, wie können wir helfen?');
  await expect.poll(() => tones(page), { timeout: 20_000 }).toBeGreaterThan(before);
  // Zählt nur bei „Nachrichten“, die Glocke bleibt leer
  await expect(page.getByRole('button', { name: 'Benachrichtigungen öffnen', exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByText('Nachrichten', { exact: true }).filter({ visible: true }).last().click();
  // Begrüßung des Supports + zwei neue
  await expect(page.getByLabel('3 ungelesen').filter({ visible: true })).toBeVisible();
  await btn(page, /^BringMove Support/).click();
  await expect(page.getByText('Gestern', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Heute', { exact: true }).filter({ visible: true })).toBeVisible();

  // Zweimal schnell tippen → eine Nachricht; mehrzeilig mit Umschalt+Eingabe
  const box = page.getByLabel('Nachricht schreiben').filter({ visible: true }).last();
  await box.fill('Erste Zeile'); await box.press('Shift+Enter'); await box.pressSequentially('zweite Zeile');
  await expect(box).toHaveValue('Erste Zeile\nzweite Zeile');
  await btn(page, 'Senden').evaluate((el: HTMLElement) => { el.click(); el.click(); });
  await expect(box).toHaveValue('');
  await page.waitForTimeout(3500);
  await expect(page.getByText(/^Erste Zeile\s+zweite Zeile$/).filter({ visible: true })).toHaveCount(1);
  await box.fill('Mit Eingabe gesendet'); await box.press('Enter');
  await expect(box).toHaveValue('');
  await expect(page.getByText('Mit Eingabe gesendet').filter({ visible: true })).toHaveCount(1);

  // Neue Nachricht im offenen Chat klingelt auch
  const open1 = await tones(page);
  await supportWrites(page, 'Gern geschehen!');
  await expect.poll(() => tones(page), { timeout: 10_000 }).toBeGreaterThan(open1);
  await back(page);

  // Chat steht nicht noch einmal unter den Benachrichtigungen
  await page.getByRole('button', { name: /^Benachrichtigungen öffnen/ }).filter({ visible: true }).last().click();
  await expect(page.getByText('Keine Benachrichtigungen').filter({ visible: true })).toBeVisible();
  await back(page);

  // Ton ausschalten → bleibt still, Einschalten spielt ihn vor
  await page.getByText('Profil', { exact: true }).filter({ visible: true }).last().click();
  await btn(page, 'Benachrichtigungen einstellen').click();
  const sound = page.getByRole('switch', { name: 'Ton in der App' }).filter({ visible: true });
  await sound.click();
  await expect(sound).not.toBeChecked();
  const off = await tones(page);
  await supportWrites(page, 'Noch etwas');
  await page.waitForTimeout(10_000);
  expect(await tones(page)).toBe(off);
  await sound.click();
  await expect.poll(() => tones(page)).toBeGreaterThan(off);
  expect(errors).toEqual([]);
});

test('Postfach: Chat und Benachrichtigungen löschen', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { contact: false });
  await register(page, 'customer', { first: 'Lara', last: 'Leer', email: email('leer'), phone: '0151 22223333' });
  await page.getByRole('tab', { name: /^Nachrichten/ }).filter({ visible: true }).last().click();
  await expect(page.getByText(/^Willkommen bei BringMove!/).filter({ visible: true })).toBeVisible();
  await btn(page, 'Chat löschen: BringMove Support').click();
  await expect(page.getByText('Chat löschen?').filter({ visible: true })).toBeVisible(); await btn(page, 'Abbrechen').click(); // Abbrechen löscht nichts
  await btn(page, 'Chat löschen: BringMove Support').click(); await btn(page, /^Chat löschen$/).click();
  await expect(page.getByText(/^Willkommen bei BringMove!/).filter({ visible: true })).toHaveCount(0); await expect(page.getByText('Fragen? Schreib uns.').filter({ visible: true })).toBeVisible();
  await supportWrites(page, 'Neue Antwort vom Team'); await expect(page.getByText('Neue Antwort vom Team').filter({ visible: true }).last()).toBeVisible();
  await btn(page, /^BringMove Support/).click(); await expect(page.getByText(/^Willkommen bei BringMove!/).filter({ visible: true })).toHaveCount(0); await back(page);
  // Benachrichtigungen: eine, dann alle
  await page.evaluate(() => { const db = (globalThis as any).__BM_DB; for (const t of ['Erste Meldung', 'Zweite Meldung', 'Dritte Meldung']) db.run("INSERT INTO notifications (id, user_id, type, title, body, data, important, created_at) SELECT ?, id, 'hint', ?, 'Text', '{}', 0, ? FROM users WHERE role = 'customer' ORDER BY created_at DESC LIMIT 1", ['n' + t, t, Date.now()]); });
  await page.getByRole('button', { name: /^Benachrichtigungen öffnen/ }).filter({ visible: true }).last().click();
  await btn(page, 'Löschen: Erste Meldung').click(); await expect(page.getByText('Erste Meldung').filter({ visible: true })).toHaveCount(0); await expect(page.getByText('Zweite Meldung').filter({ visible: true }).last()).toBeVisible();
  await btn(page, 'Alle löschen').click(); await expect(page.getByText('Alle Benachrichtigungen löschen?').filter({ visible: true })).toBeVisible(); await btn(page, 'Alle löschen').click();
  await expect(page.getByText('Keine Benachrichtigungen').filter({ visible: true }).last()).toBeVisible(); expect(errors).toEqual([]);
});

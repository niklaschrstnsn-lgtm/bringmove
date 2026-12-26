/* Nachrichten und Benachrichtigungen: Ton bei Neuem, Zähler nicht doppelt, Tagesüberschrift, kein doppeltes Senden, Ton abschaltbar */
import { expect, test, type Page } from '@playwright/test';
import { back, btn, email, open, register, verifyCustomer, watchErrors, account } from './helpers';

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
  await account(page);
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
  await expect(page.getByText('Angeheftet').filter({ visible: true })).toBeVisible(); await btn(page, 'Verlauf leeren: BringMove Support').click();
  await expect(page.getByText('Verlauf leeren?').filter({ visible: true })).toBeVisible(); await btn(page, 'Abbrechen').click(); // Abbrechen löscht nichts
  await btn(page, 'Verlauf leeren: BringMove Support').click(); await btn(page, /^Verlauf leeren$/).click();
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

const SHOTS = process.env.POSTFACH_BILDER, shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
if (SHOTS) test.use({ deviceScaleFactor: 2 });
/** Mit dem Finger wischen (echte Berührung über den Browser) */
async function swipe(page: Page, text: string, dx: number, dy = 0) {
  const box = (await page.getByText(text, { exact: true }).filter({ visible: true }).last().boundingBox())!, x = 330, y = box.y + box.height / 2, cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 12, y: y + dy * i / 12 }] }); await page.waitForTimeout(12); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(450);
}
const hints = (page: Page, titles: string[]) => page.evaluate(list => { const db = (globalThis as any).__BM_DB; list.forEach((t, i) => db.run("INSERT INTO notifications (id, user_id, type, title, body, data, important, created_at) SELECT ?, id, 'hint', ?, 'Kurzer Text', '{}', 0, ? FROM users WHERE role = 'customer' ORDER BY created_at DESC LIMIT 1", ['n' + t, t, Date.now() - i])); }, titles);
/** Marktplatz-Chats des neuesten Kunden, direkt in der Demo-Datenbank */
const chats = (page: Page, titles: string[]) => page.evaluate(list => {
  const db = (globalThis as any).__BM_DB, t = Date.now(), who = "FROM users WHERE role = 'customer' ORDER BY created_at DESC LIMIT 1";
  db.run(`INSERT INTO users (id, role, email, password_hash, first_name, last_name, created_at) VALUES ('u_vera', 'driver', 'vera@e2e.test', 'x', 'Vera', 'Verkauf', ${t})`); // Verkäuferin
  list.forEach((x, i) => {
    db.run(`INSERT INTO items (id, seller_id, category, title, description, condition, price_cents, price_type, zip, size, status, bringmove, created_at, updated_at, published_at, expires_at, search_text) SELECT 'ic${i}', 'u_vera', 'moebel', ?, 'Gut erhalten.', 'good', 900, 'fixed', '64285', 'M', 'active', 1, ${t}, ${t}, ${t}, ${t + 9e9}, 'x' ${who}`, [x]);
    db.run(`INSERT INTO item_threads (thread, item_id, buyer_id, seller_id, created_at, last_at) SELECT 'item:ic${i}:' || id, 'ic${i}', id, 'u_vera', ${t}, ${t - 10 - i} ${who}`);
    db.run(`INSERT INTO messages (id, thread, sender_id, body, system, created_at) SELECT 'mc${i}', 'item:ic${i}:' || id, 'u_vera', 'Noch da?', 0, ${t - 10 - i} ${who}`);
  });
}, titles);

test('Postfach: wischen zum Löschen, mehrere auswählen', async ({ page }) => {
  const errors = watchErrors(page), see = (t: string) => expect(page.getByText(t, { exact: true }).filter({ visible: true }).last()).toBeVisible(), gone = (t: string) => expect(page.getByText(t, { exact: true }).filter({ visible: true })).toHaveCount(0);
  await open(page, { contact: false });
  await register(page, 'customer', { first: 'Wanda', last: 'Wisch', email: email('wisch'), phone: '0151 22224444' });
  await hints(page, ['Meldung A', 'Meldung B', 'Meldung C', 'Meldung D', 'Meldung E']);
  await page.getByRole('button', { name: /^Benachrichtigungen öffnen/ }).filter({ visible: true }).last().click(); await see('Meldung A');
  // Kurz wischen zeigt „Löschen“, öffnet die Meldung nicht; Tipp auf die Zeile schließt wieder; senkrecht passiert nichts
  await swipe(page, 'Meldung A', -110); await expect(btn(page, /^Löschen$/)).toBeVisible(); await see('Meldung A'); await shot(page, 'wischen');
  await page.getByText('Meldung A', { exact: true }).filter({ visible: true }).last().click(); await expect(page.getByRole('button', { name: 'Löschen', exact: true }).filter({ visible: true })).toHaveCount(0); await see('Meldung A');
  await swipe(page, 'Meldung A', -8, -60); await expect(page.getByRole('button', { name: 'Löschen', exact: true }).filter({ visible: true })).toHaveCount(0);
  await swipe(page, 'Meldung A', -110); await btn(page, /^Löschen$/).click(); await gone('Meldung A'); await see('Meldung B');
  // Ganz durchwischen löscht sofort
  await swipe(page, 'Meldung B', -300); await gone('Meldung B'); await see('Meldung C');
  // Mehrere auswählen
  await btn(page, 'Auswählen').click(); await expect(btn(page, 'Nichts ausgewählt')).toBeDisabled();
  const pick = (t: string) => page.getByRole('checkbox', { name: `Auswählen: ${t}` }).filter({ visible: true });
  await pick('Meldung C').click(); await expect(pick('Meldung C')).toBeChecked(); await pick('Meldung D').click(); await shot(page, 'auswahl');
  await btn(page, '2 Meldungen löschen').click(); await see('2 Meldungen löschen?'); await btn(page, 'Ja, löschen').click();
  await gone('Meldung C'); await gone('Meldung D'); await see('Meldung E'); await expect(btn(page, 'Auswählen')).toBeVisible();
  await back(page);
  // Support ist angeheftet: steht oben, lässt sich nicht wegwischen
  await chats(page, ['Lampe', 'Regal', 'Tisch']);
  await page.getByRole('tab', { name: /^Nachrichten/ }).filter({ visible: true }).last().click(); await see('Marktplatz: Lampe'); await shot(page, 'angeheftet');
  const top = async (t: string) => (await page.getByText(t, { exact: true }).filter({ visible: true }).last().boundingBox())!.y;
  expect(await top('BringMove Support')).toBeLessThan(await top('Marktplatz: Lampe'));
  const del = page.getByRole('button', { name: 'Löschen', exact: true }).filter({ visible: true });
  await swipe(page, 'BringMove Support', -300); await expect(del).toHaveCount(0); await see('BringMove Support');
  // Chats: wischen und „Löschen“ (nie nur durch Wischen), danach über die Auswahl
  await swipe(page, 'Marktplatz: Lampe', -300); await expect(del).toBeVisible(); await see('Marktplatz: Lampe');
  await del.click(); await gone('Marktplatz: Lampe'); await expect(del).toHaveCount(0);
  await btn(page, 'Auswählen').click(); await btn(page, 'Alle auswählen').click(); await expect(page.getByRole('checkbox', { name: 'Auswählen: BringMove Support' }).filter({ visible: true })).toBeDisabled(); await shot(page, 'chats');
  await btn(page, '2 Chats löschen').click(); await btn(page, 'Ja, löschen').click();
  await gone('Marktplatz: Regal'); await gone('Marktplatz: Tisch'); await see('BringMove Support'); await see('Angeheftet'); expect(errors).toEqual([]);
});

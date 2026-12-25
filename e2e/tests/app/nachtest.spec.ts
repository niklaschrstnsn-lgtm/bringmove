/* Nachtest vom 25.12.2026: Anfrage in der einfachen Ansicht bis zur Buchung, Abholcode, schmale Handys, Fehlertexte bei der Registrierung, Kennzeichen */
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { open, register, verifyCustomer, onboardDriver, email, watchErrors, btn, back, fill, consentWithdrawal, PASSWORD, PHOTO } from './helpers';

const seen = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true });
const shot = async (page: Page, name: string) => { if (process.env.SENIOR_BILDER) { await page.waitForTimeout(1200); await page.screenshot({ path: `${process.env.SENIOR_BILDER}/${name}.png` }); } };
const DU = /(^|[^A-Za-zÄÖÜäöüß])(du|dir|dich|dein(e|en|em|er|es)?|kannst|bekommst|siehst|Verkäufers?|Kleinanzeigen)(?![A-Za-zÄÖÜäöüß])/i;
/** Kein „du“, kein „Verkäufer“ auf der sichtbaren Seite (Demo-Hinweise zählen nicht) */
async function formal(page: Page, where: string) {
  await page.waitForTimeout(500);
  const text = await page.evaluate(() => { const out: string[] = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const el = n.parentElement!; if (!['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName) && el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && n.textContent!.trim()) out.push(n.textContent!.trim()); } return out; });
  expect(text.filter(t => DU.test(t) && !/Entwicklungsmodus/.test(t)), where).toEqual([]);
}
/** Kurier in der Demo: geprüft, online, gibt ein Angebot für die neueste Anfrage ab */
async function driverOffers(page: Page, title: string) {
  const photo = 'data:image/jpeg;base64,' + readFileSync(PHOTO).toString('base64');
  await page.evaluate(async ({ photo, PASSWORD, title }) => {
    const demo = (globalThis as any).BringMoveDemo; await demo.ready;
    const R = async (m: string, u: string, token?: string, body?: any) => { const r = await demo.request(m, '/api' + u, token ? { Authorization: 'Bearer ' + token } : {}, body); if (r.status >= 300) throw new Error(`${m} ${u} → ${r.status} ${JSON.stringify(r.body)}`); return r.body; };
    const tag = String(Date.now()).slice(-6), mail = `dana${tag}@e2e.test`;
    const { token } = await R('POST', '/auth/register', undefined, { role: 'driver', firstName: 'Dana', lastName: 'Kurier', email: mail, password: PASSWORD, acceptTerms: true, phone: `0151 6${tag}1` });
    await R('POST', '/me/phone/verify', token, { code: (await R('POST', '/me/phone/send-code', token, {})).devCode });
    await R('POST', '/auth/email/verify', undefined, { token: (await R('POST', '/me/email/send-verification', token, {})).devToken });
    const up = async () => (await R('POST', '/uploads', token, { __file: photo, mime: 'image/jpeg' })).id;
    await R('POST', '/driver/onboarding', token, { trade: 'registered', tradePhotoId: await up(), insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Dana', lastName: 'Kurier', birthDate: '12.03.1994',
      vehicleType: 'Kombi', vehiclePlate: 'DA-NT 25', idPhotoIds: [await up(), await up()], licensePhotoIds: [await up(), await up()], selfiePhotoId: await up() });
    await R('POST', '/driver/online', token, { online: true });
    const o = (await R('GET', '/driver/market', token)).find((x: any) => x.title === title);
    await R('POST', `/orders/${o.id}/offer`, token, { price: 30 });
  }, { photo, PASSWORD, title });
}

test('Einfache Ansicht: Anfrage mit einer Frage pro Seite, Angebot, Buchung und Abholcode, überall „Sie“', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Hanna', last: 'Senior', email: email('hanna') }, { easy: true });
  await verifyCustomer(page);
  await expect(seen(page, 'Guten Tag!').last()).toBeVisible();
  await btn(page, 'Transport & Montage').click();
  const next = () => btn(page, 'Weiter').click(), ask = (t: string | RegExp) => expect(page.getByRole('heading', { name: t }).filter({ visible: true }).last()).toBeVisible();
  await ask('Was soll transportiert werden?');
  await page.getByPlaceholder('Zum Beispiel: Sofa, Schrank').filter({ visible: true }).last().fill('Kommode'); await next();
  await ask('Wie groß ist es?'); await page.getByRole('radio', { name: /^Mittel/ }).filter({ visible: true }).last().click(); await formal(page, 'Größe'); await shot(page, '21-groesse'); await next();
  await ask('Soll etwas abgebaut oder aufgebaut werden?'); await next();
  await ask('Wo soll es abgeholt werden?'); await next();
  await expect(seen(page, 'Bitte geben Sie Straße und Hausnummer an.').last()).toBeVisible();
  await fill(page, 'Straße und Hausnummer', 'Heidelberger Straße 12'); await fill(page, 'Postleitzahl', '64285'); await formal(page, 'Abholort'); await shot(page, '22-abholort'); await next();
  await ask('Wer ist dort vor Ort?'); await next();
  await expect(seen(page, /Keine Handynummer/).first()).toBeVisible();
  await page.getByRole('checkbox', { name: 'Keine Handynummer' }).filter({ visible: true }).click(); await formal(page, 'Person'); await shot(page, '23-person'); await next();
  // Zurück führt genau eine Frage zurück, die Angaben bleiben
  await ask('Wohin soll es gebracht werden?'); await back(page); await ask('Wer ist dort vor Ort?'); await next();
  await fill(page, 'Straße und Hausnummer', 'Rheinstraße 5'); await fill(page, 'Postleitzahl', '64283'); await next();
  await ask('Braucht der Kurier Hilfe beim Tragen?'); await page.getByRole('radio', { name: 'Ja, ein Helfer' }).filter({ visible: true }).last().click(); await next();
  await ask('Wann soll es sein?'); await page.getByRole('button', { name: /^Uhrzeit:/ }).filter({ visible: true }).last().click(); await btn(page, '14:00 – 16:00 Uhr').click(); await shot(page, '24-wann'); await next();
  await ask('Ist alles richtig?');
  await expect(seen(page, /^Richtwert: etwa /).last()).toBeVisible();
  await expect(seen(page, 'Heidelberger Straße 12, 64285 Darmstadt-Bessungen').last()).toBeVisible();
  await formal(page, 'Übersicht'); await shot(page, '25-uebersicht');
  // Ändern führt zu genau dieser Frage und wieder zurück
  await btn(page, /^Hinweis für den Kurier/).click(); await page.getByPlaceholder('Ihr Hinweis').filter({ visible: true }).last().fill('Bitte zweimal klingeln'); await btn(page, 'Übernehmen').click();
  await expect(seen(page, 'Bitte zweimal klingeln').last()).toBeVisible();
  await btn(page, 'Anfrage abschicken').click();
  await expect(seen(page, /erfolgreich erstellt!$/).last()).toBeVisible();
  await formal(page, 'Erfolgsseite'); await shot(page, '26-erfolg');
  await driverOffers(page, 'Kommode');
  await btn(page, 'Zur Übersicht').click();
  await seen(page, 'Angebote vergleichen').first().click();
  await expect(btn(page, 'Angebot wählen')).toBeVisible(); await formal(page, 'Angebote'); await shot(page, '27-angebote');
  await btn(page, 'Angebot wählen').click();
  await expect(seen(page, 'Buchung abschließen').last()).toBeVisible(); await formal(page, 'Buchung'); await shot(page, '28-buchung');
  await consentWithdrawal(page);
  await btn(page, 'Zahlungspflichtig buchen').click();
  // Abholcode als Aufgabe, ohne dass eine Meldung unten denselben Text wiederholt
  await expect(seen(page, /^Geben Sie diesen Code der Person, bei der abgeholt wird\./).last()).toBeVisible();
  await page.waitForTimeout(6500); // die Meldung käme mit der nächsten Abfrage
  await expect(seen(page, /Ihren Abholcode für/)).toHaveCount(0);
  await formal(page, 'Auftrag'); await shot(page, '29-auftrag');
  await btn(page, 'Schon weitergegeben').click();
  await formal(page, 'Auftrag danach');
  for (const path of ['/customer/profile', '/customer/orders', '/customer/messages', '/notifications', '/help', '/help/kontakt', '/help/faq', '/help/kunde', '/settings', '/security', '/privacy', '/customer/alltag', '/customer/discover']) {
    await page.evaluate(p => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
    await page.waitForTimeout(700); await formal(page, path); await shot(page, '30' + path.replaceAll('/', '-'));
  }
  expect(errors).toEqual([]);
});

test('Einfache Ansicht: Support-Chat mit „Sie“, Begrüßung und Antworten des Assistenten', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Hilde', last: 'Senior', email: email('hilde') }, { easy: true });
  await verifyCustomer(page);
  await expect(seen(page, 'Guten Tag!').last()).toBeVisible();
  await page.evaluate(() => { history.pushState(null, '', '/help/kontakt'); dispatchEvent(new PopStateEvent('popstate')); });
  await btn(page, /^Support-Chat/).click();
  await expect(seen(page, /^Willkommen bei BringMove!/).last()).toBeVisible();
  const box = page.getByPlaceholder('Nachricht schreiben …').filter({ visible: true });
  for (const said of ['Ich bekomme keine Angebote', 'Wie bezahle ich?', 'Ich möchte stornieren']) { await box.fill(said); await page.keyboard.press('Enter'); await expect(seen(page, said).last()).toBeVisible(); await formal(page, said); }
  await expect(seen(page, 'BringMove-Assistent')).toHaveCount(3);
  await shot(page, '31-support');
  await btn(page, 'Mit einem Mitarbeiter sprechen').click();
  await expect(seen(page, /Ein Mitarbeiter antwortet Ihnen hier im Chat/).last()).toBeVisible(); await formal(page, 'Übergabe');
  expect(errors).toEqual([]);
});

test('Nach der Buchung in der normalen Ansicht: Abholcode steht als Aufgabe da, keine Meldung darüber', async ({ page }) => {
  const errors = watchErrors(page), mail = email('meldung');
  await open(page);
  await register(page, 'customer', { first: 'Kim', last: 'Meldung', email: mail });
  await verifyCustomer(page);
  await page.evaluate(async ({ PASSWORD, mail }) => {
    const demo = (globalThis as any).BringMoveDemo, R = async (m: string, u: string, token?: string, body?: any) => { const r = await demo.request(m, '/api' + u, token ? { Authorization: 'Bearer ' + token } : {}, body); if (r.status >= 300) throw new Error(JSON.stringify(r.body)); return r.body; };
    const { token } = await R('POST', '/auth/login', undefined, { email: mail, password: PASSWORD }), meta = await R('GET', '/meta');
    await R('POST', '/orders', token, { title: 'Regal', category: 'Möbel', size: 'M', pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }), slot: meta.slots[3] });
  }, { PASSWORD, mail });
  await driverOffers(page, 'Regal');
  await page.waitForTimeout(800); await page.reload();
  await seen(page, 'Angebote vergleichen').first().click();
  await btn(page, 'Angebot wählen').click(); await consentWithdrawal(page); await btn(page, 'Zahlungspflichtig buchen').click();
  await expect(seen(page, 'Abholcode an den Verkäufer schicken').last()).toBeVisible();
  await page.waitForTimeout(6500);
  await expect(seen(page, 'Abholcode an den Verkäufer weitergeben')).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const width of [320, 360, 390]) test(`Registrierung ${width} px: Fehlertexte liegen frei`, async ({ page }) => {
  await page.setViewportSize({ width, height: 740 });
  await open(page);
  await btn(page, 'Konto erstellen').click();
  await fill(page, 'Vorname', 'Nina'); await fill(page, 'Nachname', '123'); await fill(page, 'E-Mail-Adresse', 'keine-mail'); await fill(page, 'Telefonnummer', '12'); await fill(page, 'Passwort', 'kurz');
  await btn(page, 'Jetzt registrieren').click();
  await expect(seen(page, /^Bitte gib eine gültige Handynummer ein/).first()).toBeVisible();
  const boxes = await page.locator('[data-testid^="feld-"]:visible').evaluateAll(els => els.map(el => { const r = document.createRange(); r.selectNodeContents(el); const box = el.getBoundingClientRect();
    return { name: el.getAttribute('data-testid'), top: box.top, bottom: box.bottom, left: box.left, content: Math.max(...[...el.querySelectorAll('*')].map(c => c.getBoundingClientRect().bottom)) }; }));
  expect(boxes.length).toBeGreaterThanOrEqual(6);
  for (const [i, b] of boxes.entries()) {
    expect(b.content, `${b.name}: Inhalt ragt aus dem Feld`).toBeLessThanOrEqual(b.bottom + 0.5);
    const below = boxes.slice(i + 1).find(x => x.top > b.top + 5);
    if (below) expect(b.content, `${b.name} wird von ${below.name} verdeckt`).toBeLessThanOrEqual(below.top + 0.5);
  }
  if (process.env.SENIOR_BILDER) await page.waitForTimeout(3500);
  await seen(page, /^Bitte gib eine gültige Handynummer ein/).first().scrollIntoViewIfNeeded(); await shot(page, `40-registrierung-${width}`);
});

/** Zeilen eines sichtbaren Textes und sein Rechteck */
const lines = (page: Page, text: string, scope = 'body') => page.locator(scope).filter({ visible: true }).last().evaluate((root, text) => {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.textContent!.trim() === text && n.parentElement!.checkVisibility()) { const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(), el = n.parentElement!;
    if (b.width) return { rows: r.getClientRects().length, left: b.left, right: b.right, cut: el.scrollWidth > el.clientWidth + 1 }; }
  return null;
}, text);

for (const easy of [true, false]) test(`320 px ${easy ? 'einfache' : 'normale'} Ansicht: Leiste, Schritt-Namen und Kacheln passen`, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await register(page, 'customer', { first: 'Nora', last: 'Schmal', email: email('schmal') }, { easy });
  await verifyCustomer(page);
  await page.waitForTimeout(1000);
  const row = async (names: string[], what: string) => { let last = -1; for (const n of names) { const l = await lines(page, n); expect(l, `${what}: ${n}`).not.toBeNull(); expect(l!.rows, `${n} bricht um`).toBe(1); expect(l!.cut, `${n} abgeschnitten`).toBe(false); expect(l!.left, `${n} überlappt`).toBeGreaterThan(last); expect(l!.right).toBeLessThanOrEqual(320); last = l!.right; } };
  await row(easy ? ['Start', 'Entdecken', 'Nachrichten', 'Aufträge'] : ['Start', 'Community', 'Nachrichten', 'Profil'], 'Leiste');
  await shot(page, `41-start-320-${easy}`);
  await page.evaluate(() => { history.pushState(null, '', '/customer/request?art=moebel'); dispatchEvent(new PopStateEvent('popstate')); });
  await expect(seen(page, 'Schritt 1 von 4').last()).toBeVisible();
  await row(['Gegenstand', 'Abholung', 'Lieferung', 'Übersicht'], 'Schritte');
  for (const name of ['Kommode', 'Schrank', 'Sofa', 'Tisch']) { const l = await lines(page, name); if (name === 'Kommode') expect(l).not.toBeNull(); if (l) expect(l.rows, `${name} bricht mitten im Wort um`).toBe(1); }
  await shot(page, `42-anfrage-320-${easy}`);
});

test('Große Ansicht aus dem Menü einschalten und vom Start wieder zurück', async ({ page }) => {
  await open(page);
  await register(page, 'customer', { first: 'Mia', last: 'Menue', email: email('menue') });
  await verifyCustomer(page);
  await btn(page, 'Menü öffnen').click(); await btn(page, 'Große, einfache Ansicht').click();
  await btn(page, 'Einfache Ansicht einschalten').click();
  await expect(seen(page, 'Guten Tag!').last()).toBeVisible();
  await btn(page, 'Zur normalen Ansicht wechseln').click(); await btn(page, 'Normale Ansicht einschalten').click();
  await expect(page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last()).toBeVisible();
});

test('Kurierkonto mit ungültigem Kennzeichen wird zur Korrektur aufgefordert', async ({ page }) => {
  const errors = watchErrors(page), mail = email('kennzeichen');
  await open(page);
  await register(page, 'driver', { first: 'Udo', last: 'Kurier', email: mail });
  await onboardDriver(page);
  await expect(seen(page, 'Bitte prüfe dein Kennzeichen')).toHaveCount(0);
  // Altes Konto: Das Kennzeichen wurde vor der Prüfung so gespeichert
  await page.evaluate(m => (globalThis as any).__BM_DB.run("UPDATE drivers SET vehicle_plate = 'DA.U' WHERE user_id = (SELECT id FROM users WHERE email = ?)", [m]), mail);
  await btn(page, 'Kennzeichen korrigieren').waitFor({ timeout: 40_000 });
  await expect(seen(page, /„DA\.U“ ist kein vollständiges Kennzeichen/).last()).toBeVisible(); await shot(page, '43-kennzeichen');
  await btn(page, 'Kennzeichen korrigieren').click();
  await expect(btn(page, 'Speichern')).toBeDisabled();
  await fill(page, 'Kennzeichen', 'DA-U 25'); await btn(page, 'Speichern').click();
  await expect(seen(page, 'Bitte prüfe dein Kennzeichen')).toHaveCount(0);
  expect(errors).toEqual([]);
});

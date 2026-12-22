/* Klickprüfung der Senioren-Demo mit Playwright (Chromium, Handygröße 360 × 780).
 * Spielt alle Abläufe durch, prüft Lesbarkeit/Bedienbarkeit auf jeder Seite und speichert Bildschirmfotos.
 * Assistent läuft hier ohne Zugangsdaten = „Einfache Hilfe ohne KI“ (keine Kosten, kein Netz).
 *   node test/pruefung.mjs            → Ergebnis in docs/TESTERGEBNIS.md, Fotos in docs/screenshots/ */
import { createRequire } from 'node:module';
import { writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../server.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'docs/screenshots');
await rm(SHOTS, { recursive: true, force: true });
await mkdir(SHOTS, { recursive: true });

const server = createServer({ env: { SENIOREN_KI: 'aus' }, log: { warn() {} } });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, locale: 'de-DE' });
// Uhrzeit fest auf 9 Uhr vormittags, damit „Heute“ immer Zeiten anbietet
await ctx.addInitScript(() => {
  const fixed = new Date(); fixed.setHours(9, 0, 0, 0); const off = fixed.getTime() - Date.now(); const D = Date;
  // eslint-disable-next-line no-global-assign
  Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } };
});
const page = await ctx.newPage();
page.setDefaultTimeout(6000);
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(e.message));
page.on('console', m => { if (m.type() === 'error') pageErrors.push(m.text()); });

const results = [];      // { name, ok, note }
const audits = [];       // { page, problems[] }
const shots = [];        // { file, title }
let current = '';
async function step(name, fn) {
  current = name;
  try { await fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, note: String(e.message || e).split('\n')[0] }); await page.screenshot({ path: path.join(SHOTS, `fehler-${results.length}.png`) }).catch(() => {}); }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const visible = async (text, opts = {}) => { await page.getByText(text, opts).first().waitFor({ state: 'visible', timeout: 4000 }); };
const click = (role, name, exact = false) => page.getByRole(role, { name, exact }).first().click();
async function shot(file, title, full = false) {
  await page.waitForTimeout(120);
  // Ganzseitenfoto: feste Leiste unten anhängen statt mitten ins Bild legen
  const tag = full ? await page.addStyleTag({ content: '.bottom{position:static!important}' }) : null;
  if (!(await page.locator('.dialog').count())) await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(SHOTS, file), fullPage: full });
  if (tag) await tag.evaluate(el => el.remove());
  shots.push({ file, title });
}

/** Prüfung der aktuellen Seite: Größen, Kontraste, Beschriftung, kein Querscrollen. */
async function audit(label) {
  const problems = await page.evaluate(() => {
    const out = [];
    const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    if (document.documentElement.scrollWidth > window.innerWidth + 1) out.push(`Seite breiter als Bildschirm (${document.documentElement.scrollWidth} px)`);
    if (document.querySelectorAll('main h1').length !== 1) out.push(`Anzahl Hauptüberschriften: ${document.querySelectorAll('main h1').length}`);
    const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
    for (const el of document.querySelectorAll('button, a[href], input, [role=radio], [role=switch]')) {
      if (!vis(el) || el.closest('.sr')) continue;
      const r = el.getBoundingClientRect();
      const name = (el.getAttribute('aria-label') || el.innerText || el.value || el.getAttribute('placeholder') || (el.labels && el.labels[0] && el.labels[0].innerText) || '').trim();
      if (!name) out.push(`Bedienelement ohne Namen: ${el.outerHTML.slice(0, 80)}`);
      if (el.tagName !== 'A' || el.classList.contains('btn') || el.closest('.nav, .lines')) {
        if (r.height < 48 && !el.matches('.btn-link, a:not(.btn):not(.line):not(.tile):not(.card)')) out.push(`Zu klein (${Math.round(r.height)} px hoch): „${name.slice(0, 40)}“`);
      }
      if ((el.tagName === 'BUTTON' || el.classList.contains('btn')) && !el.innerText.trim() && !el.getAttribute('aria-label')) out.push(`Knopf nur mit Symbol: ${el.outerHTML.slice(0, 60)}`);
    }
    // Schriftgröße und Kontrast aller sichtbaren Textstücke
    const lum = c => { const m = c.match(/[\d.]+/g); if (!m) return null; const [r, g, b, a = 1] = m.map(Number); if (a < 0.5) return null; return [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); };
    const bgOf = el => { for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== 'none' && !s.backgroundColor.match(/[\d.]+\)$/)) return null; const l = lum(s.backgroundColor); if (l !== null) return l; } return lum('rgb(255,255,255)'); };
    const seen = new Set();
    const walker = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const t = walker.currentNode; if (!t.textContent.trim()) continue;
      const el = t.parentElement; if (!vis(el) || el.closest('svg, .sr')) continue;
      const s = getComputedStyle(el), fs = parseFloat(s.fontSize);
      const key = el.tagName + fs + s.color;
      if (fs < 17.5 && !seen.has('fs' + key)) { seen.add('fs' + key); out.push(`Schrift ${fs} px: „${t.textContent.trim().slice(0, 40)}“`); }
      const fg = lum(s.color), bg = bgOf(el);
      if (fg !== null && bg !== null) {
        const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
        const large = fs >= 24 || (fs >= 18.6 && parseInt(s.fontWeight) >= 700);
        if (ratio < (large ? 4.5 : 7) && !seen.has('c' + key)) { seen.add('c' + key); out.push(`Kontrast ${ratio.toFixed(1)}:1 (Ziel ${large ? '4,5' : '7'}:1): „${t.textContent.trim().slice(0, 40)}“`); }
      }
    }
    void root;
    return out;
  });
  audits.push({ page: label, problems });
}

/* ---------------- Abläufe ---------------- */
await page.goto(BASE);

await step('Begrüßung zeigt Demo-Hinweis und zwei klare Wege', async () => {
  await visible('Willkommen bei BringMove!');
  await visible('DEMO – keine echten Aufträge, kein echtes Geld');
  await audit('Begrüßung'); await shot('01-anmeldung.png', '1. Begrüßung / Anmeldung');
});
await step('Registrierung: Fehlermeldungen bei leeren Feldern', async () => {
  await click('link', 'Neu hier? Registrieren');
  await click('button', 'Weiter');
  await visible('Bitte wählen Sie eine Anrede.');
  await visible('Bitte geben Sie Ihren Vornamen ein.');
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id === 'errbox'), 'Fokus springt nicht zur Fehlermeldung');
  await audit('Registrierung (Fehler)'); await shot('15-fehlermeldung.png', 'Fehlermeldung: klare Sätze, Fokus springt hin', true);
});
await step('Registrierung abschließen (Frau Schneider)', async () => {
  await page.getByRole('radio', { name: 'Frau' }).click();
  await page.getByLabel('Vorname').fill('Erika'); await page.getByLabel('Nachname').fill('Schneider');
  await click('button', 'Weiter');
  await page.getByLabel('E-Mail-Adresse').fill('erika@beispiel'); await page.getByLabel('Passwort', { exact: true }).fill('kurz');
  await click('button', 'Konto erstellen');
  await visible('Bitte prüfen Sie die E-Mail-Adresse.'); await visible('mindestens 8 Zeichen');
  await page.getByLabel('E-Mail-Adresse').fill('erika@beispiel.de'); await page.getByLabel('Passwort', { exact: true }).fill('geheim123');
  await audit('Registrierung (Zugang)');
  await click('button', 'Konto erstellen');
  await visible('Frau Schneider!');
});
await step('Startseite: Begrüßung, drei Kacheln, Assistent', async () => {
  for (const t of ['Transport & Kurier', 'Montagehilfe', 'Marktplatz', 'Ihr persönlicher BringMove-Assistent', 'Einfache Hilfe – ohne KI']) await visible(t);
  await audit('Startseite'); await shot('02-startseite.png', '2. Startseite mit Assistent', true);
});

await step('Transport: Art wählen (ohne Auswahl → Hinweis)', async () => {
  await click('link', 'Transport & Kurier');
  await visible('Schritt 1 von 7');
  await click('button', 'Weiter'); await visible('Bitte wählen Sie aus, was transportiert werden soll.');
  await page.getByRole('radio', { name: /^Möbel & Gegenstände/ }).click();
  await audit('Transport – Art'); await shot('03-transport-buchen.png', '3. Transport buchen – Was?');
  await click('button', 'Weiter');
});
await step('Transport: Adressen mit Prüfung', async () => {
  await visible('Wo sollen wir abholen?');
  await page.getByLabel('Straße und Hausnummer').fill('Musterstraße');
  await page.getByLabel('Postleitzahl').fill('642');
  await click('button', 'Weiter');
  await visible('Bitte geben Sie Straße und Hausnummer ein'); await visible('Die Postleitzahl hat 5 Ziffern.'); await visible('Bitte geben Sie den Ort ein.');
  await page.getByLabel('Straße und Hausnummer').fill('Musterstraße 12');
  await page.getByLabel('Postleitzahl').fill('64283'); await page.getByLabel('Ort').fill('Darmstadt');
  await audit('Transport – Abholadresse'); await shot('04-adressen.png', '4. Adressen – Abholung');
  await click('button', 'Weiter');
  await visible('Wohin soll es gehen?');
  await page.getByLabel('Straße und Hausnummer').fill('Musterstraße 12');
  await page.getByLabel('Postleitzahl').fill('64283'); await page.getByLabel('Ort').fill('Darmstadt');
  await click('button', 'Weiter'); await visible('Abhol- und Zieladresse sind gleich');
  await page.getByLabel('Straße und Hausnummer').fill('Beispielweg 5');
  await page.getByLabel('Postleitzahl').fill('64285');
  await click('button', 'Weiter');
});
await step('Transport: Größe, Tragehilfe, Tag, Uhrzeit', async () => {
  await visible('Wie groß ist der Transport?');
  await page.getByRole('radio', { name: /^Mittel/ }).click();
  await audit('Transport – Größe'); await shot('05-groesse.png', '5. Größe');
  await click('button', 'Weiter');
  await page.getByRole('radio', { name: /^Nein, danke/ }).click(); await click('button', 'Weiter');
  await visible('An welchem Tag?');
  await page.getByRole('radio', { name: /^Morgen/ }).click();
  await audit('Transport – Tag'); await shot('06-termin.png', '6. Termin – Tag');
  await click('button', 'Weiter');
  await page.getByRole('radio', { name: /^Vormittag/ }).click();
  await audit('Transport – Uhrzeit'); await shot('06b-uhrzeit.png', '6b. Termin – Uhrzeit');
  await click('button', 'Angebote ansehen');
});
await step('Angebote: drei Demo-Anbieter mit Gesamtpreis inkl. Servicegebühr', async () => {
  await visible('Angebote für Sie');
  await visible('24,90 €'); await visible('27,90 €'); await visible('29,90 €');
  await visible('Demo-Anbieter – erfunden');
  await audit('Angebote'); await shot('08-angebote.png', '8. Angebote', true);
  await page.getByRole('button', { name: 'Dieses Angebot wählen' }).first().click();
});
await step('Preisübersicht: alles prüfbar, Gesamtpreis groß, „Ändern“ springt zurück', async () => {
  await visible('Bitte prüfen Sie Ihre Angaben');
  await visible('Gesamtpreis'); await visible('2,99 €');
  await audit('Preis & Bestätigung'); await shot('07-preis-bestaetigung.png', '7. Preis & Bestätigung', true);
  await page.getByRole('button', { name: 'Größe ändern' }).click();
  await page.getByRole('radio', { name: /^Klein/ }).click();
  await click('button', 'Übernehmen');
  await visible('Bitte prüfen Sie Ihre Angaben');
});
await step('Buchen nur nach Bestätigungsdialog mit Gesamtpreis', async () => {
  await click('button', 'Zahlungspflichtig buchen');
  await visible('Jetzt verbindlich buchen?');
  await audit('Dialog Buchen'); await shot('16-dialog-buchen.png', 'Bestätigung vor dem Buchen (Gesamtpreis im Knopf)');
  await click('button', 'Nein, noch nicht');
  expect(await page.getByText('Bitte prüfen Sie Ihre Angaben').isVisible(), 'Nach „Nein“ nicht mehr auf der Übersicht');
  await click('button', 'Zahlungspflichtig buchen');
  await page.getByRole('button', { name: /^Ja, für .* buchen$/ }).click();
  await visible('Buchung erfolgreich!');
  await audit('Buchung erfolgreich'); await shot('17-erfolg.png', 'Buchung erfolgreich');
});
await step('Auftragsverfolgung: Zeitleiste, Übergabe-Code, Demo-Schritte, Bewertung', async () => {
  await click('button', 'Auftrag verfolgen');
  await visible('Ihr Übergabe-Code');
  await click('button', 'Demo: Kurier losschicken');
  await visible('Ankunft ca. 10:30 Uhr');
  await audit('Auftragsverfolgung'); await shot('09-auftragsverfolgung.png', '9. Auftragsverfolgung', true);
  await click('button', 'Demo: Lieferung abschließen');
  await visible('Wie war es?'); await click('button', 'Sehr gut', true);
  await visible('Danke für Ihre Bewertung');
});

await step('Montagehilfe: Waschmaschine anschließen buchen', async () => {
  await page.getByRole('link', { name: 'Start' }).click();
  await click('link', 'Montagehilfe');
  await page.getByRole('radio', { name: /Geräte anschließen/ }).click();
  await audit('Montagehilfe'); await shot('10-montagehilfe.png', '10. Montagehilfe');
  await click('button', 'Weiter');
  await page.getByLabel('Straße und Hausnummer').fill('Musterstraße 12');
  await page.getByLabel('Postleitzahl').fill('64283'); await page.getByLabel('Ort').fill('Darmstadt');
  await click('button', 'Weiter');
  await page.getByRole('radio', { name: /^Übermorgen/ }).click(); await click('button', 'Weiter');
  await page.getByRole('radio', { name: /^Nachmittag/ }).click(); await click('button', 'Angebote ansehen');
  await page.getByRole('button', { name: 'Dieses Angebot wählen' }).first().click();
  await click('button', 'Zahlungspflichtig buchen');
  await page.getByRole('button', { name: /^Ja, für .* buchen$/ }).click();
  await visible('Ihre Montagehilfe ist gebucht.');
  await click('link', 'Fertig');
});
await step('Abbrechen fragt nach und löscht die Anfrage', async () => {
  await click('link', 'Transport & Kurier');
  await page.getByRole('radio', { name: /^Pakete/ }).click();
  await click('button', 'Abbrechen');
  await visible('Anfrage abbrechen?');
  await click('button', 'Ja, abbrechen');
  await visible('Was möchten Sie heute erledigen?');
});

await step('Marktplatz: suchen, in den Warenkorb, Adresse fehlt → Hinweis, bestellen', async () => {
  await click('link', 'Marktplatz');
  await visible('Beliebte Produkte');
  await audit('Marktplatz'); await shot('11-marktplatz.png', '11. Marktplatz', true);
  await page.getByLabel('Suchen').fill('Blumen'); await click('button', 'Suchen', true);
  await visible('Blumenstrauß');
  await click('button', 'In den Warenkorb');
  await click('button', 'Zum Warenkorb');
  await click('button', '1 mehr');
  await visible('Gesamtpreis');
  await click('button', 'Zahlungspflichtig bestellen');
  await visible('Bitte geben Sie zuerst Ihre Lieferadresse ein.');
  await audit('Warenkorb'); await shot('11b-warenkorb.png', '11b. Warenkorb mit Preisaufstellung', true);
  await click('link', 'Adresse eingeben');
  await page.getByLabel('Straße und Hausnummer').fill('Musterstraße 12');
  await page.getByLabel('Postleitzahl').fill('64283'); await page.getByLabel('Ort').fill('Darmstadt');
  await click('button', 'Speichern'); await click('button', 'Verstanden');
  await visible('Ihr Warenkorb');
  await click('button', 'Zahlungspflichtig bestellen');
  await page.getByRole('button', { name: /^Ja, für .* bestellen$/ }).click();
  await visible('Bestellung erfolgreich!');
  await click('link', 'Fertig');
});

await step('Meine Aufträge: aktiv und abgeschlossen getrennt', async () => {
  await page.getByRole('link', { name: 'Meine Aufträge' }).click();
  await visible('Aktiv (2)');
  await audit('Meine Aufträge'); await shot('12-meine-auftraege.png', '12. Meine Aufträge');
  await page.getByRole('tab', { name: 'Abgeschlossen' }).click();
  await visible('Zugestellt');
});
await step('Stornieren vor Abfahrt: Rückfrage, dann storniert', async () => {
  await page.getByRole('tab', { name: /Aktiv/ }).click();
  await page.locator('.lines a.line').first().click();
  await click('button', 'Auftrag stornieren');
  await visible('Auftrag wirklich stornieren?');
  await click('button', 'Ja, stornieren');
  await visible('Storniert – voller Betrag zurück (Demo)');
});

await step('Hilfe & Support: Wege, Telefon-Hinweis, Fragen, Support-Chat', async () => {
  await page.getByRole('link', { name: 'Hilfe', exact: true }).click();
  await visible('Wie können wir Ihnen helfen?');
  await audit('Hilfe & Support'); await shot('13-hilfe-support.png', '13. Hilfe & Support', true);
  await page.getByRole('button', { name: /Telefon/ }).click();
  await visible('Telefon noch nicht verfügbar'); await click('button', 'Verstanden');
  await page.getByRole('link', { name: /Häufige Fragen/ }).click();
  await page.locator('.faq-q').first().click();
  await audit('Häufige Fragen');
  await click('button', 'Zurück');
  await page.getByRole('link', { name: /Chat mit dem BringMove-Team/ }).click();
  await page.getByLabel('Ihre Nachricht').fill('Wann kommt der Kurier?');
  await click('button', 'Senden');
  await visible('Demo-Antwort');
  await audit('Support-Chat');
  await shot('13b-support-chat.png', '13b. Support-Chat (Demo)');
  await click('button', 'Zurück');
});

await step('Einstellungen: Schrift, Kontrast, Vorlesen, Assistent aus/an', async () => {
  await page.getByRole('link', { name: 'Mein Konto' }).click();
  await visible('Schriftgröße');
  await audit('Einstellungen'); await shot('14-einstellungen.png', '14. Einstellungen', true);
  await page.getByRole('radio', { name: /^Aa Sehr groß/ }).click();
  expect(await page.evaluate(() => document.documentElement.dataset.font) === 'sehrgross', 'Schriftgröße nicht übernommen');
  await page.getByRole('switch', { name: 'Kontrastmodus' }).click();
  await audit('Einstellungen (sehr groß + Kontrast)');
  await page.getByRole('switch', { name: 'Assistent anzeigen' }).click();
  await page.getByRole('link', { name: 'Start' }).click();
  expect(!(await page.getByText('Ihr persönlicher BringMove-Assistent').isVisible()), 'Assistent trotz „Aus“ sichtbar');
  await visible('Transport & Kurier');
  await audit('Startseite (sehr groß + Kontrast)'); await shot('18-sehr-gross-kontrast.png', 'Startseite: Schrift „Sehr groß“ + Kontrast, Assistent aus', true);
  await page.getByRole('link', { name: 'Mein Konto' }).click();
  await page.getByRole('switch', { name: 'Assistent anzeigen' }).click();
  await page.getByRole('switch', { name: 'Kontrastmodus' }).click();
  await page.getByRole('radio', { name: /^Aa Normal/ }).click();
});

/* Assistent – die fünf Beispiele des Auftrags (einfache Hilfe ohne KI) */
const lastReply = async () => (await page.locator('.msg.ai .bubble').last().innerText()).replace(/\s+/g, ' ');
async function ask(text) {
  const n = await page.locator('.msg.ai').count();
  await page.getByLabel('Ihre Frage').fill(text);
  await click('button', 'Senden', true);
  await page.waitForFunction(k => document.querySelectorAll('.msg.ai').length > k, n);
  return lastReply();
}
await step('Assistent öffnet sich, zeigt Kennzeichnung und Beispiele', async () => {
  await page.getByRole('link', { name: 'Start' }).click();
  await click('link', 'Frage schreiben');
  await visible('Einfache Hilfe – ohne KI'); await visible('Zum Ausprobieren');
  await audit('Assistent (leer)'); await shot('19-assistent-start.png', 'Assistent: Kennzeichnung + Beispiele', true);
});
await step('KI-Beispiel 1: Schrank → Transport-Entwurf + Rückfrage Tragehilfe', async () => {
  const r = await ask('Ich möchte einen Schrank transportieren lassen.');
  expect(/Schrank|Möbel/i.test(r) && /tragen/i.test(r), `Antwort: ${r}`);
  await click('button', 'Ja');
  await page.waitForTimeout(150);
  expect(await page.getByRole('button', { name: 'Anfrage öffnen und prüfen' }).last().isVisible(), 'Knopf „Anfrage öffnen“ fehlt');
  await shot('20-assistent-schrank.png', 'Beispiel 1: Schrank – Rückfrage und Vorschlag', true);
  await page.getByRole('button', { name: 'Anfrage öffnen und prüfen' }).last().click();
  await visible('Vom Assistenten vorausgefüllt.');
  expect(await page.getByRole('radio', { name: /^Möbel & Gegenstände/ }).getAttribute('aria-checked') === 'true', 'Möbel nicht vorausgewählt');
  await shot('21-assistent-entwurf.png', 'Vom Assistenten vorausgefüllt – jeder Schritt wird geprüft');
  await click('button', 'Zurück');
});
await step('KI-Beispiel 2: Gesamtpreis → nur echte Werte aus der App', async () => {
  const r = await ask('Was kostet mich das insgesamt?');
  expect(/2,99/.test(r), `Antwort ohne Servicegebühr: ${r}`);
  expect(!/gebucht/i.test(r) || /nicht/i.test(r), `Antwort behauptet Buchung: ${r}`);
});
await step('KI-Beispiel 3: Waschmaschine anschließen → Montagehilfe', async () => {
  const r = await ask('Ich brauche jemanden, der meine Waschmaschine anschließt.');
  expect(/Geräte anschließen|anschließ/i.test(r), `Antwort: ${r}`);
  expect(await page.getByRole('button', { name: 'Montagehilfe öffnen und prüfen' }).last().isVisible(), 'Montage-Knopf fehlt');
});
await step('KI-Beispiel 4: Wo ist mein Fahrer → echter Auftragsstand', async () => {
  const r = await ask('Wo ist mein Fahrer?');
  expect(/Auftrag|unterwegs|bestätigt|keinen/i.test(r), `Antwort: ${r}`);
});
await step('KI-Beispiel 5: Blumen kaufen → Marktplatz-Suche', async () => {
  const r = await ask('Ich möchte Blumen kaufen.');
  expect(/Blumen/i.test(r), `Antwort: ${r}`);
  await shot('22-assistent-beispiele.png', 'Beispiele 2–5 im Gespräch', true);
  await page.getByRole('button', { name: /Im Marktplatz/ }).last().click();
  await visible('Blumenstrauß');
});
await step('Assistent bucht nie selbst: keine neuen Aufträge durch das Gespräch', async () => {
  const n = await page.evaluate(() => JSON.parse(localStorage.getItem('bringmove.senioren.orders') || '[]').length);
  expect(n === 3, `Erwartet 3 Aufträge (2 Buchungen + 1 Bestellung), gefunden ${n}`);
});
await step('Spracheingabe ohne Browser-Unterstützung: verständlicher Hinweis', async () => {
  await page.evaluate(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
  await page.goto(BASE + '#/assistent');
  await click('button', 'Sprechen');
  await page.getByText(/Spracheingabe (einschalten|nicht möglich)/).first().waitFor();
  await audit('Dialog Spracheingabe'); await shot('23-sprache-dialog.png', 'Mikrofon: Hinweis vor dem ersten Einschalten / ohne Unterstützung');
  await page.locator('.dialog button').first().click();
});
await step('Abmelden und wieder anmelden', async () => {
  await page.goto(BASE + '#/konto');
  await click('button', 'Abmelden'); await click('button', 'Ja, abmelden');
  await click('link', 'Anmelden');
  await page.getByLabel('E-Mail-Adresse').fill('erika@beispiel.de'); await page.getByLabel('Passwort', { exact: true }).fill('falsch123');
  await page.locator('.footer').getByRole('button', { name: 'Anmelden' }).click();
  await visible('E-Mail-Adresse oder Passwort stimmen nicht.');
  await page.getByLabel('Passwort', { exact: true }).fill('geheim123');
  await page.locator('.footer').getByRole('button', { name: 'Anmelden' }).click();
  await visible('Frau Schneider!');
});
await step('Keine Fehler in der Browser-Konsole', async () => { expect(!pageErrors.length, pageErrors.join(' | ')); });

await browser.close();
server.close();

/* ---------------- Bericht ---------------- */
const failed = results.filter(r => !r.ok);
const auditProblems = audits.filter(a => a.problems.length);
const md = `# Testergebnis Senioren-Demo

Automatisch erzeugt von \`node test/pruefung.mjs\` am ${new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })} (Chromium, 360 × 780 px, Assistent ohne KI).

## Abläufe: ${results.length - failed.length} von ${results.length} bestanden

| # | Prüfung | Ergebnis |
|---|---|---|
${results.map((r, i) => `| ${i + 1} | ${r.name} | ${r.ok ? '✅ bestanden' : '❌ ' + r.note.replace(/\|/g, '/')} |`).join('\n')}

## Lesbarkeit und Bedienbarkeit: ${audits.length - auditProblems.length} von ${audits.length} Seiten ohne Befund

Geprüft auf jeder Seite: kein Querscrollen, genau eine Hauptüberschrift, jedes Bedienelement hat einen Namen und ist mindestens 48 px hoch, kein Knopf nur mit Symbol, Schrift mindestens 18 px, Kontrast mindestens 7 : 1 (große Schrift 4,5 : 1, WCAG AAA).

${auditProblems.length ? auditProblems.map(a => `**${a.page}**\n${a.problems.map(p => `- ${p}`).join('\n')}`).join('\n\n') : 'Keine Befunde.'}

Geprüfte Seiten: ${audits.map(a => a.page).join(', ')}.

## Bildschirmfotos

${shots.map(s => `- [${s.title}](screenshots/${s.file})`).join('\n')}
`;
await writeFile(path.join(ROOT, 'docs/TESTERGEBNIS.md'), md);
console.log(md.split('## Bildschirmfotos')[0]);
process.exit(failed.length || auditProblems.length ? 1 : 0);

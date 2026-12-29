/* „Sprechen wie am Telefon“ (Ansicht „Einfach & groß“): erst das Verstehen (lib/gespraech.ts, ohne Browser), dann ein ganzes Gespräch
 * mit nachgemachtem Mikrofon und nachgemachter Stimme. Abgeschickt wird nur mit dem Knopf in der Übersicht. */
import { test, expect, type Page } from '@playwright/test';
import { addressIn, aloud, dayIn, floorIn, hear, nameIn, newTalk, phoneIn, question, sizeIn, slotIn, stepOf, yesNo, type Env, type Talk } from '../../../app/src/lib/gespraech';
import { open, register, verifyCustomer, watchErrors, btn, back, email } from './helpers';

const seen = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true });

const TODAY = '2026-12-25', plus = (n: number) => { const d = new Date(TODAY + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }; // Freitag
const DAYS = Array.from({ length: 15 }, (_, i) => plus(i)), SLOTS = ['08:00–10:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00', '18:00–20:00'];
const each = <T,>(rows: [string, T][], read: (said: string) => unknown) => { for (const [said, want] of rows) expect.soft(read(said), `„${said}“`).toEqual(want); };

test('Verstehen: Ja, Nein, Größe, Stockwerk', () => {
  each([['ja', true], ['Ja genau', true], ['ja bitte', true], ['stimmt', true], ['richtig', true], ['nein', false], ['Nein, das stimmt nicht', false], ['das ist falsch', false], ['stimmt nicht', false], ['blau', null]], yesNo);
  each([['groß', 'L'], ['ziemlich groß', 'L'], ['nicht so groß', 'M'], ['mittel', 'M'], ['klein', 'S'], ['sehr klein', 'XS'], ['wie ein Karton', 'S'], ['wie eine Waschmaschine', 'L'], ['weiß nicht', null]], sizeIn);
  each([['Erdgeschoss', 0], ['im Erdgeschoss', 0], ['im dritten Stock', 3], ['erster Stock', 1], ['2. Stock', 2], ['zweite Etage', 2], ['zwei', 2], ['im Keller', -1], ['achter Stock', 8], ['hm', null]], floorIn);
});
test('Verstehen: Straße, Hausnummer, Postleitzahl', () => {
  each([
    ['Rheinstraße 5, 64283 Darmstadt', { street: 'Rheinstraße 5', zip: '64283' }], ['Rheinstraße fünf 64283', { street: 'Rheinstraße 5', zip: '64283' }],
    ['in der Heidelberger Straße 12a in 64285 Darmstadt', { street: 'Heidelberger Straße 12a', zip: '64285' }], ['bei meiner Schwester in der Heidelberger Straße zwölf 64 285', { street: 'Heidelberger Straße 12', zip: '64285' }],
    ['Am Karlshof 7 64287', { street: 'Am Karlshof 7', zip: '64287' }], ['Karlstraße Hausnummer 20 Bessungen', { street: 'Karlstraße 20', zip: '64285' }], ['Rheinstraße 112 64295', { street: 'Rheinstraße 112', zip: '64295' }],
    ['meine Adresse ist Bismarckstraße 3', { street: 'Bismarckstraße 3', zip: undefined }], ['6 4 2 8 3', { street: undefined, zip: '64283' }], ['sechs vier zwei acht drei', { street: undefined, zip: '64283' }], ['64283', { street: undefined, zip: '64283' }],
    ['An der Kirche 4 64297 Darmstadt', { street: 'An der Kirche 4', zip: '64297' }], ['ich weiß nicht', { street: undefined, zip: undefined }],
  ], addressIn);
});
test('Verstehen: Telefonnummer, Name, Tag und Uhrzeit', () => {
  each([['0151 234 567 89', '015123456789'], ['+49 151 23456789', '015123456789'], ['null eins fünf eins zwei drei vier fünf sechs sieben acht neun', '015123456789'], ['keine Nummer', null]], phoneIn);
  each([['Müller', 'Müller'], ['Die Person heißt Erika Müller.', 'Erika Müller'], ['Frau Schmidt', 'Frau Schmidt'], ['an der Klingel steht Weber', 'Weber']], nameIn);
  each<string | null>([['heute', TODAY], ['morgen', plus(1)], ['übermorgen', plus(2)], ['am Montag', '2026-12-28'], ['nächsten Freitag', '2027-01-01'], ['am 30. Dezember', '2026-12-30'], ['am 2.1.', '2027-01-02'], ['am 28.', '2026-12-28'], ['in drei Tagen', plus(3)],
    ['in einer Woche', plus(7)], ['im Juni am 3. Juni', 'no'], ['in drei Wochen', 'no'], ['egal', plus(1)], ['blau', null]], s => dayIn(s, DAYS, TODAY));
  each<string | null>([['10 Uhr', '10:00–12:00'], ['um halb drei', '14:00–16:00'], ['um drei', '14:00–16:00'], ['14:30 Uhr', '14:00–16:00'], ['nachmittags', '14:00–16:00'], ['am Vormittag', '10:00–12:00'], ['acht Uhr morgens', '08:00–10:00'], ['zwischen 16 und 18 Uhr', '16:00–18:00'],
    ['neunzehn Uhr', '18:00–20:00'], ['23 Uhr', 'no'], ['egal', '10:00–12:00'], ['blau', null]], s => slotIn(s, SLOTS));
  expect(slotIn('morgen', SLOTS, false)).toBeNull();
  expect(aloud('Rheinstraße 5, 64283')).toBe('Rheinstraße 5, 6 4 2 8 3');
});

const ENV: Env = { home: { street: 'Rheinstraße 5', zip: '64283', floor: 2, elevator: true }, days: DAYS, slots: () => SLOTS, place: z => z === '50667' ? { ok: false, name: 'Köln', problem: 'In Köln ist BringMove noch nicht gestartet.' } : { ok: true, name: 'Darmstadt', problem: null } };
/** Sätze nacheinander sagen; „Satz“ → erwarteter nächster Schritt */
const run = (rows: [string, string][], env = ENV) => { let t: Talk = newTalk(); for (const [said, step] of rows) { t = hear(t, said, env).talk; expect(stepOf(t, env), `nach „${said}“`).toBe(step); } return t; };

// echtes Datum in drei Tagen, weil das Gespräch selbst mit dem heutigen Tag rechnet
const SOON = new Date(Date.now() + 3 * 86400_000), SOON_ISO = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(SOON), SOON_SAID = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' }).format(SOON);
test('Gespräch: von der ersten Frage bis zur Zusammenfassung, mit Verbessern und Zurück', () => {
  const t = run([['Bitte einen Sessel bei meiner Schwester abholen', 'wasOk'], ['ja', 'groesse'], ['mittel', 'montage'], ['nein', 'abholort'], ['Heidelberger Straße 12', 'abholort'], ['64285', 'abholortOk'], ['nein', 'abholort'],
    ['Heidelberger Straße 14, 64285 Darmstadt', 'abholortOk'], ['ja', 'abholstock'], ['dritter Stock', 'abhollift'], ['nein', 'person'], ['Müller', 'nummer'], ['0151 234', 'nummer'], ['0151 23456789', 'nummerOk'], ['ja', 'ziel'],
    ['zu mir nach Hause', 'tragen'], ['zurück', 'ziel'], ['zu mir', 'tragen'], ['ein Helfer', 'tag'], [`am ${SOON_SAID} um 14 Uhr`, 'pruefen'], ['nein', 'falsch'], ['die Größe', 'groesse'], ['groß', 'tragen'], ['zwei', 'pruefen'], ['ja', 'fertig']], { ...ENV, days: [SOON_ISO] });
  expect(t.d).toMatchObject({ title: 'Sessel', size: 'L', assembly: 'none', pickup: { street: 'Heidelberger Straße 14', zip: '64285', floor: 3, lift: false }, person: 'Müller', phone: '015123456789', drop: { street: 'Rheinstraße 5', zip: '64283', floor: 2, lift: true }, helpers: 2, day: SOON_ISO, slot: '14:00–16:00' });
});
test('Gespräch: Abholung zu Hause fragt nicht nach der Person und nicht dieselbe Adresse als Ziel', () => {
  run([['Karton zu meiner Tochter bringen', 'wasOk'], ['ja', 'groesse'], ['klein', 'abholort'], ['bei mir zu Hause', 'ziel'], ['zu mir', 'ziel'], ['Karlstraße 20 64285', 'zielOk'], ['ja', 'zielstock'], ['Erdgeschoss', 'tag']]);
});
test('Gespräch: Notfall und Betrug an jeder Stelle, Hausnummer 112 ist kein Notruf, Verbotenes wird keine Anfrage', () => {
  let t = newTalk(); const say = (s: string) => hear(t, s, ENV);
  expect(say('Hilfe ich bin gestürzt').way?.kind).toBe('emergency'); expect(say('112').way?.kind).toBe('emergency'); expect(say('Mein Enkel braucht Geld, bitte bringen').way?.kind).toBe('fraud');
  for (const s of ['Holen Sie meine Tabletten', 'Bringen Sie meinen Hund', 'Eine Pizza bringen', 'Fahren Sie mich zum Arzt']) { const h = say(s); expect.soft(stepOf(h.talk, ENV), s).toBe('was'); expect.soft(h.lead.length, s).toBeGreaterThan(20); }
  expect(say('ich möchte mit einem Menschen sprechen').way?.kind).toBe('human'); expect(say('auf Wiederhören').bye).toBe(true);
  t = run([['Sofa', 'wasOk'], ['ja', 'groesse'], ['groß', 'montage'], ['nein', 'abholort']]);
  expect(say('Mir geht es nicht gut').way?.kind).toBe('emergency'); expect(say('Rheinstraße 112 64295').way).toBeUndefined();
  const cologne = say('Domstraße 1 50667 Köln'); expect(cologne.lead).toContain('In Köln ist BringMove noch nicht gestartet'); expect(cologne.talk.d.pickup).toEqual({});
  expect(say('wie bitte').talk).toBe(t); expect(say('Mitarbeiter').way?.kind).toBe('human');
});
test('Alle Fragen sind mit „Sie“ und ohne „du“', () => {
  let t = newTalk(); const texts: string[] = [];
  for (const s of ['Schrank abholen', 'ja', 'groß', 'beides', 'Karlstraße 20 64285', 'ja', 'erster Stock', 'ja', 'weiß ich nicht', 'keine Nummer', 'zu mir', 'zwei', 'morgen', '10 Uhr', 'nein']) { const h = hear(t, s, ENV); t = h.talk; texts.push(h.lead, question(t, ENV).text, ...question(t, ENV).options.map(o => o.label)); }
  expect(stepOf(t, ENV)).toBe('falsch'); for (const x of texts) expect(x).not.toMatch(/\b(du|dir|dich|dein\w*|undefined|null)\b/i);
});

/* ---------- Im Browser ---------- */
/** Nachgemachtes Mikrofon und Stimme: window.__antwort(satz) beantwortet das laufende Zuhören; __deny: Mikrofon verboten */
const fake = (page: Page, deny = false) => page.addInitScript(no => {
  const w = window as any; w.__laut = []; w.__rec = null; w.__starts = 0;
  class Rec { onresult: any; onend: any; onerror: any; start() { w.__starts++; if (no) { setTimeout(() => { this.onerror?.({ error: 'not-allowed' }); this.onend?.(); }, 20); return; } w.__rec = this; } stop() { if (w.__rec === this) w.__rec = null; this.onend?.(); } abort() { if (w.__rec === this) w.__rec = null; setTimeout(() => this.onend?.(), 0); } }
  w.SpeechRecognition = Rec; w.webkitSpeechRecognition = Rec;
  w.__antwort = (t: string) => { const r = w.__rec; w.__rec = null; r.onresult({ results: [[{ transcript: t }]] }); r.onend(); };
  w.SpeechSynthesisUtterance = class { onend: any; onerror: any; constructor(public text: string) {} };
  let open: any[] = []; Object.defineProperty(w, 'speechSynthesis', { value: { getVoices: () => [], cancel() { open.forEach(clearTimeout); open = []; }, speak(u: any) { w.__laut.push(u.text); open.push(setTimeout(() => u.onend?.(), 40)); } } });
}, deny);
const listening = (page: Page) => page.waitForFunction(() => !!(window as any).__rec, undefined, { timeout: 8000 });
const say = async (page: Page, s: string) => { await listening(page); await page.evaluate(t => (window as any).__antwort(t), s); };
const asked = (page: Page, t: string | RegExp) => expect(page.getByRole('heading', { name: t }).filter({ visible: true }).last()).toBeVisible();
const shot = async (page: Page, name: string) => { if (process.env.SENIOR_BILDER) { await page.waitForTimeout(1200); await page.screenshot({ path: `${process.env.SENIOR_BILDER}/${name}.png` }); } };

test('Sprechen: ganzes Gespräch mit Mikrofon, Übersicht, Abschicken nur mit dem Knopf', async ({ page }) => {
  const errors = watchErrors(page);
  await fake(page); await open(page);
  await register(page, 'customer', { first: 'Hedwig', last: 'Senior', email: email('hedwig') }, { easy: true }); await verifyCustomer(page);
  await btn(page, 'Sprache').click(); await expect(seen(page, /kein Mensch/).last()).toBeVisible(); await expect(seen(page, /BringMove speichert keine Aufnahme/).last()).toBeVisible(); await shot(page, '51-sprechen-start');
  await btn(page, 'Gespräch beginnen').click(); await asked(page, 'Was soll ein Kurier für Sie holen oder bringen?'); await listening(page); await shot(page, '52-sprechen-hoeren');
  expect((await page.evaluate(() => (window as any).__laut)).join(' ')).toContain('Guten Tag, hier ist BringMove. Was soll ein Kurier');
  await say(page, 'Bitte einen Sessel bei meiner Schwester abholen'); await asked(page, /Sessel\. Stimmt das/); await shot(page, '53-sprechen-frage');
  for (const s of ['ja', 'mittel', 'nein', 'Heidelberger Straße 12 64285 Darmstadt', 'ja', 'zweiter Stock', 'nein', 'Müller', 'keine Nummer']) await say(page, s);
  await asked(page, /Wohin soll es gebracht werden/); await say(page, 'Rheinstraße 5 64283'); await asked(page, /Rheinstraße 5, 64283 .*Stimmt das/); await say(page, 'ja'); await say(page, 'Erdgeschoss'); await say(page, 'nein');
  await asked(page, 'An welchem Tag soll es sein?'); await say(page, 'morgen um 14 Uhr');
  await asked(page, /^Ich fasse zusammen: Sessel, Größe mittel/); await shot(page, '54-sprechen-zusammenfassung');
  await say(page, 'ja'); await asked(page, 'Ist alles richtig?');
  for (const t of ['Sessel', 'Heidelberger Straße 12, 64285 Darmstadt-Bessungen, 2. OG ohne Aufzug', /^Müller, ohne Handynummer/, /^Rheinstraße 5, 64283/, /14:00 – 16:00 Uhr/]) await expect(seen(page, t).last()).toBeVisible();
  await shot(page, '55-sprechen-uebersicht'); expect(page.url()).toContain('/customer/anfrage'); // noch nicht abgeschickt
  await btn(page, 'Anfrage abschicken').click();
  await expect(page).toHaveURL(/requested/); expect(errors).toEqual([]);
});
test('Sprechen: Notfall zeigt 112, Auflegen schickt nichts ab, Stille wird einmal wiederholt', async ({ page }) => {
  await fake(page); await open(page); await register(page, 'customer', { first: 'Horst', last: 'Senior', email: email('horst') }, { easy: true }); await verifyCustomer(page);
  await btn(page, 'Sprache').click(); await btn(page, 'Gespräch beginnen').click(); await listening(page);
  const silence = () => page.evaluate(() => (window as any).__rec.stop()); await silence(); await listening(page); expect((await page.evaluate(() => (window as any).__laut)).join(' ')).toContain('Ich habe nichts gehört.'); await silence();
  await expect(seen(page, 'Tippen und antworten').last()).toBeVisible(); await btn(page, 'Jetzt antworten').click();
  await say(page, 'Hilfe, ich bin gestürzt'); await expect(btn(page, '112 anrufen')).toBeVisible(); await shot(page, '56-sprechen-notfall');
  await btn(page, 'Gespräch fortsetzen').click(); await listening(page); await btn(page, 'Gespräch beenden').click(); await expect(seen(page, /Es wurde nichts abgeschickt/).last()).toBeVisible();
  const starts = await page.evaluate(() => (window as any).__starts); await page.waitForTimeout(600); expect(await page.evaluate(() => (window as any).__starts)).toBe(starts); // nach dem Auflegen hört nichts mehr zu
  await btn(page, 'Neues Gespräch beginnen').click(); await listening(page); await back(page); await page.waitForTimeout(500); expect(await page.evaluate(() => (window as any).__rec)).toBeNull();
});
test('Sprechen: ohne Mikrofon dasselbe Gespräch mit Tippen, 320 px ohne Überlauf', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 }); await fake(page, true); await open(page);
  await register(page, 'customer', { first: 'Hilla', last: 'Senior', email: email('hilla') }, { easy: true }); await verifyCustomer(page);
  await btn(page, 'Sprache').click(); await btn(page, 'Gespräch beginnen').click(); await expect(seen(page, 'Tippen und antworten').last()).toBeVisible();
  await btn(page, 'Jetzt antworten').click(); await expect(seen(page, /Das Mikrofon ist nicht freigegeben/).last()).toBeVisible();
  await page.getByLabel('Oder hier schreiben').filter({ visible: true }).last().fill('Sofa'); await btn(page, 'Antwort senden').click(); await asked(page, /Sofa\. Stimmt das/);
  const ruhig = () => expect(seen(page, /Das Mikrofon ist nicht freigegeben/).last()).toBeVisible(); // der Hinweis kommt nach dem Vorlesen und schiebt die Knöpfe nach unten
  await ruhig(); await btn(page, 'Ja').click(); await asked(page, /^Wie groß ist es/); await ruhig(); await btn(page, 'Eine Frage zurück').click(); await asked(page, /Sofa\. Stimmt das/);
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth ? [] : [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => `${e.tagName} ${Math.round(e.getBoundingClientRect().right)} ${(e.textContent ?? '').slice(0, 40)}`).slice(0, 8));
  await expect.poll(wide).toEqual([]); // die Startanimation mit dem Logo darf vorher fertig werden
  await shot(page, '57-sprechen-320');
});

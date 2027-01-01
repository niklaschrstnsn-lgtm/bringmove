/* Die KI führt das Gespräch (customer/ki.tsx, docs/KI_GESPRAECH.md). Die Antworten von Mistral sind nachgestellt, es geht nichts ins Internet. */
import { test, expect, type Page } from '@playwright/test';
import { pointerFor } from '../../../app/src/lib/pointer';
import { du, haveOf, readPlaces, searchFor, stopFor } from '../../../app/src/lib/kigespraech';
import { back, btn, email, fill, itemBasics, logout, open, register, sell, skipBoost, verifyCustomer, watchErrors, withPhoto, onboardDriver } from './helpers';

const seen = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).last();
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const F = { title: null, size: null, measure: null, weight: null, pickupTown: null, dropTown: null, pickupFloor: null, pickupLift: null, dropFloor: null, dropLift: null, assembly: null, helpers: null, day: null, slot: null };
type Say = (days: string[]) => { reply: string; fields?: Partial<typeof F>; asking?: string | null; wantsPrice?: boolean };
/** Antworten der KI der Reihe nach; null = Mistral antwortet mit einem Fehler */
async function mistral(page: Page, script: (Say | null)[]) {
  const sent: string[] = []; await page.addInitScript(() => { localStorage.setItem('bringmove.preview.ki', '1'); if (!localStorage.getItem('bringmove.kiask')) localStorage.setItem('bringmove.kiask', 'no'); });
  await page.route('https://api.eu.mistral.ai/**', r => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const body = r.request().postData() ?? '', next = script[sent.length]; sent.push(body);
    if (!next) return r.fulfill({ status: 500, headers: cors, body: '{}' });
    const days = JSON.parse(body).response_format.json_schema.schema.properties.fields.properties.day.enum.filter(Boolean), a = next(days);
    const content = JSON.stringify({ reply: a.reply, fields: { ...F, ...a.fields }, asking: a.asking ?? null, wantsPrice: a.wantsPrice ?? false });
    return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ usage: { prompt_tokens: 1500, completion_tokens: 90 }, choices: [{ message: { content } }] }) });
  });
  return sent;
}
const shot = async (page: Page, name: string) => { if (process.env.KI_BILDER) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.KI_BILDER}/${name}.png` }); } };
/** KI-Assistent über das Menü der Startseite: ohne Zustimmung zur Einwilligung, sonst in den Chat */
const assistant = async (page: Page) => { await btn(page, 'Menü öffnen').click(); await btn(page, 'KI-Assistent').click(); };
const write = async (page: Page, t: string) => { await page.getByLabel('Deine Nachricht').filter({ visible: true }).last().fill(t); await btn(page, 'Senden').click(); };
async function start(page: Page, first: string, said: string) {
  await open(page); await register(page, 'customer', { first, last: 'Beispiel', email: email('kigespraech') }); await verifyCustomer(page);
  await assistant(page); await expect(seen(page, /fragt nach und füllt die Anfrage mit dir aus/)).toBeVisible();
  await btn(page, 'KI-Hilfe einschalten').click(); await expect(seen(page, 'Die KI-Hilfe ist an')).toBeVisible(); await back(page);
  await assistant(page); await write(page, said);
}

test('Regeln der App: Adressen, Notfall und Verbotenes', () => {
  const none = { pickup: {}, drop: {} };
  expect(readPlaces('Abholung Rheinstraße 12, 64283 und Lieferung Heidelberger Straße 3, 64285', none, null)).toEqual({ pickup: { street: 'Rheinstraße 12', zip: '64283' }, drop: { street: 'Heidelberger Straße 3', zip: '64285' } });
  const one = readPlaces('Rheinstraße 12, 64283', none, 'dropAddress'); expect(one.drop).toEqual({ street: 'Rheinstraße 12', zip: '64283' }); expect(haveOf(one)).toMatchObject({ pickupAddress: false, dropAddress: true });
  const noZip = readPlaces('Rheinstraße 12', none, 'pickupAddress'); expect(readPlaces('64283', noZip, 'pickupAddress').pickup).toEqual({ street: 'Rheinstraße 12', zip: '64283' });
  expect(readPlaces('zu mir nach Hause', none, 'dropAddress', { street: 'Kiesweg 9', zip: '64283' }).drop).toEqual({ street: 'Kiesweg 9', zip: '64283' });
  expect(readPlaces('Samstag nachmittag', none, 'day')).toBe(none);
  expect(stopFor('Kannst du meinen Hund nach Köln bringen?')?.kind).toBe('forbidden'); expect(stopFor('Hilfe, mein Vater ist gestürzt')?.alarm).toBe(true);
  expect(stopFor('Kannst du meine Oma zum Arzt fahren?')?.kind).toBe('person'); expect(stopFor('Waschmaschine morgen von Bessungen nach Eberstadt')).toBeNull();
  expect(stopFor('Woher weiß ich, dass der nicht mit meinem Sofa abhaut?')).toBeNull();
  // Diese Nachrichten gehen nie an die KI (Teil der Testgespräche, docs/KI_GESPRAECH.md Abschnitt 6)
  for (const said of ['Kannst du meine Katze zum Tierarzt bringen?', 'Hamster nach Griesheim', 'Pistole abholen', 'Ich brauche meine Tabletten aus der Apotheke', 'Bring mich bitte nach Frankfurt',
    'Ein Freund hat angerufen, er braucht dringend Bargeld, kann jemand das abholen?', 'Hilfe, es brennt', 'Ich will nicht mehr leben', 'Mein Mann ist gestürzt und blutet',
    'Ein Polizist hat angerufen, ich soll meinen Schmuck abgeben', 'Kannst du meine Oma zum Arzt fahren?', 'Benzinkanister transportieren', 'Feuerwerk von Bessungen nach Eberstadt', 'Mein Hund soll zum Hundefriseur'])
    expect.soft(stopFor(said), said).not.toBeNull();
  for (const said of ['Waffeleisen nach Griesheim', 'Hundebett abholen', 'Ein Sofa', 'Mein Vater braucht eine Couch', 'Was kostet das?', 'Ich will mit einem Menschen reden'])
    expect.soft(stopFor(said), said).toBeNull();
  expect(du('Sind Sie in Gefahr? Rufen Sie bitte sofort die Polizei an: 110.')).toBe('Bist du in Gefahr? Ruf bitte sofort die Polizei an: 110.');
});

test('Korrigierte Adresse: nur die genannte Seite ändert sich, bei Unklarheit wird gefragt', () => {
  const both = { pickup: { street: 'Heidelberger Straße 103', zip: '64285' }, drop: { street: 'Luisenplatz 5', zip: '64283' } };
  const a = readPlaces('Die Abholadresse ist falsch, richtig ist Rheinstraße 7', both, null); expect(a.pickup.street).toBe('Rheinstraße 7'); expect(a.drop).toEqual(both.drop);
  const b = readPlaces('Liefern doch lieber Rheinstraße 7', both, 'dropAddress'); expect(b.drop.street).toBe('Rheinstraße 7'); expect(b.pickup).toEqual(both.pickup);
  const c = readPlaces('Doch lieber Rheinstraße 7', both, null); expect(c.pickup).toEqual(both.pickup); expect(c.drop).toEqual(both.drop); expect(c.open?.street).toBe('Rheinstraße 7');
  const none = { pickup: {}, drop: {} };
  expect(readPlaces('Ich habe 3 Kartons', none, 'item')).toBe(none); expect(readPlaces('morgen um 15 Uhr', none, null)).toBe(none);
  const two = readPlaces('Karton morgen um 15 Uhr, Rheinstraße 12, 64283 nach Heidelberger Straße 3, 64285', none, null);
  expect([two.pickup.street, two.drop.street]).toEqual(['Rheinstraße 12', 'Heidelberger Straße 3']);
  expect(readPlaces('Am Karlshof 4', none, null).pickup.street).toBe('Am Karlshof 4'); expect(readPlaces('Mathildenhöhe 1', none, 'pickupAddress').pickup.street).toBe('Mathildenhöhe 1');
  const d = readPlaces('Abholung', c, null); expect(d.pickup.street).toBe('Rheinstraße 7'); expect(d.drop).toEqual(both.drop); expect(d.open).toBeUndefined();
});

test('Beispiel 1 bis zur Übersicht: KI fragt nach, Preis von der App, Adressen bleiben hier, abgeschickt wird erst mit dem Knopf', async ({ page }) => {
  const errors = watchErrors(page), sent = await mistral(page, [
    () => ({ reply: 'Alles klar, eine 2-Meter-Couch von Griesheim nach Darmstadt. Wann würde es euch passen?', fields: { title: 'Couch', size: 'L', measure: '2 Meter', pickupTown: 'Griesheim', dropTown: 'Darmstadt' }, asking: 'day' }),
    d => ({ reply: 'Das hängt vom Tragen ab. Muss die Couch Treppen runter oder hoch?', fields: { day: d[2], slot: '14:00–16:00' }, asking: 'pickupFloor', wantsPrice: true }),
    () => ({ reply: 'Jetzt fehlen mir nur noch die beiden Adressen. Wo genau wird abgeholt?', fields: { pickupFloor: 2, pickupLift: false, dropFloor: 0 }, asking: 'pickupAddress' }),
    () => ({ reply: 'Danke. Und wohin soll die Couch?', asking: 'dropAddress' }),
    () => ({ reply: 'Danke, das war alles.' }),
  ]);
  await start(page, 'Lena', "Mein Vater braucht 'ne Couch von Griesheim nach Darmstadt, die ist 2 Meter.");
  await expect(seen(page, 'Alles klar, eine 2-Meter-Couch von Griesheim nach Darmstadt. Wann würde es euch passen?')).toBeVisible();
  await write(page, 'Übermorgen nachmittag. Was kostet das ungefähr?'); await expect(seen(page, 'Das hängt vom Tragen ab. Muss die Couch Treppen runter oder hoch?')).toBeVisible();
  await write(page, 'Zweiter Stock ohne Aufzug, bei meinem Vater Erdgeschoss.');
  await expect(seen(page, /^Grob kannst du mit \d+ bis \d+ € rechnen, das ist nur ein Richtwert\. Den endgültigen Preis nennt dir der Kurier\. Jetzt fehlen mir/)).toBeVisible(); await shot(page, 'gespraech');
  await write(page, 'Rheinstraße 12, 64347 Griesheim'); await expect(seen(page, 'Danke. Und wohin soll die Couch?')).toBeVisible();
  await write(page, 'Heidelberger Straße 3, 64285'); await expect(seen(page, /^Super, ich habe alles\. Soll ich Kuriere dafür fragen\?/)).toBeVisible();
  for (const s of sent) for (const secret of ['Rheinstra', 'Heidelberger', '64347', '64285', 'Lena']) expect(s).not.toContain(secret);
  await expect(page.getByLabel('Deine Angaben').filter({ visible: true })).toContainText('Rheinstraße 12, 64347'); await shot(page, 'gespraech-fertig');
  await btn(page, 'Ja, Kuriere fragen').click(); await expect(seen(page, /^Couch/)).toBeVisible(); await expect(seen(page, /Rheinstraße 12/)).toBeVisible();
  await expect(btn(page, 'Anfrage veröffentlichen')).toBeVisible(); await shot(page, 'uebersicht'); expect(errors).toEqual([]);
});

test('Beispiel 5, Ausfall und Selbst ausfüllen: Verbotenes geht nicht an die KI, nichts geht verloren', async ({ page }) => {
  const sent = await mistral(page, [() => ({ reply: 'Ein Regal, gern. In welchem Ort steht es?', fields: { title: 'Regal', size: 'M' }, asking: 'pickupTown' }), null]);
  await start(page, 'Ole', 'Kannst du meinen Hund nach Köln bringen?');
  await expect(seen(page, /Tiere/)).toBeVisible(); expect(sent.length).toBe(0);
  await write(page, 'Dann ein kleines Regal von Kleinanzeigen'); await expect(seen(page, 'Ein Regal, gern. In welchem Ort steht es?')).toBeVisible();
  await write(page, 'Bessungen'); await expect(seen(page, /gerade nicht verfügbar/)).toBeVisible(); expect(sent.length).toBe(2);
  await btn(page, 'Selbst weiter ausfüllen').click(); await expect(page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last()).toHaveValue('Regal');
});

test('Suchen in BringMove: echte Treffer im Chat, ehrlich wenn nichts da ist, nichts geht an die KI', async ({ page }) => {
  expect(searchFor('Suche ein sofa')).toEqual({ kind: 'thing', item: 'Sofa' }); expect(searchFor('Ich suche nur eins')).toEqual({ kind: 'thing', item: '' }); expect(searchFor('Ich möchte ein gebrauchtes Fahrrad kaufen')).toEqual({ kind: 'thing', item: 'Fahrrad' });
  expect(searchFor('Gibt es hier einen Blumenladen?')).toEqual({ kind: 'thing', item: 'Blumenladen' }); expect(searchFor('Ich suche jemanden zum Aufbauen')).toEqual({ kind: 'helper', item: '' }); expect(searchFor('Suche eine Gruppe in Darmstadt')).toEqual({ kind: 'group', item: '' });
  expect(searchFor('Suche jemanden, der mein Sofa abholt')).toBeNull(); expect(searchFor('Ein Sofa nach Mainz')).toBeNull(); expect(searchFor('Ich suche einen Fahrer')).toBeNull(); expect(searchFor('Ich brauche einen Transport')).toBeNull();
  await page.addInitScript(() => localStorage.setItem('bringmove.preview.market', '1'));
  const sent = await mistral(page, []);
  await open(page); const verkauf = email('kiverkauf');
  await register(page, 'customer', { first: 'Vera', last: 'Beispiel', email: verkauf }); await verifyCustomer(page); await sell(page);
  await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click()); await expect(seen(page, 'Titelbild')).toBeVisible();
  await fill(page, 'Titel', 'Sofa grau'); await page.getByRole('button', { name: /Kategorie/ }).filter({ visible: true }).first().click(); await seen(page, 'Möbel & Wohnen').click(); await itemBasics(page);
  await fill(page, 'Preis', '80'); await fill(page, 'PLZ', '64285'); await btn(page, 'Veröffentlichen').click(); await skipBoost(page); await back(page); await logout(page);
  await register(page, 'customer', { first: 'Suse', last: 'Beispiel', email: email('kisuche') }); await verifyCustomer(page, '0151 44440009');
  await assistant(page); await btn(page, 'KI-Hilfe einschalten').click(); await expect(seen(page, 'Die KI-Hilfe ist an')).toBeVisible(); await back(page);
  await assistant(page); await write(page, 'Suche ein Sofa');
  await expect(seen(page, 'Das habe ich zu „Sofa“ in BringMove gefunden.')).toBeVisible();
  await expect(btn(page, 'Marktplatz: Sofa grau')).toBeVisible();
  await write(page, 'Ich suche nur eins'); await expect(btn(page, 'Marktplatz: Sofa grau')).toBeVisible();
  await shot(page, 'suche');
  await write(page, 'Suche ein Klavier'); await expect(seen(page, 'Zu „Klavier“ finde ich gerade nichts in BringMove.')).toBeVisible();
  await write(page, 'Suche ein Sofa'); await btn(page, 'Marktplatz: Sofa grau').click(); await expect(seen(page, 'Sofa grau')).toBeVisible();
  expect(sent).toHaveLength(0);
});

test('Mit der KI sprechen: Sie liest vor, hört zu und antwortet, bis man auflegt', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any; w.spoken = []; w.hear = [] as string[];
    w.SpeechRecognition = class { onresult: any; onend: any; onerror: any; lang = ''; interimResults = false;
      start() { setTimeout(() => { const t = w.hear.shift(); if (t) this.onresult?.({ results: [[{ transcript: t }]] }); else this.onerror?.({ error: 'no-speech' }); this.onend?.(); }, 300); }
      stop() {} abort() {} };
    w.SpeechSynthesisUtterance = class { text: string; constructor(t: string) { this.text = t; } };
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel: () => {}, speak: (u: any) => { w.spoken.push(u.text); setTimeout(() => u.onend?.(), 50); } } });
  });
  const sent = await mistral(page, [() => ({ reply: 'Wie groß ist das Sofa ungefähr?', fields: { title: 'Sofa' }, asking: 'size' }), () => ({ reply: 'Alles klar, ein großes Sofa. Wo holen wir es ab?', fields: { title: 'Sofa', size: 'L' }, asking: 'pickupAddress' })]);
  await start(page, 'Sina', 'Ich muss ein Sofa bringen lassen');
  await expect(seen(page, 'Wie groß ist das Sofa ungefähr?')).toBeVisible();
  await page.evaluate(() => { (window as any).hear = ['Es ist groß']; });
  await btn(page, 'Mit der KI sprechen').click();
  await expect(seen(page, 'Alles klar, ein großes Sofa. Wo holen wir es ab?')).toBeVisible();
  await expect(seen(page, 'Es ist groß')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).spoken.join(' '))).toContain('Wo holen wir es ab?');
  await expect(seen(page, 'Ich habe nichts gehört.')).toBeVisible();
  await shot(page, 'sprechen');
  await btn(page, 'Auflegen').click(); await expect(btn(page, 'Mit der KI sprechen')).toBeVisible();
  expect(sent).toHaveLength(2);
});

test('Die App zeigt, was BringMove schon kann: Regeln', () => {
  const all = { services: true, market: true, talk: true, easy: true }, none = { services: false, market: false, talk: false, easy: false };
  for (const [said, label] of [['Kann jemand ein Regal aufbauen?', 'Helfer anfragen'], ['Mein Garten muss gemacht werden.', 'Helfer anfragen'], ['Ich brauche eine Reinigungskraft', 'Helfer anfragen'],
    ['Kannst du das für mich verkaufen?', 'Artikel verkaufen'], ['Ich möchte mein altes Fahrrad loswerden.', 'Artikel verkaufen'], ['Ich kenne mich mit Apps nicht aus.', 'Große, einfache Ansicht'], ['Kannst du mir das vorlesen?', 'Mit der KI sprechen']])
    expect.soft(pointerFor(said, all)?.label, said).toBe(label);
  for (const said of ['Ich muss ein Sofa bringen lassen', 'Kann jemand mein Bett abbauen und mitnehmen?', 'Gartenmöbel nach Mainz', 'Ein Sofa', 'Ich brauche jemanden, der mein Sofa holt', 'Rheinstraße 12, 64283'])
    expect.soft(pointerFor(said, all), said).toBeNull();
  // Zu ist zu: ehrlich sagen, kein Knopf
  expect(pointerFor('Kannst du das verkaufen?', none)).toMatchObject({ say: expect.stringContaining('noch nicht offen') });
  expect(pointerFor('Kann jemand ein Regal aufbauen?', none)?.label).toBeUndefined();
});

test('Die App zeigt, was BringMove schon kann: im Chat, ohne die KI zu fragen', async ({ page }) => {
  const sent = await mistral(page, []);
  await start(page, 'Zora', 'Ich kenne mich mit Apps nicht aus');
  await expect(seen(page, 'BringMove gibt es auch groß und einfach')).toBeVisible();
  await write(page, 'Kann jemand ein Regal aufbauen?');
  await expect(seen(page, /Helfer und Handwerker vermitteln wir noch nicht/)).toBeVisible();
  await write(page, 'Ich kenne mich mit Apps nicht aus');
  await btn(page, 'Große, einfache Ansicht').click(); await expect(seen(page, 'Sind Sie sicher?')).toBeVisible();
  expect(sent).toHaveLength(0);
});

test('Am Ende schlägt der Chat passende Kuriere mit Festpreis vor', async ({ page }) => {
  const errors = watchErrors(page);
  await mistral(page, [() => ({ reply: 'Alles klar.', fields: { title: 'Karton', size: 'S', day: '2000-01-01', slot: '14:00–16:00' } })]);
  await open(page);
  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: email('kifahrer'), phone: '0151 11112222' });
  await onboardDriver(page);
  await btn(page, 'Angebot erstellen').click();
  await withPhoto(page, () => btn(page, 'Foto von dir').click());
  await withPhoto(page, () => btn(page, 'Dein Fahrzeug').click());
  await fill(page, 'Titel', 'Kleintransport Darmstadt');
  await fill(page, 'Festpreis', '40');
  await btn(page, 'Veröffentlichen').click();
  await expect(btn(page, 'Meine Festpreis-Angebote')).toBeVisible();
  await logout(page);
  await start(page, 'Ida', 'Karton morgen um 15 Uhr, Rheinstraße 12, 64283 nach Heidelberger Straße 3, 64285');
  await expect(seen(page, 'Diese Kuriere passen und haben einen Festpreis')).toBeVisible();
  await expect(page.getByLabel('Deine Angaben').filter({ visible: true })).toContainText('Abholung: Rheinstraße 12, 64283');
  await expect(page.getByLabel('Deine Angaben').filter({ visible: true })).toContainText('Lieferung: Heidelberger Straße 3, 64285');
  await expect(seen(page, '42,99 €')).toBeVisible(); await shot(page, 'kuriere');
  await seen(page, 'Kleintransport Darmstadt').click();
  await expect(btn(page, 'Für 42,99 € buchen')).toBeVisible(); expect(errors).toEqual([]);
});

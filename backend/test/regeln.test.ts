/* Gemeinsame Regeln (regeln.ts): verbotene Gegenstände, Kennzeichen, Ankunft am Abholort vor dem Termin (App-Test 25.12.2026) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { createTestAccounts, TEST_ACCOUNTS, TEST_PASSWORD } = await import('./fixtures.ts');
const { run, one, now } = await import('../src/db.ts');
const { birthDateProblem, forbiddenItem, itemRule, plateFormat } = await import('../src/regeln.ts');
const { slotStart, slotEnd, berlinDate, addDays } = await import('../src/domain.ts');
const { riskCheck } = await import('../src/market.ts');
const { EARLY_PICKUP_MIN } = await import('../src/orders.ts');
const app = await buildApp();
createTestAccounts();
const call = async (method: string, url: string, token?: string, payload?: any) => {
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.statusCode, body: r.json() as any };
};
const login = async (i: number) => (await call('POST', '/auth/login', undefined, { email: TEST_ACCOUNTS[i].email, password: TEST_PASSWORD })).body.token as string;
const k = await login(0), f = await login(1);
await call('POST', '/driver/online', f, { online: true });
const base = { category: 'Möbel', size: 'S', pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', dropStreet: 'Rheinstraße 5', dropZip: '64283' };
const tomorrow = addDays(berlinDate(), 1);
async function booked(title: string) {
  run("UPDATE orders SET status = 'cancelled' WHERE status IN ('confirmed','at_pickup')"); // ein Kurier hat je Zeitfenster nur eine Fahrt
  const o = (await call('POST', '/orders', k, { ...base, title, date: tomorrow, slot: '10:00–12:00' })).body;
  await call('POST', `/orders/${o.id}/offer`, f, { price: 20 });
  const offer = (await call('GET', `/orders/${o.id}/offers`, k)).body[0];
  const r = await call('POST', `/orders/${o.id}/offers/${offer.id}/accept`, k, { withdrawalConsent: true });
  assert.equal(r.body.status, 'confirmed', JSON.stringify(r.body));
  return o.id as string;
}

test('Nachtest 25.12.2026: gesperrte Wörter auch verkleidet, harmlose Gegenstände bleiben erlaubt', async () => {
  const no = ['Kalaschnikow', 'Colt', 'Glock', 'Patronen', 'Schwarzpulver', 'Molotow', 'Autogas', 'Lackverdünner', 'Crystal Meth', 'Koks', 'Weed', 'Speed', 'LSD', 'MDMA', 'Viagra', 'Python', 'Hähnchen', 'Lasagne', 'Bier', 'Schnaps', 'Zigaretten', 'Leiche', 'P1stole', 'P i s t o l e',
    'P.i.s.t.o.l.e', 'Pi stole', 'AK-47', 'Molotov Cocktail', 'Glock 17', 'Kasten Bier', 'Stange Zigaretten', 'Königspython', 'M.D.M.A'];
  for (const t of no) assert.equal(itemRule(t)?.kind, 'block', t);
  const yes = ['Messerblock', 'Vogelkäfig', 'Gasgrill', 'Biertisch', 'Bierzeltgarnitur', 'IKEA Lack Tisch', 'Druckerpatronen', 'Python Buch', 'Speed Bike', 'Weinregal', 'Kaffeemaschine', '3er Sofa', 'TV 55 Zoll', 'Waschmaschine 7kg', 'L Sofa', 'Kratzbaum für Katzen', 'Käfig für Hamster', 'Lego Python', 'Aschenbecher', 'Kugelgrill', 'Karton S M L', 'PS5', 'A4 Papier'];
  for (const t of yes) assert.equal(itemRule(t), null, t);
  // Der Server lehnt sie auch in einer Anfrage ab, nicht nur das Formular
  for (const title of ['P1stole', 'P i s t o l e', 'Kasten Bier']) assert.equal((await call('POST', '/orders', k, { ...base, title, date: tomorrow, slot: '10:00–12:00' })).status, 400, title);
});

test('Abholcode-Meldung: einfache Ansicht mit „Sie“ und ohne Kleinanzeigen', async () => {
  const last = () => one("SELECT title, body FROM notifications WHERE type = 'pickup_code' ORDER BY rowid DESC LIMIT 1")!;
  await booked('Stehlampe'); assert.match(last().body, /Verkäufer/);
  await call('PATCH', '/me', k, { settings: { easy: true } });
  await booked('Sessel'); assert.match(last().body, /^Geben Sie Ihren Abholcode für „Sessel“ der Person, bei der abgeholt wird\./); assert.doesNotMatch(last().title + last().body, /Kleinanzeigen|Verkäufer/);
  await call('PATCH', '/me', k, { settings: { easy: false } });
});

test('Bargeld ist nicht transportierbar, Reden über Barzahlung bleibt erlaubt', async () => {
  for (const t of ['Bargeld', 'Geld', '500 Euro Bargeld', 'Umschlag mit Bargeld', 'Tasche voller Geld', 'Bar-Geld', 'Ich möchte Bargeld transportieren']) assert.equal(itemRule(t)?.group, 'cash', t);
  for (const t of ['Spielgeld', 'Geldbörse', 'Geldschrank', 'Monopoly Geld', 'Banknoten Sammlung', 'Münzsammlung', 'Nur Bargeld', 'Ich zahle mit Bargeld', 'Geld ist knapp, was kostet das?', 'Sofa, Bezahlung mit Bargeld']) assert.equal(itemRule(t), null, t);
  assert.equal((await call('POST', '/orders', k, { ...base, title: 'Umschlag mit Bargeld', date: tomorrow, slot: '10:00–12:00' })).status, 400);
  assert.equal(riskCheck('Sofa', 'Bargeld'), null);
});

test('App und Backend benutzen genau dieselben Regeln', () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
  assert.equal(read('../../app/src/lib/regeln.ts'), read('../src/regeln.ts'), 'app/src/lib/regeln.ts und backend/src/regeln.ts müssen gleich sein');
});

test('Erlaubte Gegenstände, die früher an einem Wortteil gescheitert sind', () => {
  for (const x of ['Waffeleisen', 'Hundebett', 'Hunde-Bett', 'Hunde Bett', 'Hundebox', 'Hundehütte', 'Katzenbaum', 'Katzen Kratzbaum', 'Kratzbaum für Katzen', 'Bett für meinen Hund', 'Transportbox für kleine Hunde',
    'Sortierregal', 'Sortiertisch', 'Stofftier', 'Plüschtiere', 'Kuscheltier', 'Bild mit Hund', 'Möbelhund', 'Medikamentenschrank', 'Waffenschrank', 'Lebensmittelregal', 'Tierbett', 'Klavier', 'Barhocker', 'Hunderter-Karton', 'Tapeziertisch', 'Rentierfigur aus Holz', 'Hundetransportbox', 'Tiertransportbox'])
    assert.equal(forbiddenItem(x), false, `${x} ist erlaubt`);
});
test('Echte Verbote bleiben gesperrt', () => {
  for (const x of ['Hund', 'hunde', 'Mein Hund', 'Katze', '2 Katzen', 'Schäferhund', 'Hauskatze', 'Hund mit Hundebett', 'Hund und Katze', 'Haustier', 'Tiere', 'Lebendes Tier', 'Hundewelpen', 'Hund-Transport', 'Hundetransport', 'Katzentransporte', 'Tiertransport',
    'Waffe', 'Waffen', 'Schusswaffe', 'Waffenteile', 'Munition', 'Munitionskiste', 'Feuerwerk', 'Feuerwerkskörper', 'Benzin', 'Benzinkanister', 'Gasflasche', 'Gasflaschen 11 kg', 'Gefahrgut', 'Gefahrstoffe', 'Lebensmittel', 'Tiefkühl-Lebensmittel', 'Medikamente', 'MEDIKAMENT', 'Sofa und Munition'])
    assert.equal(forbiddenItem(x), true, `${x} bleibt gesperrt`);
});
test('App-Test-Beispiele: Pistole bis Pizza sind gesperrt, „Messer“ wird nachgefragt', () => {
  for (const x of ['Pistole', 'Gewehr', 'Luftgewehr', 'Schreckschusspistole', 'Revolver', 'Kampfmesser', 'Böller', 'Chinaböller', 'Propangas', 'Propangasflasche', 'Campinggas', 'Gaskartuschen', 'Welpe', 'Welpen', 'Hamster', 'Goldhamster', '2 Kaninchen', 'Kokain', 'Heroin', 'Tabletten', 'Kopfschmerztabletten', 'Pizza', 'Tiefkühlpizza', 'Sofa und Pistole'])
    assert.equal(itemRule(x)?.kind, 'block', `${x} ist gesperrt`);
  for (const x of ['Messer', 'Messerset', 'Taschenmesser', 'Schwert', 'Softair', 'Spielzeug Pistole', 'Leuchtpistole', 'Pferd', 'Zierfische', 'Torte', 'Vitamintabletten', 'Benzinrasenmäher'])
    assert.equal(itemRule(x)?.kind, 'ask', `${x} wird nachgefragt`);
  for (const x of ['Waffeleisen', 'Hundebett', 'Katzenbaum', 'Sortierregal', 'Stofftier', 'Heißklebepistole', 'Massagepistole', 'Spielzeug-Pistole', 'Messerblock', 'Küchenmesser', 'Entfernungsmesser', 'Rasenmähermesser', 'Hamsterkäfig', 'Hamster Käfig', 'Käfig für Hamster', 'Welpenbett', 'Weidenkätzchen', 'Schaukelpferd', 'Pizzaofen', 'Pizza Ofen', 'Pizzakartons', 'Spülmaschinentabletten', 'Tablettenbox', 'Gasgrill', 'Bollerwagen', 'Kuchenform', 'Eisschrank', 'Essentisch', 'Esstisch', 'Drogerieschrank', 'Tierbild', 'Gewehrschrank', 'Bett', 'Kühlschrank', 'Umzugskartons', 'Fahrrad', 'Kristallglas'])
    assert.equal(itemRule(x), null, `${x} ist erlaubt`);
});
test('Unklarer Gegenstand: mit Bestätigung geht die Anfrage durch, ohne sieht das Team sie an', async () => {
  const reports = () => one("SELECT COUNT(*) n FROM reports WHERE details LIKE 'Automatisch erkannt: Gegenstand%'")!.n as number;
  const send = (extra = {}) => call('POST', '/orders', k, { ...base, title: 'Messer', date: tomorrow, slot: '10:00–12:00', ...extra });
  assert.equal((await send({ itemOk: true })).status, 200); assert.equal(reports(), 0);
  assert.equal((await send()).status, 200, 'ältere App wird nicht ausgesperrt'); assert.equal(reports(), 1);
  assert.equal((await send({ title: 'Pistole', itemOk: true })).body.error, 'prohibited', 'Gesperrtes lässt sich nicht bestätigen');
});
test('Marktplatz: gleiche Regel, ganze Wörter; Unklares geht ans Team', () => {
  const r = (t: string, d = '') => { try { return riskCheck(t, d); } catch (e: any) { return e.code ?? e.error ?? 'fail'; } };
  const hard = r('Schreckschusspistole');
  assert.ok(hard && !String(hard).startsWith('Artikel'), String(hard));
  for (const [t, d] of [['Pistole', ''], ['Kokain', ''], ['Hamster', ''], ['Pizza', ''], ['Tabak', ''], ['Personalausweis', ''], ['Uhr', 'Replika, top'], ['Tasche', 'gefälscht'], ['Kiste', 'mit Munition'], ['Korb', 'Welpen abzugeben'], ['Käfig', 'mit lebendem Tier? nein, lebende Tiere']])
    assert.equal(r(t, d), hard, `${t} ${d} gesperrt`);
  for (const [t, d] of [['Messer', ''], ['Regal', 'Abholung nur mit Ausweis'], ['Kühlschrank', 'war für Alkohol gedacht']]) assert.match(String(r(t, d)), /^Artikel bitte ansehen/, t);
  for (const [t, d] of [['Waffeleisen', ''], ['Hundebett', 'Nichtraucherhaushalt, ein Hund'], ['Tabakdose', ''], ['Schnapsgläser', ''], ['Weidenkätzchen', ''], ['Medikamentenschrank', ''], ['Sofa', 'alkoholfreier Haushalt, Pizza hatte nie eine Chance']]) assert.equal(r(t, d), null, t);
});

test('Geburtsdatum: echtes Kalenderdatum, 18 bis 100 Jahre', () => {
  const p = (d: string) => birthDateProblem(d, '2026-12-25')?.code ?? null;
  for (const d of ['12.03.1994', '29.02.2004', '25.12.2008', '26.12.1925']) assert.equal(p(d), null, d);
  for (const d of ['31.02.1990', '99.99.9999', '01.01.1800', '01.01.2030', '29.02.2001', '24.12.1925', '1.1.1990', '', '00.01.1990']) assert.equal(p(d), 'validation', d);
  for (const d of ['01.01.2015', '26.12.2008']) assert.equal(p(d), 'too_young', d);
});
test('Geburtsdatum: der Server lehnt ab, bevor er die Fotos ansieht', async () => {
  const d = (await call('POST', '/auth/register', undefined, { role: 'driver', firstName: 'Neu', lastName: 'Kurier', email: 'neu-geburt@test.de', password: 'Test-1234567', phone: '0151 23456789', acceptTerms: true }));
  const token = d.body.token as string; assert.ok(token, JSON.stringify(d.body));
  run('UPDATE users SET email_verified = 1, phone_verified = 1 WHERE email = ?', 'neu-geburt@test.de');
  for (const [birthDate, code] of [['31.02.1990', 'validation'], ['01.01.1800', 'validation'], ['01.01.2030', 'validation'], ['01.01.2015', 'too_young'], ['12.03.1994', 'photos']])
    assert.equal((await call('POST', '/driver/onboarding', token, { firstName: 'Neu', lastName: 'Kurier', birthDate })).body.error, code, birthDate);
});
test('Die Regel gilt auch beim Anlegen einer Anfrage, für Titel und einzelne Gegenstände', async () => {
  assert.equal((await call('POST', '/orders', k, { ...base, title: 'Waffeleisen', date: tomorrow, slot: '10:00–12:00' })).status, 200);
  assert.equal((await call('POST', '/orders', k, { ...base, title: 'Schusswaffe', date: tomorrow, slot: '10:00–12:00' })).body.error, 'prohibited');
  const items = (name: string) => [{ name: 'Sessel', quantity: 1, size: 'S' }, { name, quantity: 1, size: 'S' }];
  assert.equal((await call('POST', '/orders', k, { ...base, title: 'x', items: items('Hundebett'), date: tomorrow, slot: '10:00–12:00' })).status, 200);
  assert.equal((await call('POST', '/orders', k, { ...base, title: 'x', items: items('Hund'), date: tomorrow, slot: '10:00–12:00' })).body.error, 'prohibited');
});

test('Kennzeichen: gültige Formate werden einheitlich geschrieben', () => {
  for (const [a, b] of [['DA-AB 123', 'DA-AB 123'], ['da-ab123', 'DA-AB 123'], ['DA AB 123', 'DA-AB 123'], ['  b - x 1 ', 'B-X 1'], ['DA-AB 123E', 'DA-AB 123E'], ['DA-AB 123 h', 'DA-AB 123H'], ['MTK-A 1', 'MTK-A 1'], ['TÜ-AB 99', 'TÜ-AB 99'], ['LÖ-X 5', 'LÖ-X 5'],
    ['DA-AB 123 04-10', 'DA-AB 123 04-10'], ['DA-AB 123 4/10', 'DA-AB 123 04-10'], ['DA-AB 12H 03–10', 'DA-AB 12H 03-10'], ['DA-AB 12 (11-02)', 'DA-AB 12 11-02'], ['DA-AB 1234', 'DA-AB 1234'], ['MTK-AB 123', 'MTK-AB 123']])
    assert.equal(plateFormat(a), b, a);
});
test('Kennzeichen: Tippfehler und Unsinn werden abgelehnt', () => {
  for (const x of ['DA.U', 'DAAB123', 'DA-123', 'DA-ABC 1', 'DA-AB', 'DA-AB 0', 'DA-AB 012', 'DA-AB 12345', 'MTK-AB 1234', '1234', 'ABCD-A 1', 'DA-AB 12X', 'DA-AB 123 13-02', 'DA-AB 123 04-04', 'DA-ÄB 1', '', '   ', 'keins'])
    assert.equal(plateFormat(x), null, x);
});
test('Fahrzeug ändern: ungültiges Kennzeichen gibt eine verständliche Meldung, gespeichert wird einheitlich', async () => {
  const bad = await call('PATCH', '/driver/vehicle', f, { type: 'Transporter', plate: 'DA.U' });
  assert.equal(bad.status, 400); assert.equal(bad.body.error, 'plate'); assert.match(bad.body.message, /Fahrzeugschein/);
  const row = () => one("SELECT d.vehicle_plate, d.verification FROM drivers d JOIN users u ON u.id = d.user_id WHERE u.email = ?", TEST_ACCOUNTS[1].email)!;
  assert.equal(row().vehicle_plate, 'DA-T 1', 'unverändert');
});

test('slotStart: Beginn des Zeitfensters in Berliner Zeit, auch nach einer Verspätung', () => {
  assert.equal(slotStart('2026-07-01', '10:00–12:00'), Date.parse('2026-07-01T10:00:00+02:00'));
  assert.equal(slotStart('2026-12-28', '08:00–10:00'), Date.parse('2026-12-28T08:00:00+01:00'));
  assert.equal(slotStart('2026-12-28', 'ab 12:30'), Date.parse('2026-12-28T12:30:00+01:00'));
  assert.equal(slotEnd('2026-07-01', '10:00–12:00'), Date.parse('2026-07-01T12:00:00+02:00'));
});
test('„Ich bin am Abholort“: lange vor dem Termin nur mit ausdrücklicher Bestätigung', async () => {
  const oid = await booked('Kommode früh');
  const view = (await call('GET', `/orders/${oid}`, f)).body;
  assert.equal(view.arriveFrom, slotStart(tomorrow, '10:00–12:00') - EARLY_PICKUP_MIN * 60_000);
  assert.equal((await call('GET', `/orders/${oid}`, k)).body.arriveFrom, undefined, 'nur für den Kurier');
  const r = await call('POST', `/orders/${oid}/arrive-pickup`, f);
  assert.equal(r.status, 409); assert.equal(r.body.error, 'too_early'); assert.match(r.body.message, /10:00–12:00 Uhr/);
  assert.equal((await call('GET', `/orders/${oid}`, k)).body.status, 'confirmed', 'Status bleibt');
  assert.equal((await call('POST', `/orders/${oid}/arrive-pickup`, f, { early: 'ja' })).status, 409, 'nur true zählt');
  assert.equal((await call('POST', `/orders/${oid}/arrive-pickup`, f, { early: true })).body.status, 'at_pickup');
  const n = (await call('GET', '/notifications', k)).body.find((x: any) => x.type === 'at_pickup');
  assert.match(n.body, /Früher als vereinbart/);
});
test('Ab 60 Minuten vor dem Zeitfenster und bei Sofort-Transporten geht es ohne Rückfrage', async () => {
  const hm = (ts: number) => new Date(ts).toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
  const at = async (title: string, start: number) => {
    const oid = await booked(title);
    run('UPDATE orders SET win_date = ?, win_slot = ? WHERE id = ?', berlinDate(start), `ab ${hm(start)}`, oid);
    return { ...(await call('POST', `/orders/${oid}/arrive-pickup`, f)), oid };
  };
  assert.equal((await at('Stuhl gleich', now() + 50 * 60_000)).status, 200);
  const early = await at('Stuhl später', now() + 75 * 60_000);
  assert.equal(early.body.error, 'too_early');
  run('INSERT INTO order_express (order_id, offer_deadline_at, window_end_at, created_at) VALUES (?,?,?,?)', early.oid, now(), now() + 7200_000, now());
  assert.equal((await call('GET', `/orders/${early.oid}`, f)).body.arriveFrom, null);
  assert.equal((await call('POST', `/orders/${early.oid}/arrive-pickup`, f)).status, 200, 'Sofort-Transport jederzeit');
});

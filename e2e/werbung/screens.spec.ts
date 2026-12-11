/* Werbe-Screenshots: füllt die Browser-Demo über ihre eigene API mit Beispieldaten und nimmt die wichtigsten Bildschirme auf.
 * Alle Personen sind erfunden; Fotos stammen aus website/src/assets/img (KI-Bilder des Eigentümers). Nichts davon landet im Echtbetrieb. */
import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { mkdirSync, readFileSync } from 'node:fs';
import { PASSWORD } from '../tests/app/helpers';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const IMG = ROOT + 'website/src/assets/img/';
const OUT = ROOT + 'marketing/screenshots/';
mkdirSync(OUT, { recursive: true });
const dataUrl = (file: string) => `data:image/${file.endsWith('.webp') ? 'webp' : 'jpeg'};base64,` + readFileSync(IMG + file).toString('base64');

type R = { status: number; body: any };
async function api(page: Page, method: string, url: string, token?: string, body?: any): Promise<any> {
  const r: R = await page.evaluate(async ([m, u, t, b]) => (globalThis as any).BringMoveDemo.request(m, u, t ? { Authorization: `Bearer ${t}` } : {}, b), [method, '/api' + url, token, body] as const);
  if (r.status >= 400) throw new Error(`${method} ${url}: ${JSON.stringify(r.body)}`);
  return r.body;
}
/** Foto hochladen; crop = Ausschnitt [x, y, Breite, Höhe] in Anteilen (für Profilbilder) */
async function upload(page: Page, token: string, file: string, crop?: [number, number, number, number]) {
  let src = dataUrl(file);
  if (crop) src = await page.evaluate(async ([s, c]) => {
    const img = new Image(); img.src = s as string; await img.decode();
    const [x, y, w, h] = c as number[]; const cv = document.createElement('canvas'); cv.width = cv.height = 600;
    cv.getContext('2d')!.drawImage(img, x * img.width, y * img.height, w * img.width, h * img.height, 0, 0, 600, 600);
    return cv.toDataURL('image/jpeg', 0.9);
  }, [src, crop] as const);
  return (await api(page, 'POST', '/uploads', token, { __file: src, mime: 'image/jpeg' })).id as string;
}
let phoneNo = 0;
async function account(page: Page, role: 'customer' | 'driver', first: string, last: string) {
  const email = `${first}.${last}.${Date.now()}@beispiel.de`.toLowerCase();
  const phone = `0151 ${(4200000 + ++phoneNo * 137).toString()}`;
  const { token } = await api(page, 'POST', '/auth/register', undefined, { role, email, password: PASSWORD, acceptTerms: true, firstName: first, lastName: last, phone });
  const { devCode } = await api(page, 'POST', '/me/phone/send-code', token, { phone });
  await api(page, 'POST', '/me/phone/verify', token, { code: devCode });
  return token as string;
}
async function driver(page: Page, first: string, last: string, vehicleModel: string, plate: string) {
  const t = await account(page, 'driver', first, last);
  const up = () => upload(page, t, 'kategorien/k-handy.webp');
  await api(page, 'POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, firstName: first, lastName: last, birthDate: '14.05.1993', vehicleModel, vehiclePlate: plate,
    idPhotoIds: [await up(), await up()], licensePhotoIds: [await up(), await up()], selfiePhotoId: await up() });
  await api(page, 'POST', '/driver/online', t, { online: true });
  return t;
}
const shot = async (page: Page, name: string) => { await page.waitForTimeout(2500); await page.screenshot({ path: OUT + name + '.png' }); };
async function as(page: Page, token: string, path: string) {
  await page.waitForTimeout(600); // Demo speichert verzögert in den Browser-Speicher
  await page.evaluate(t => localStorage.setItem('bringmove.token', t), token);
  await page.goto('/');
  await page.waitForTimeout(2500);
  if (path !== '/') await go(page, path);
}
/** Innerhalb der App navigieren (die Demo lädt ihre Skripte relativ, direkte Unterseiten-Aufrufe gehen nicht) */
async function go(page: Page, path: string) {
  await page.evaluate(p => { history.pushState(null, '', p); window.dispatchEvent(new PopStateEvent('popstate', { state: null })); }, path);
  await page.waitForTimeout(800);
}

test('Werbe-Screenshots', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (globalThis as any).BringMoveDemo);
  await page.evaluate(() => (globalThis as any).BringMoveDemo.ready);
  const meta = await api(page, 'GET', '/meta');
  const day = (n: number) => { const d = new Date(meta.today + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

  /* ---------- Personen ---------- */
  const lena = await account(page, 'customer', 'Lena', 'Becker');
  await api(page, 'POST', '/me/avatar', lena, { uploadId: await upload(page, lena, 'photos/kundin-handy-440.webp', [0.13, 0.065, 0.6, 0.51]) });
  const tarek = await driver(page, 'Tarek', 'Sahin', 'mercedes-sprinter', 'DA-TS 330');
  const jonas = await driver(page, 'Jonas', 'Weber', 'vw-crafter', 'DA-JW 77');
  const mira = await driver(page, 'Mira', 'Hoffmann', 'ford-transit-custom', 'DA-MH 512');

  /* ---------- Erledigte Fahrten mit Bewertungen (für Sterne und Verdienst) ---------- */
  const base = { category: 'Möbel', size: 'M', pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', dropStreet: 'Frankfurter Landstraße 88', dropZip: '64291' };
  const reviews = ['Super freundlich und pünktlich!', 'Alles heil angekommen, gerne wieder.', 'Hat sogar mit in den 3. Stock getragen. Top!', 'Schnell, sauber, unkompliziert.', 'Sehr zu empfehlen.'];
  const history: [string, number, number][] = [[tarek, 9, 5], [jonas, 6, 5], [mira, 4, 5]];
  let k = 0;
  for (const [drv, n] of history) {
    const cust = await account(page, 'customer', ['Anna', 'Paul', 'Sophie', 'Felix', 'Marie', 'Ben'][k % 6], ['Klein', 'Wolf', 'Schäfer', 'Neumann', 'Braun', 'Krüger'][k % 6]);
    for (let i = 0; i < n; i++, k++) {
      const o = await api(page, 'POST', '/orders', cust, { ...base, title: ['Kommode', 'Sessel', 'Waschmaschine', 'Esstisch', 'Fahrrad', 'Bücherregal'][i % 6], date: day(1 + Math.floor(i / 6)), slot: meta.slots[i % 6] });
      await api(page, 'POST', `/orders/${o.id}/offer`, drv, { price: 30 + (i % 4) * 5 });
      const [f] = await api(page, 'GET', `/orders/${o.id}/offers`, cust);
      const c = await api(page, 'POST', `/orders/${o.id}/offers/${f.id}/accept`, cust);
      await api(page, 'POST', `/orders/${o.id}/arrive-pickup`, drv);
      await api(page, 'POST', `/orders/${o.id}/confirm-pickup`, drv, { code: c.pickupCode, photoIds: [await upload(page, drv, 'kategorien/k-handy.webp'), await upload(page, drv, 'kategorien/k-handy.webp')] });
      await api(page, 'POST', `/orders/${o.id}/arrive-dropoff`, drv);
      const { deliveryCode } = await api(page, 'POST', `/orders/${o.id}/reveal-code`, cust);
      await api(page, 'POST', `/orders/${o.id}/confirm-delivery`, drv, { code: deliveryCode, photoIds: [await upload(page, drv, 'kategorien/k-handy.webp'), await upload(page, drv, 'kategorien/k-handy.webp')] });
      await api(page, 'POST', `/orders/${o.id}/rating`, cust, { stars: i === 3 && drv === jonas ? 4 : 5, comment: reviews[k % reviews.length] });
    }
  }

  /* ---------- Lenas Anfragen ---------- */
  // 1) Sofa: offen, drei Angebote
  const sofa = await api(page, 'POST', '/orders', lena, { ...base, title: 'Graues 3-Sitzer-Sofa', size: 'L', weight: 'heavy', helpers: 1, pickupStreet: 'Rheinstraße 45', pickupZip: '64283', dropStreet: 'Lauteschlägerstraße 9', dropZip: '64289', sellerName: 'Familie Schneider', date: day(2), slot: '16:00–18:00', photoIds: [await upload(page, lena, 'kategorien/k-sofa.webp')] });
  await api(page, 'POST', '/notifications/read-all', lena);
  for (const [t, p] of [[jonas, 42], [tarek, 39], [mira, 45]] as const) await api(page, 'POST', `/orders/${sofa.id}/offer`, t, { price: p, helpers: 1 });
  // 2) Sessel: unterwegs mit Tarek (Live-Verfolgung)
  const sessel = await api(page, 'POST', '/orders', lena, { ...base, title: 'Blauer Sessel', pickupStreet: 'Dieburger Straße 120', pickupZip: '64287', dropStreet: 'Lauteschlägerstraße 9', dropZip: '64289', date: day(3), slot: '14:00–16:00', photoIds: [await upload(page, lena, 'kategorien/k-sessel.webp')] });
  await api(page, 'POST', `/orders/${sessel.id}/offer`, tarek, { price: 25 });
  const [sf] = await api(page, 'GET', `/orders/${sessel.id}/offers`, lena);
  const sc = await api(page, 'POST', `/orders/${sessel.id}/offers/${sf.id}/accept`, lena);
  await api(page, 'POST', `/orders/${sessel.id}/arrive-pickup`, tarek);
  await api(page, 'POST', `/orders/${sessel.id}/confirm-pickup`, tarek, { code: sc.pickupCode, photoIds: [await upload(page, tarek, 'kategorien/k-sessel.webp'), await upload(page, tarek, 'photos/sessel-kofferraum-760.webp')] });

  /* ---------- Marktplatz ---------- */
  const sellers = [await account(page, 'customer', 'Julia', 'Schmitt'), await account(page, 'customer', 'David', 'Lang'), await account(page, 'customer', 'Sarah', 'Koch')];
  const items = [
    ['Skandi-Sofa, 3-Sitzer, grau', 'moebel', 'like_new', 280, '64283', 'L', 'kategorien/k-sofa.webp', 'Kaum benutzt, Nichtraucher-Haushalt. Breite 210 cm. Abholung oder Lieferung über BringMove.', { width: 210, height: 85, depth: 90, color: 'Grau' }],
    ['Trekkingrad 28 Zoll, dunkelblau', 'fahrrad', 'good', 190, '64285', 'M', 'kategorien/k-fahrrad.webp', '21 Gänge, Scheibenbremsen, frisch gewartet.', {}],
    ['Samtsessel Navy mit Holzbeinen', 'moebel', 'like_new', 95, '64289', 'M', 'kategorien/k-sessel.webp', 'Sehr bequem, keine Flecken.', { color: 'Blau' }],
    ['Doppelbett Eiche 160×200', 'moebel', 'good', 150, '64287', 'L', 'kategorien/k-bett.webp', 'Massivholz, ohne Matratze. Zerlegbar.', { width: 160, material: 'Eiche' }],
    ['Waschmaschine 7 kg, A+++', 'haushalt', 'good', 160, '64293', 'L', 'kategorien/k-waschmaschine.webp', 'Läuft einwandfrei, 3 Jahre alt.', { works: 'Ja' }],
    ['Esstisch Massivholz, 160 cm', 'moebel', 'good', 120, '64295', 'L', 'kategorien/k-tisch.webp', 'Leichte Gebrauchsspuren, sehr stabil.', { width: 160, material: 'Holz' }],
  ] as const;
  const ids: string[] = [];
  for (const [i, [title, category, condition, price, zip, size, img, description, attrs]] of items.entries()) {
    const s = sellers[i % 3];
    const it = await api(page, 'POST', '/market/items', s, { title, category, condition, price, priceType: i === 2 ? 'negotiable' : 'fixed', zip, size, description, attrs, pickup: true, bringmove: true, imageIds: [await upload(page, s, img)] });
    ids.push(it.id);
  }
  await api(page, 'PUT', `/market/favorites/${ids[0]}`, lena).catch(() => {});
  // Chat zwischen Lena und der Verkäuferin des Sofas
  const thread = `item:${ids[0]}:${(await api(page, 'GET', '/me', lena)).id}`;
  await api(page, 'POST', `/threads/${thread}/messages`, lena, { body: 'Hallo! Ist das Sofa noch zu haben?' });
  await api(page, 'POST', `/threads/${thread}/messages`, sellers[0], { body: 'Hi Lena, ja, ist noch da 😊' });
  await api(page, 'POST', `/threads/${thread}/messages`, lena, { body: 'Super! Ich würde es nehmen und den Transport über BringMove buchen. Passt dir Samstag?' });
  await api(page, 'POST', `/threads/${thread}/messages`, sellers[0], { body: 'Samstag passt perfekt, ab 10 Uhr bin ich da.' });
  await api(page, 'PUT', '/me/bio', sellers[0], { bio: 'Wir ziehen um und verkaufen gut erhaltene Möbel aus unserem Nichtraucher-Haushalt. Abholung in Darmstadt-Mitte oder Lieferung über BringMove.' });
  const juliaId = (await api(page, 'GET', '/me', sellers[0])).id;
  // Eine neue Anfrage, die Tarek als Fahrer sieht
  await api(page, 'PUT', '/driver/payout-account', tarek, { holder: 'Tarek Sahin', iban: 'DE89 3704 0044 0532 0130 00', password: PASSWORD }); // Beispiel-IBAN aus der Norm
  for (const t of [tarek, jonas, mira]) await api(page, 'POST', '/notifications/read-all', t);
  const neu = await account(page, 'customer', 'Tim', 'Fischer');
  await api(page, 'POST', '/orders', neu, { ...base, title: 'Kommode mit 4 Schubladen', pickupStreet: 'Pallaswiesenstraße 30', pickupZip: '64293', dropStreet: 'Landgraf-Georg-Straße 4', dropZip: '64283', date: day(4), slot: '10:00–12:00', photoIds: [await upload(page, neu, 'photos/treppe-kommode-760.webp')] });

  /* ---------- Aufnahmen: Kundin ---------- */
  await as(page, lena, '/');
  await expect(page.getByText(/Transport anfragen/).filter({ visible: true }).first()).toBeVisible();
  await shot(page, '01-uebersicht');

  await go(page, `/customer/offers/${sofa.id}`);
  await expect(page.getByText(/Tarek/).filter({ visible: true }).first()).toBeVisible();
  await shot(page, '03-angebote');
  await page.getByRole('button', { name: /Angebot wählen/ }).filter({ visible: true }).first().click();
  await expect(page.getByText(/Buchung abschließen/).filter({ visible: true }).first()).toBeVisible();
  await shot(page, '04-buchen');

  // Live-Karte: Kartenkacheln sind in der Cloud-Umgebung gesperrt → hier keine Aufnahme

  await go(page, '/customer/orders');
  await shot(page, '06-auftraege');

  await go(page, '/customer/market');
  await expect(page.getByText('Skandi-Sofa, 3-Sitzer, grau').filter({ visible: true }).first()).toBeVisible();
  await shot(page, '07-marktplatz');
  await go(page, `/market/item/${ids[0]}`);
  await expect(page.getByText('Skandi-Sofa, 3-Sitzer, grau').filter({ visible: true }).first()).toBeVisible();
  await shot(page, '08-artikel');
  await go(page, `/chat/${encodeURIComponent(thread)}`);
  await expect(page.getByText(/Samstag passt perfekt/).filter({ visible: true }).first()).toBeVisible();
  await shot(page, '09-chat');
  await go(page, `/market/seller/${juliaId}`);
  await expect(page.getByText(/Nichtraucher-Haushalt/).filter({ visible: true }).first()).toBeVisible();
  await shot(page, '14-verkaeufer');

  // Anfrage stellen (Schritt 1 mit Foto)
  await go(page, '/customer/request');
  await expect(page.getByText('Schritt 1 von 4').filter({ visible: true })).toBeVisible();
  await page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last().fill('Samtsessel');
  const chooser = page.waitForEvent('filechooser');
  await page.getByText(/Fotos\s*hinzufügen/).filter({ visible: true }).last().click();
  await (await chooser).setFiles(IMG + 'kategorien/k-sessel.webp');
  await page.getByText('Tragehilfe', { exact: true }).filter({ visible: true }).last().scrollIntoViewIfNeeded();
  await page.getByText(/^Fotos \(optional/).filter({ visible: true }).last().evaluate(e => e.scrollIntoView({ block: 'center' }));
  await shot(page, '02-anfrage');

  /* ---------- Aufnahmen: Fahrer ---------- */
  await as(page, tarek, '/');
  await expect(page.getByText(/Guten (Morgen|Tag|Abend), Tarek/).filter({ visible: true }).first()).toBeVisible();
  await shot(page, '10-fahrer-start');
  await page.getByText('Aufträge', { exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByText(/Kommode mit 4 Schubladen/).filter({ visible: true }).first()).toBeVisible();
  await shot(page, '11-fahrer-auftraege');
  await page.getByText('Kommode mit 4 Schubladen').filter({ visible: true }).first().click();
  await expect(page.getByText('Dein Angebot').filter({ visible: true }).first()).toBeVisible();
  await shot(page, '12-fahrer-angebot');
  await go(page, '/driver/earnings');
  await shot(page, '13-verdienst');
});

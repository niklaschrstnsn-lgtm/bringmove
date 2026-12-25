/* Werbe-Screenshots: füllt die Browser-Demo über ihre eigene API mit Beispieldaten und nimmt die wichtigsten Bildschirme auf.
 * Alle Personen sind erfunden; Fotos stammen aus website/src/assets/img (KI-Bilder des Eigentümers). Nichts davon landet im Echtbetrieb. */
import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { mkdirSync, readFileSync } from 'node:fs';
import { PASSWORD, email, open, register, verifyCustomer } from '../tests/app/helpers';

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
  await api(page, 'POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: first, lastName: last, birthDate: '14.05.1993', vehicleModel, vehiclePlate: plate,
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
  const noon = new Date(); noon.setUTCHours(12, 5, 0, 0); await page.clock.install({ time: noon }); // immer tagsüber, sonst steht „Ankunft 23:40 Uhr“ im Bild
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
      const o = await api(page, 'POST', '/orders', cust, { ...base, title: ['Kommode', 'Sessel', 'Waschmaschine', 'Esstisch', 'Fahrrad', 'Bücherregal'][i % 6], date: day(0), slot: '14:00–16:00' }); // Abholung ist erst ab 60 Minuten vorher möglich, die Uhr steht auf Mittag
      await api(page, 'POST', `/orders/${o.id}/offer`, drv, { price: 30 + (i % 4) * 5 });
      const [f] = await api(page, 'GET', `/orders/${o.id}/offers`, cust);
      const c = await api(page, 'POST', `/orders/${o.id}/offers/${f.id}/accept`, cust, { withdrawalConsent: true });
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
  for (const [t, p] of [[jonas, 42], [tarek, 39], [mira, 45]] as const) await api(page, 'POST', `/orders/${sofa.id}/offer`, t, { price: p, helpers: 1, carryTo: 'flat' });
  // 2) Sessel: unterwegs mit Tarek (Live-Verfolgung)
  const sessel = await api(page, 'POST', '/orders', lena, { ...base, title: 'Blauer Sessel', pickupStreet: 'Dieburger Straße 120', pickupZip: '64287', dropStreet: 'Lauteschlägerstraße 9', dropZip: '64289', date: day(0), slot: '14:00–16:00', photoIds: [await upload(page, lena, 'kategorien/k-sessel.webp')] });
  await api(page, 'POST', `/orders/${sessel.id}/offer`, tarek, { price: 25 });
  const [sf] = await api(page, 'GET', `/orders/${sessel.id}/offers`, lena);
  const sc = await api(page, 'POST', `/orders/${sessel.id}/offers/${sf.id}/accept`, lena, { withdrawalConsent: true });
  await api(page, 'POST', `/orders/${sessel.id}/arrive-pickup`, tarek);
  await api(page, 'POST', `/orders/${sessel.id}/confirm-pickup`, tarek, { code: sc.pickupCode, photoIds: [await upload(page, tarek, 'kategorien/k-sessel.webp'), await upload(page, tarek, 'photos/nachttisch-kombi-760.webp')] });

  // Tarek gibt seinen Live-Standort für diesen Auftrag frei
  const sharing = await api(page, 'GET', '/driver/location-sharing', tarek);
  await api(page, 'POST', `/orders/${sessel.id}/location-sharing`, tarek, { share: true, version: sharing.consent.version });

  // Eine neue Anfrage, die Tarek als Fahrer sieht
  await api(page, 'PUT', '/driver/payout-account', tarek, { holder: 'Tarek Sahin', iban: 'DE89 3704 0044 0532 0130 00', password: PASSWORD }); // Beispiel-IBAN aus der Norm
  for (const t of [tarek, jonas, mira]) await api(page, 'POST', '/notifications/read-all', t);
  const neu = await account(page, 'customer', 'Tim', 'Fischer');
  await api(page, 'POST', '/orders', neu, { ...base, title: 'Kommode mit 4 Schubladen', pickupStreet: 'Pallaswiesenstraße 30', pickupZip: '64293', dropStreet: 'Landgraf-Georg-Straße 4', dropZip: '64283', date: day(4), slot: '10:00–12:00', photoIds: [await upload(page, neu, 'photos/sofa-tragen-768.webp')] });

  // Weitere offene Anfragen für die Kurier-Ansicht im Kurier-Video
  for (const [title, size, pic, from, zip, to, dzip, d, slot] of [
    ['Waschmaschine', 'L', 'kategorien/k-waschmaschine.webp', 'Kasinostraße 40', '64293', 'Heidelberger Straße 80', '64285', 2, '12:00–14:00'],
    ['Damenfahrrad', 'M', 'kategorien/k-fahrrad.webp', 'Rheinstraße 12', '64283', 'Karlstraße 60', '64285', 3, '10:00–12:00'],
    ['Sessel', 'M', 'kategorien/k-sessel.webp', 'Bessunger Straße 25', '64285', 'Pallaswiesenstraße 8', '64289', 5, '16:00–18:00'],
  ] as const) await api(page, 'POST', '/orders', neu, { ...base, title, size, pickupStreet: from, pickupZip: zip, dropStreet: to, dropZip: dzip, date: day(d), slot, photoIds: [await upload(page, neu, pic)] });

  /* ---------- Aufnahmen: Kundin ---------- */
  await as(page, lena, '/');
  await expect(page.getByText(/Transport anfragen/).filter({ visible: true }).first()).toBeVisible();
  await shot(page, '01-uebersicht');

  await go(page, `/customer/offers/${sofa.id}`);
  await expect(page.getByText(/Tarek/).filter({ visible: true }).first()).toBeVisible();
  await shot(page, '03-angebote');
  await page.setViewportSize({ width: 390, height: 1180 }); // langes Bild zum Scrollen im Vorstellungsvideo
  await shot(page, '03-angebote-lang');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: /Angebot wählen/ }).filter({ visible: true }).first().click();
  await expect(page.getByText(/Buchung abschließen/).filter({ visible: true }).first()).toBeVisible();
  await shot(page, '04-buchen');

  // Live-Karte (simulierte Fahrt der Demo)
  await go(page, `/customer/track/${sessel.id}`);
  await page.waitForTimeout(3000); // Kartenbilder laden
  await shot(page, '05-live');

  await go(page, '/customer/orders');
  await shot(page, '06-auftraege');

  // Anfrage stellen (Schritt 1 mit Foto)
  await go(page, '/customer/request');
  await expect(page.getByText('Schritt 1 von 4').filter({ visible: true })).toBeVisible();
  await page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last().fill('Samtsessel');
  const chooser = page.waitForEvent('filechooser');
  await page.getByText(/Fotos\s*hinzufügen/).filter({ visible: true }).last().click();
  await (await chooser).setFiles(IMG + 'kategorien/k-sessel.webp');

  await page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last().evaluate(e => { (e as HTMLElement).blur(); e.scrollIntoView({ block: 'center' }); });
  await shot(page, '02-anfrage');

  /* ---------- Aufnahmen: Fahrer ---------- */
  await as(page, tarek, '/');
  await expect(page.getByText('Hallo Tarek!').filter({ visible: true }).first()).toBeVisible();
  await shot(page, '10-fahrer-start');
  await page.getByText('Aufträge', { exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByText(/Kommode mit 4 Schubladen/).filter({ visible: true }).first()).toBeVisible();
  await shot(page, '11-fahrer-auftraege');
  await page.setViewportSize({ width: 390, height: 1180 }); await shot(page, '11-kurier-auftraege-lang'); await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText('Kommode mit 4 Schubladen').filter({ visible: true }).first().click();
  await expect(page.getByText('Dein Angebot').filter({ visible: true }).first()).toBeVisible();
  await shot(page, '12-fahrer-angebot');
  await go(page, '/driver/earnings');
  await shot(page, '13-verdienst');
});

// Gespräch in der einfachen Ansicht (Vorstellungsvideo): Mikrofon und Stimme des Browsers werden nachgespielt, es hört nichts wirklich zu
test('Sprechen', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any;
    w.SpeechRecognition = w.webkitSpeechRecognition = class { start() { setTimeout(() => (this as any).onstart?.(), 20); } stop() {} abort() {} };
    w.SpeechSynthesisUtterance = class { constructor(public text: string) {} };
    Object.defineProperty(w, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speak(u: any) { setTimeout(() => u.onend?.(), 40); } } });
  });
  await open(page);
  await register(page, 'customer', { first: 'Gerda', last: 'Klein', email: email('gerda') }, { easy: true }); await verifyCustomer(page);
  await page.getByRole('button', { name: 'Sprache' }).filter({ visible: true }).last().click();
  await page.getByRole('button', { name: /Gespräch beginnen/ }).filter({ visible: true }).last().click();
  await expect(page.getByText(/Ich höre Ihnen zu/).filter({ visible: true }).last()).toBeVisible();
  await page.waitForTimeout(9000); // Begrüßungs-Mitteilung ist dann weg
  await shot(page, '14-sprechen');
});

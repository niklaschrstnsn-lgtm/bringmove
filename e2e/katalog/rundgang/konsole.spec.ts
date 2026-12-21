/* Seitenrundgang Support-Konsole: alle Ansichten der Hauptnavigation, die Detailansichten und Jarvis,
 * gegen den echten Server mit frischer Datenbank (scripts/console-server.mjs). Testdaten entstehen über die API
 * wie in den Konsolen-Klicktests (Testzahlung, kein echtes Geld, keine echten Nachrichten). */
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Kamera } from './kamera';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
const PHOTO = readFileSync(fileURLToPath(new URL('../../fixtures/foto.jpg', import.meta.url)));
const PW = 'Sicher!Passwort1';
const day = () => new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const ok = async (p: Promise<any>) => { const r = await p; expect(r.ok(), `${r.url()} → ${await r.text()}`).toBeTruthy(); return r.json(); };

let n = 0;
async function konto(request: APIRequestContext, role: 'customer' | 'driver', first: string) {
  const tag = `${Date.now()}${n++}`;
  const reg = await ok(request.post('/api/auth/register', { data: { role, firstName: first, lastName: 'Rundgang', email: `${first.toLowerCase()}${tag}@e2e.test`, password: PW, acceptTerms: true, phone: `0151 7${tag.slice(-6)}` } }));
  const headers = { authorization: 'Bearer ' + reg.token };
  const { devCode } = await ok(request.post('/api/me/phone/send-code', { headers, data: {} }));
  await ok(request.post('/api/me/phone/verify', { headers, data: { code: devCode } }));
  return headers;
}
const foto = async (request: APIRequestContext, headers: Record<string, string>) =>
  (await ok(request.post('/api/uploads', { headers, multipart: { file: { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: PHOTO } } }))).id as string;

/** Testdaten: zugestellte Testfahrt, ein gemeldetes Problem, eine Support-Nachricht */
async function testdaten(request: APIRequestContext) {
  const staff = { authorization: 'Bearer ' + (await ok(request.post('/api/staff/login', { data: OWNER }))).token };
  const c = await konto(request, 'customer', 'Klara');
  const d = await konto(request, 'driver', 'Dario');
  const me = await ok(request.post('/api/driver/onboarding', { headers: d, data: { trade: 'registered', tradePhotoId: await foto(request, d), insuranceConfirmed: true, firstName: 'Dario', lastName: 'Rundgang', birthDate: '12.03.1994',
    vehicleType: 'Kombi', vehiclePlate: 'DA-RG 17', idPhotoIds: [await foto(request, d), await foto(request, d)], licensePhotoIds: [await foto(request, d), await foto(request, d)], selfiePhotoId: await foto(request, d) } }));
  // zweiter Fahrer bleibt in der Prüfung (für die Ansicht „Prüfungen“)
  const d2 = await konto(request, 'driver', 'Paula');
  await ok(request.post('/api/driver/onboarding', { headers: d2, data: { trade: 'registered', tradePhotoId: await foto(request, d2), insuranceConfirmed: true, firstName: 'Paula', lastName: 'Rundgang', birthDate: '02.05.1991',
    vehicleType: 'Kombi', vehiclePlate: 'DA-RG 18', idPhotoIds: [await foto(request, d2), await foto(request, d2)], licensePhotoIds: [await foto(request, d2), await foto(request, d2)], selfiePhotoId: await foto(request, d2) } }));
  await ok(request.post(`/api/staff/drivers/${me.id}/verify`, { headers: staff, data: {} }));
  const dme = await ok(request.get('/api/me', { headers: d }));
  if (dme.driver?.selfieStatus === 'checking') await ok(request.post(`/api/staff/drivers/${me.id}/selfie-ok`, { headers: staff, data: {} }));
  await ok(request.post('/api/driver/online', { headers: d, data: { online: true } }));
  const meta = await ok(request.get('/api/meta'));
  const o = await ok(request.post('/api/orders', { headers: c, data: { title: 'Kommode Eiche', category: 'Möbel', size: 'M', value: 80, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Schneider', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day(), slot: meta.slots[3] } }));
  await ok(request.post(`/api/orders/${o.id}/offer`, { headers: d, data: { price: 100 } }));
  const offer = (await ok(request.get(`/api/orders/${o.id}/offers`, { headers: c })))[0];
  const conf = await ok(request.post(`/api/orders/${o.id}/offers/${offer.id}/accept`, { headers: c, data: {} }));
  await ok(request.post(`/api/orders/${o.id}/arrive-pickup`, { headers: d, data: {} }));
  await ok(request.post(`/api/orders/${o.id}/confirm-pickup`, { headers: d, data: { code: conf.pickupCode, photoIds: [await foto(request, d), await foto(request, d)] } }));
  await ok(request.post(`/api/orders/${o.id}/arrive-dropoff`, { headers: d, data: {} }));
  const { deliveryCode } = await ok(request.post(`/api/orders/${o.id}/reveal-code`, { headers: c, data: {} }));
  await ok(request.post(`/api/orders/${o.id}/confirm-delivery`, { headers: d, data: { code: deliveryCode, photoIds: [await foto(request, d), await foto(request, d)] } }));
  const fall = await ok(request.post('/api/cases', { headers: c, data: { orderId: o.id, type: 'Frage zur Rechnung', description: 'Bitte die Rechnung noch einmal schicken, danke.' } }));
  const kunde = await ok(request.get('/api/me', { headers: c }));
  return { oid: o.id as string, cid: fall.id as string, uid: kunde.id as string, customer: c };
}

async function anmelden(page: Page) {
  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
}

test('Rundgang Konsole: Anmeldung, alle Ansichten, Detailansichten, Jarvis (Inhaber)', async ({ page, request }) => {
  test.setTimeout(10 * 60_000);
  const k = new Kamera(page, 'konsole', 'abgemeldet');
  await page.goto('/console/');
  await expect(page.getByRole('button', { name: 'Anmelden' })).toBeVisible();
  await k.bild('login', 'Anmeldeseite der Konsole');

  const t = await testdaten(request);
  // Support-Nachricht des Kunden (für „Support-Chat“)
  await request.post(`/api/threads/${encodeURIComponent('support:' + t.uid)}/messages`, { headers: t.customer, data: { body: 'Hallo, kurze Frage zu meiner Fahrt.' } });

  await anmelden(page);
  k.rolle = 'Inhaber';
  const ansichten: [string, string][] = [['#/', 'Übersicht'], ['#/cockpit', 'Cockpit'], ['#/tickets', 'Tickets'], ['#/chats', 'Support-Chat'], ['#/snippets', 'Textbausteine'],
    ['#/verify', 'Prüfungen'], ['#/users', 'Nutzer'], ['#/orders', 'Aufträge'], ['#/market', 'Marktplatz'], ['#/payments', 'Zahlungen'], ['#/payouts', 'Auszahlungen'],
    ['#/claims', 'Rückforderungen'], ['#/reviews', 'Bewertungen'], ['#/waitlist', 'Warteliste'], ['#/stats', 'Statistik'], ['#/campaigns', 'Werbung'],
    ['#/areas', 'Gebiete & Nachfrage'], ['#/team', 'Team'], ['#/audit', 'Audit-Protokoll'], ['#/konto', 'Mein Konto (Passwort, 2FA, Passkeys)']];
  for (const [hash, name] of ansichten) {
    await k.versuch(hash, name, async () => {
      await page.evaluate(h => { location.hash = h; }, hash);
      await page.waitForLoadState('networkidle');
      await k.bild(hash, `${name} mit Testdaten (eine zugestellte Testfahrt, ein Fall, ein Fahrer in Prüfung)`);
    });
  }
  for (const [hash, name] of [[`#/orders/${t.oid}`, 'Auftrag im Detail'], [`#/tickets/${t.cid}`, 'Fall/Ticket im Detail'], [`#/users/${t.uid}`, 'Nutzer im Detail'], [`#/chats/${t.uid}`, 'Support-Chat mit einem Nutzer']] as const) {
    const route = hash.replace(/\/[^/]+$/, '/:id');
    await k.versuch(route, name, async () => {
      await page.evaluate(h => { location.hash = h; }, hash);
      await page.waitForLoadState('networkidle');
      await k.bild(route, `${name} (Testdaten)`);
    });
  }
  await k.versuch('jarvis.html', 'Jarvis', async () => {
    await page.goto('/console/jarvis.html');
    await page.waitForLoadState('networkidle');
    await k.bild('jarvis.html', 'Jarvis ohne ElevenLabs-Schlüssel (nicht verbunden)');
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await k.versuch('#/ (Handy)', 'Übersicht auf Handybreite', async () => {
    await page.goto('/console/#/');
    await page.waitForLoadState('networkidle');
    await k.bild('#/', 'Übersicht auf Handybreite (390 px)', 'Bedienung', 'handy');
  });
});

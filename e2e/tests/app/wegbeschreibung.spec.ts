/* Wegbeschreibung in der App und „Ich fahre los“ (Meldung des Eigentümers aus dem Test mit zwei Handys, 31.12.2026).
 * Der Routendienst ist nachgestellt: vom Luisenplatz ein Stück nach Süden, dann rechts. */
import { test, expect } from '@playwright/test';
import { open, login, btn, watchErrors, PASSWORD } from './helpers.ts';
import { go, seen, setup, shot } from './abholung.ts';

const LINE = [[8.651, 49.8727], [8.651, 49.87], [8.647, 49.87]];
const answer = { features: [{ geometry: { coordinates: LINE }, properties: { summary: { distance: 590, duration: 240 }, segments: [{ steps: [
  { type: 11, instruction: 'Fahren Sie Richtung Süden auf Wilhelminenstraße', name: 'Wilhelminenstraße', way_points: [0, 1] },
  { type: 1, instruction: 'Biegen Sie rechts ab auf Heidelberger Straße', name: 'Heidelberger Straße', way_points: [1, 2] },
  { type: 10, instruction: 'Ankunft auf der linken Seite', name: '-', way_points: [2, 2] }] }] } }] };

test('Kurier fährt los, bekommt Abbiegehinweise und der Kunde sieht jeden Schritt', async ({ page, context }) => {
  const errors = watchErrors(page); const calls: string[] = [];
  await page.addInitScript(() => localStorage.setItem('bringmove.preview.ors', 'test'));
  await context.route('https://api.heigit.org/**', async r => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    const geo = r.request().url().includes('/pelias/v1/search/structured'); if (!geo) calls.push(`${new URL(r.request().url()).pathname} ${r.request().postData()}`);
    return r.fulfill({ headers, json: geo ? { features: [{ geometry: { coordinates: [8.647, 49.87] }, properties: { layer: 'address' } }] } : answer });
  });
  await context.grantPermissions(['geolocation']); await context.setGeolocation({ latitude: 49.8727, longitude: 8.651, accuracy: 8 });
  await open(page); const a = await setup(page, { arrived: false });
  await login(page, a.driver); await expect(page.getByText('Lieferfahrt', { exact: true }).last()).toBeVisible();

  // Am Tag vorher lässt sich das Losfahren noch nicht melden
  await go(page, `/driver/nav/${a.id}`); await expect(btn(page, 'Wegbeschreibung starten')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ich fahre los' })).toHaveCount(0);
  await page.waitForTimeout(3500); // Startanimation zu Ende, bevor die Uhr springt
  await page.clock.setSystemTime(Date.now() + 24 * 3600_000);
  await go(page, '/driver/ride'); await go(page, `/driver/nav/${a.id}`);
  await btn(page, 'Ich fahre los').click();
  await expect(seen(page, 'Rechts abbiegen')).toBeVisible(); await expect(page.getByText('Heidelberger Straße', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(seen(page, '300 m')).toBeVisible(); await expect(seen(page, '600 m')).toBeVisible(); await expect(seen(page, '4 Min.')).toBeVisible();
  await shot(page, 'navi-1');
  // Weiterfahren: der Abstand schrumpft, danach kommt der nächste Hinweis
  await context.setGeolocation({ latitude: 49.8704, longitude: 8.651, accuracy: 8 }); await expect(seen(page, /^[45]0 m$/)).toBeVisible();
  await context.setGeolocation({ latitude: 49.87, longitude: 8.649, accuracy: 8 }); await expect(seen(page, 'Ziel erreicht')).toBeVisible();
  await btn(page, 'Mehr zur Fahrt').click(); await btn(page, 'Ganze Wegbeschreibung anzeigen').click(); await shot(page, 'navi-2');
  expect(calls).toHaveLength(1); expect(calls[0]).toContain('/openrouteservice/v2/directions/driving-car/geojson');
  await page.waitForTimeout(600); await go(page, '/driver/ride'); await expect(seen(page, 'Auf dem Weg zur Abholung')).toBeVisible();

  // Kunde: sieht „auf dem Weg“, dann „am Abholort“ – ohne Standort
  await page.evaluate(() => localStorage.removeItem('bringmove.token')); await page.goto('/');
  await login(page, a.customer); await expect(seen(page, 'Kurier auf dem Weg zur Abholung')).toBeVisible();
  await go(page, `/customer/order/${a.id}`); await expect(seen(page, 'Rafi ist auf dem Weg zur Abholung')).toBeVisible(); await shot(page, 'kunde-unterwegs');
  await page.evaluate(async ({ id, email, password }) => { const d = (globalThis as any).BringMoveDemo; const { body } = await d.request('POST', '/api/auth/login', {}, { email, password }); const r = await d.request('POST', `/api/orders/${id}/arrive-pickup`, { Authorization: `Bearer ${body.token}` }, { early: true }); if (r.status !== 200) throw new Error(JSON.stringify(r.body)); }, { id: a.id, email: a.driver, password: PASSWORD });
  await expect(seen(page, 'Rafi ist am Abholort')).toBeVisible({ timeout: 9000 }); await shot(page, 'kunde-abholort'); // ohne Neuladen
  expect(errors).toEqual([]);
});

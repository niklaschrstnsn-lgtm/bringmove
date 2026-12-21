/* Frühere Aufträge (Gesamtbetrag über BringMove): Rückforderung nach einer Transport-Erstattung (Plan A) – Anzeige mit Frist, Stellungnahme vor der Entscheidung, Widerspruch danach, Zustimmung zur Verrechnung.
 * Die Browser-Demo hat keine Konsole: Fahrt, Auszahlung und die Schritte des Teams laufen über die Demo-API im Browser.
 * Nur für diesen Test wird dafür in der Demo-Datenbank ein Team-Zugang angelegt (Testzahlung, es fließt kein Geld). */
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { open, login, tap, btn, fill, back, watchErrors, PASSWORD, PHOTO } from './helpers.ts';

const photo = 'data:image/jpeg;base64,' + readFileSync(PHOTO).toString('base64');

/** Spielt im Browser eine bezahlte, ausgezahlte Fahrt durch und erstattet sie mit Verantwortung „Fahrer“. Gibt Zugangsdaten zurück. */
async function setup(page: Page) {
  return page.evaluate(async ({ photo, PASSWORD }) => {
    const demo = (globalThis as any).BringMoveDemo; await demo.ready;
    const R = async (m: string, u: string, token?: string, body?: any) => {
      const r = await demo.request(m, '/api' + u, token ? { Authorization: 'Bearer ' + token } : {}, body);
      if (r.status >= 300) throw new Error(`${m} ${u} → ${r.status} ${JSON.stringify(r.body)}`);
      return r.body;
    };
    const tag = String(Date.now()).slice(-6);
    const account = async (role: string, first: string) => {
      const email = `${first.toLowerCase()}${tag}@e2e.test`;
      const { token } = await R('POST', '/auth/register', undefined, { role, firstName: first, lastName: 'Rueck', email, password: PASSWORD, acceptTerms: true, phone: `0151 6${tag}${role === 'driver' ? 1 : 2}` });
      const { devCode } = await R('POST', '/me/phone/send-code', token, {});
      await R('POST', '/me/phone/verify', token, { code: devCode });
      return { token, email };
    };
    const up = async (t: string) => (await R('POST', '/uploads', t, { __file: photo, mime: 'image/jpeg' })).id;
    const c = await account('customer', 'Kim');
    const d = await account('driver', 'Dana');
    await R('POST', '/driver/onboarding', d.token, { trade: 'registered', tradePhotoId: await up(d.token), insuranceConfirmed: true, dutiesConfirmed: true, firstName: 'Dana', lastName: 'Rueck', birthDate: '12.03.1994',
      vehicleType: 'Kombi', vehiclePlate: 'DA-RF 18', idPhotoIds: [await up(d.token), await up(d.token)], licensePhotoIds: [await up(d.token), await up(d.token)], selfiePhotoId: await up(d.token) });
    await R('POST', '/driver/online', d.token, { online: true });
    const meta = await R('GET', '/meta');
    const day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    const o = await R('POST', '/orders', c.token, { title: 'Regal Buche', category: 'Möbel', size: 'M', value: 50, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Berg', sellerPhone: '0151 23456789', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots[3] });
    await R('POST', `/orders/${o.id}/offer`, d.token, { price: 100 });
    const offer = (await R('GET', `/orders/${o.id}/offers`, c.token))[0];
    const conf = await R('POST', `/orders/${o.id}/offers/${offer.id}/accept`, c.token, { withdrawalConsent: true });
    // Neue Buchungen laufen über Direktzahlung – hier wird ein Auftrag aus dem früheren Modell nachgestellt
    const db = (globalThis as any).__BM_DB;
    db.run('UPDATE orders SET settlement = NULL, fee_percent = 8 WHERE id = ?', [o.id]);
    db.run(`UPDATE payments SET status = 'authorized', amount_cents = 10200, captured_at = NULL WHERE order_id = ?`, [o.id]);
    await R('POST', `/orders/${o.id}/arrive-pickup`, d.token, {});
    await R('POST', `/orders/${o.id}/confirm-pickup`, d.token, { code: conf.pickupCode, photoIds: [await up(d.token), await up(d.token)] });
    await R('POST', `/orders/${o.id}/arrive-dropoff`, d.token, {});
    const { deliveryCode } = await R('POST', `/orders/${o.id}/reveal-code`, c.token, {});
    await R('POST', `/orders/${o.id}/confirm-delivery`, d.token, { code: deliveryCode, photoIds: [await up(d.token), await up(d.token)] });
    // Team-Zugang nur für diesen Test (die Demo hat keine Konsole)
    const staffEmail = `team${tag}@e2e.test`;
    db.run(`INSERT INTO users (id, role, email, password_hash, first_name, last_name, phone_verified, identity_status, email_verified, created_at)
      SELECT 'u_team${tag}', 'admin', ?, password_hash, 'Tea', 'Test', 0, 'verified', 1, ? FROM users WHERE email = ?`, [staffEmail, Date.now(), c.email]);
    db.run(`INSERT INTO staff (user_id, staff_role, active, created_at) VALUES ('u_team${tag}', 'owner', 1, ?)`, [Date.now()]);
    const staff = (await R('POST', '/staff/login', undefined, { email: staffEmail, password: PASSWORD })).token;
    // Fahrer lässt sich auszahlen; die Auszahlung gilt als bereits ausgezahlt. Seit R-17 (Echtgeld-Sperre) kann das Team
    // Testgeld nicht mehr von Hand „ausgezahlt“ setzen – der frühere Stand wird deshalb direkt nachgestellt (nur Testdaten)
    db.run(`INSERT INTO payouts (id, user_id, amount_cents, status, holder, iban_enc, iban_masked, reference, created_at, paid_at)
      SELECT 'po${tag}', driver_id, driver_earning_cents, 'paid', 'Dana Rueck', 'x', 'DE89 •••• 3000', 'Test', ?, ? FROM orders WHERE id = ?`, [Date.now(), Date.now(), o.id]);
    db.run(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) SELECT 'po${tag}', id, 'earning', driver_earning_cents, ? FROM orders WHERE id = ?`, [Date.now(), o.id]);
    // Danach: Erstattung an den Kunden, Verantwortung „Fahrer“ → Rückforderung in Prüfung (kein Abzug, kein Minusstand)
    await R('POST', `/staff/orders/${o.id}/refunds`, staff, { reason: 'Regal beim Transport beschädigt', liability: 'driver', liabilityNote: 'Zustellfotos zeigen gebrochene Rückwand', statementDays: 14 });
    return { driverEmail: d.email, staff, orderId: o.id };
  }, { photo, PASSWORD });
}
/** Schritt des Teams über die Demo-API */
const team = (page: Page, staff: string, path: string, body: any) => page.evaluate(async ({ staff, path, body }) => {
  const r = await (globalThis as any).BringMoveDemo.request('POST', '/api' + path, { Authorization: 'Bearer ' + staff }, body);
  if (r.status >= 300) throw new Error(JSON.stringify(r.body));
  return r.body;
}, { staff, path, body });

test('Fahrer: Rückforderung sehen, widersprechen, nach Bestätigung der Verrechnung ausdrücklich zustimmen', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const s = await setup(page);
  await login(page, s.driverEmail);
  await tap(page, 'Profil');
  await tap(page, 'Meine Einnahmen');

  // Anzeige: Forderung in Prüfung, Kontostand nicht negativ
  await expect(page.getByText('Rückforderungen').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Rückforderung 92,00 €', { exact: false }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('In Prüfung – Stellungnahme möglich').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/^Stellungnahme möglich bis \d{2}\.\d{2}\.\d{4}/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Begründung: Zustellfotos zeigen gebrochene Rückwand').filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/-\s?92,00 €|−\s?92,00 €/).filter({ visible: true })).toHaveCount(0);
  await expect(btn(page, 'Mit Auszahlung verrechnen')).toHaveCount(0); // vor der Bestätigung keine Verrechnung möglich

  // Stellungnahme vor der Entscheidung
  await btn(page, 'Stellung nehmen').click();
  await expect(btn(page, 'Stellungnahme senden')).toBeDisabled();
  await expect(btn(page, 'Fotos als Belege anfügen')).toBeVisible();
  await fill(page, 'Deine Stellungnahme', 'Die Rückwand war schon beim Abholen lose.');
  await btn(page, 'Stellungnahme senden').click();
  await expect(page.getByText('Stellungnahme gesendet').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/^Deine Stellungnahme \(.*\): Die Rückwand war schon beim Abholen lose\./).filter({ visible: true })).toBeVisible();
  await expect(btn(page, 'Widersprechen')).toHaveCount(0); // vor der Entscheidung gibt es nichts zu widersprechen

  // Team bestätigt nach Prüfung mit Belegen (reduzierter Betrag) – die App zeigt die offene Forderung, verrechnet aber nichts von selbst
  const claimId = await page.evaluate(() => (globalThis as any).__BM_DB.exec('SELECT id FROM driver_claims ORDER BY created_at DESC LIMIT 1')[0].values[0][0] as string);
  await team(page, s.staff, `/staff/claims/${claimId}/confirm`, { evidence: 'Abholfotos ohne Schaden, Zustellfotos mit Schaden', note: 'Schaden beim Transport, wegen Widerspruch auf 45 € reduziert', amountCents: 4500 });
  // Ansicht neu öffnen (lädt die Daten neu; ein Neuladen der Seite würde die Demo-Datenbank aus dem Speicher zurücksetzen)
  await back(page);
  await tap(page, 'Meine Einnahmen');
  await expect(page.getByText('Offen: 45,00 €').filter({ visible: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Nichts wird ohne deine Zustimmung verrechnet/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Entscheidung: Schaden beim Transport, wegen Widerspruch auf 45 € reduziert').filter({ visible: true })).toBeVisible();

  // Nach der Entscheidung: Widerspruch möglich (führt zur erneuten Prüfung) – hier nur geöffnet und abgebrochen
  await btn(page, 'Widersprechen').click();
  await expect(page.getByText(/Der Fall wird dann erneut geprüft/).filter({ visible: true })).toBeVisible();
  await btn(page, 'Abbrechen').click();

  // Zustimmung: nur ausdrücklich, mit Text und Betrag
  await btn(page, 'Mit Auszahlung verrechnen').click();
  await expect(page.getByText(/Diese Zustimmung gilt nur für diese eine Forderung/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Betrag: 45,00 €').filter({ visible: true })).toBeVisible();
  await btn(page, 'Ja, ich stimme zu').click();
  await expect(page.getByText('Zustimmung gespeichert').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/Du hast zugestimmt: wird mit deiner nächsten Auszahlung verrechnet/).filter({ visible: true })).toBeVisible();
  await expect(btn(page, 'Mit Auszahlung verrechnen')).toHaveCount(0);
  expect(errors).toEqual([]);
});

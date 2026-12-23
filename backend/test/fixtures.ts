/* Nur für Tests: geprüfte Konten (Kunde, Fahrer, Firma) mit neutralen Namen und fertige Aufträge.
 * Wird nie in App, Demo oder Produktion verwendet. */
import { one, run, tx, id, now } from '../src/db.ts';
import { termsStamp } from '../src/terms.ts';
import { hashPassword } from '../src/auth.ts';

export const TEST_PASSWORD = 'Sicher!Passwort1';
export const TEST_ACCOUNTS = [
  { kind: 'customer', email: 'kunde@test.de' },
  { kind: 'driver', email: 'fahrer@test.de' },
  { kind: 'company', email: 'firma@test.de' },
] as const;

/** Legt die drei Konten an (nur fehlende) und liefert die Zahl neu angelegter Konten */
export function createTestAccounts() {
  const pw = hashPassword(TEST_PASSWORD);
  let created = 0;
  TEST_ACCOUNTS.forEach((a, i) => {
    if (one('SELECT 1 FROM users WHERE email = ?', a.email)) return;
    const uid = id('u'), t = now();
    tx(() => {
      run(`INSERT INTO users (id, role, email, password_hash, first_name, last_name, phone, phone_verified, identity_status, email_verified, birth_date, terms_version, created_at)
           VALUES (?,?,?,?,?,?,?,1,'verified',1,'01.01.1990',?,?)`, uid, a.kind === 'customer' ? 'customer' : 'driver', a.email, pw, ['Kunde', 'Fahrer', 'Firma'][i], 'Test', `+4915100000${i + 1}0`, termsStamp(), t);
      if (a.kind !== 'customer') run(`INSERT INTO drivers (user_id, verification, selfie_status, last_selfie_at, online, vehicle_type, vehicle_plate, vehicle_area, account_type)
           VALUES (?, 'verified', 'ok', ?, 0, ?, ?, ?, ?)`, uid, t, 'Transporter', `DA-T ${i}`, 'ca. 2,9 m × 1,7 m', a.kind === 'company' ? 'company' : 'individual');
      if (a.kind === 'company') run(`INSERT INTO companies (user_id, name, legal_form, street, zip, city, tax_no, fleet_size, heavy_vehicles, insurance_confirmed, submitted_at, created_at)
           VALUES (?, 'Firma Test GmbH', 'GmbH', 'Teststraße 1', '64283', 'Darmstadt', '000', 1, 0, 1, ?, ?)`, uid, t, t);
    });
    created++;
  });
  return created;
}
export const testAccountId = (i: number) => one('SELECT id FROM users WHERE email = ?', TEST_ACCOUNTS[i].email)!.id as string;

/** Zugestellter Auftrag mit Kundenbewertung (für Moderation/Statistik) */
export function insertDeliveredOrder(customerId: string, driverId: string, o: { title: string; priceCents: number; stars: number; comment?: string; daysAgo?: number }) {
  const oid = id('o'), t = now() - (o.daysAgo ?? 1) * 86400_000;
  const date = new Date(t).toISOString().slice(0, 10);
  run(`INSERT INTO orders (id, customer_id, title, category, size, value_cents, pickup_street, pickup_zip, pickup_district, seller_name, seller_phone, drop_street, drop_zip, drop_district,
       win_date, win_slot, status, driver_id, price_cents, pickup_code, delivery_code, created_at, confirmed_at, pickup_at, delivered_at)
       VALUES (?,?,?, 'Möbel', 'M', 5000, 'Teststraße 1', '64285', 'Darmstadt-Bessungen', 'Verkäufer', '', 'Teststraße 2', '64283', 'Darmstadt-Mitte',
       ?, '10:00–12:00', 'delivered', ?, ?, '111111', '222222', ?, ?, ?, ?)`,
    oid, customerId, o.title, date, driverId, o.priceCents, t - 7200_000, t - 3600_000, t - 1800_000, t);
  run(`INSERT INTO ratings (order_id, from_role, stars, comment, created_at) VALUES (?, 'customer', ?, ?, ?)`, oid, o.stars, o.comment ?? null, t + 60_000);
  run(`INSERT INTO ratings (order_id, from_role, stars, created_at) VALUES (?, 'driver', 5, ?)`, oid, t + 60_000);
  return oid;
}

/** Nur für Tests: kennzeichnet die Zahlung(en) eines Auftrags als echte, eingezogene Kundenzahlung (test = 0, Anbieter ≠ „test“).
 *  Nötig, weil die SEPA-Prüfung immer gilt und Testzahlungen nie in eine SEPA-Datei gelangen. */
export function markPaymentReal(orderId: string) {
  run(`UPDATE payments SET test = 0, provider = 'testbank', captured_at = COALESCE(captured_at, created_at) WHERE order_id = ?`, orderId);
}

/** Nur für Tests: E-Mail-Adresse (und bei Kurieren die Handynummer) gilt als bestätigt – nötig zum Buchen, Anbieten und Auszahlen */
export function confirmContact(uid: string) {
  run(`UPDATE users SET email_verified = 1, phone_verified = CASE WHEN role = 'driver' THEN 1 ELSE phone_verified END WHERE id = ?`, uid);
}

/** Steht der Code irgendwo in den Daten? Geprüft wird jeder einzelne Wert. Vier Ziffern mitten in einem Zeitstempel,
 *  einer Auftragsnummer oder einer ID sind Zufall und zählen nicht (sonst schlägt der Test ab und zu grundlos fehl). */
export function leaks(v: unknown, code: string): boolean {
  if (v && typeof v === 'object') return Object.values(v).some(x => leaks(x, code));
  return new RegExp(`(?<![\\w-])${code}(?![\\w-])`).test(String(v ?? '').replace(/BM-\d{4}-[\w-]{8}/g, ''));
}

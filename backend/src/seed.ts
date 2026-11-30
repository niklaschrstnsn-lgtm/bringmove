/* Demo-Daten: Konten, vergangene Fahrten, offene Anfragen. Aufruf: npm run seed */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.ts';
import { db, run, one, id, now } from './db.ts';
import { hashPassword } from './auth.ts';
import { berlinDate, addDays, DISTRICTS, code6 } from './domain.ts';

export const DEMO_PASSWORD = 'BringMove!2026';
const here = dirname(fileURLToPath(import.meta.url));
const imgDir = resolve(here, '../../prototype/img');

export function seed() {
  if (one(`SELECT 1 FROM users WHERE email = 'niklas.berger@mail.de'`)) { console.log('Demo-Daten sind bereits vorhanden.'); return; }
  mkdirSync(config.uploadDir, { recursive: true });
  const pw = hashPassword(DEMO_PASSWORD);
  const user = (role: string, email: string, first: string, last: string, phone: string, extra: Record<string, any> = {}) => {
    const uid = id('u');
    run(`INSERT INTO users (id, role, email, password_hash, first_name, last_name, phone, phone_verified, identity_status, birth_date, created_at) VALUES (?,?,?,?,?,?,?,1,'verified',?,?)`, uid, role, email, pw, first, last, phone, extra.birth ?? null, now() - 60 * 86400_000);
    if (role === 'driver') run(`INSERT INTO drivers (user_id, verification, selfie_status, last_selfie_at, online, vehicle_type, vehicle_plate, vehicle_area) VALUES (?, 'verified', 'ok', ?, ?, ?, ?, ?)`, uid, now() - 16 * 86400_000, extra.online ? 1 : 0, extra.vehicle ?? 'Kombi', extra.plate ?? 'DA-XX 100', extra.area ?? 'ca. 1,7 m × 1,0 m');
    run(`INSERT INTO messages (id, thread, sender_id, body, system, created_at) VALUES (?,?,NULL,?,0,?)`, id('m'), `support:${uid}`, 'Willkommen bei BringMove! Bei Fragen zu deinem Transport sind wir hier für dich da.', now() - 2 * 86400_000);
    return uid;
  };
  const upload = (owner: string, img: string) => {
    const file = `seed-${img}.jpg`; const src = resolve(imgDir, `${img}.jpg`);
    if (existsSync(src) && !existsSync(resolve(config.uploadDir, file))) copyFileSync(src, resolve(config.uploadDir, file));
    const uid = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', uid, owner, file, 'image/jpeg', now()); return { uid, file };
  };

  const niklas = user('customer', 'niklas.berger@mail.de', 'Niklas', 'Berger', '+491511236789');
  const anna = user('customer', 'anna.weber@mail.de', 'Anna', 'Weber', '+491512223344');
  const peter = user('customer', 'peter.lang@mail.de', 'Peter', 'Lang', '+491513334455');
  const jonas = user('driver', 'jonas.meier@mail.de', 'Jonas', 'Meier', '+491517778899', { birth: '12.03.1994', online: true, vehicle: 'Kombi', plate: 'DA-BM 204' });
  const murat = user('driver', 'murat.aydin@mail.de', 'Murat', 'Aydin', '+491516665544', { online: true, vehicle: 'Transporter', plate: 'DA-MA 77', area: 'ca. 2,5 m × 1,6 m' });
  const lena = user('driver', 'lena.kraus@mail.de', 'Lena', 'Kraus', '+491514443322', { online: true, vehicle: 'Kleintransporter', plate: 'DA-LK 12' });
  const support = user('admin', 'support@bringmove.de', 'BringMove', 'Support', '+4961510000');
  run(`INSERT INTO staff (user_id, staff_role, active, created_at) VALUES (?, 'owner', 1, ?)`, support, now());
  run(`DELETE FROM messages WHERE thread = ?`, `support:${support}`);
  run(`INSERT INTO addresses (id, user_id, label, street, zip, district) VALUES (?,?,?,?,?,?)`, id('a'), niklas, 'Abholadresse', 'Heidelberger Straße 12', '64285', 'Darmstadt-Bessungen');

  const today = berlinDate();
  type O = { customer: string; title: string; img: string; cat?: string; size: string; value: number; p: [string, string]; d: [string, string]; date: string; slot: string; status: string; driver?: string; price?: number; offers?: [string, number, string][]; rating?: [number, string, number?]; notes?: string; ageMin?: number };
  const order = (x: O) => {
    const up = upload(x.customer, x.img); const oid = id('o'); const t = new Date(x.date + 'T12:00:00Z').getTime();
    run(`INSERT INTO orders (id, customer_id, title, category, size, value_cents, image, pickup_street, pickup_zip, pickup_district, seller_name, seller_phone, drop_street, drop_zip, drop_district, notes, win_date, win_slot, status, driver_id, price_cents, pickup_code, delivery_code, created_at, confirmed_at, pickup_at, delivered_at, cancelled_at, cancelled_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      oid, x.customer, x.title, x.cat ?? 'Möbel', x.size, x.value * 100, up.file, x.p[0], x.p[1], DISTRICTS[x.p[1]].name, 'Verkäufer', '+491500000000', x.d[0], x.d[1], DISTRICTS[x.d[1]].name, x.notes ?? '', x.date, x.slot, x.status,
      x.driver ?? null, x.price ? x.price * 100 : null, code6(), code6(), x.ageMin ? now() - x.ageMin * 60_000 : t - 86400_000,
      x.driver ? t - 3600_000 : null, x.status === 'delivered' ? Math.min(t + 3600_000, now() - 3600_000) : null, x.status === 'delivered' ? Math.min(t + 5400_000, now() - 1800_000) : null, x.status === 'cancelled' ? t - 7200_000 : null, x.status === 'cancelled' ? 'customer' : null);
    run(`INSERT INTO order_photos (id, order_id, upload_id, kind, created_at) VALUES (?,?,?, 'listing', ?)`, id('p'), oid, up.uid, now());
    for (const [drv, price, status] of x.offers ?? []) run(`INSERT INTO offers (id, order_id, driver_id, price_cents, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?)`, id('f'), oid, drv, price * 100, status, now() - 20 * 60_000, now() - 20 * 60_000);
    if (x.rating) { run(`INSERT INTO ratings (order_id, from_role, stars, comment, created_at) VALUES (?, 'customer', ?, ?, ?)`, oid, x.rating[0], x.rating[1], t + 7200_000); if (x.rating[2]) run(`INSERT INTO ratings (order_id, from_role, stars, created_at) VALUES (?, 'driver', ?, ?)`, oid, x.rating[2], t + 7200_000); }
    run(`INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)`, oid, 'Anfrage veröffentlicht', t - 86400_000);
    return oid;
  };
  const past = (n: number) => addDays(today, -n);

  // Vergangene Aufträge von Niklas
  const esstischK = order({ customer: niklas, title: 'Kleiner Esstisch', img: 'tisch', size: 'M', value: 80, p: ['Luisenplatz 4', '64283'], d: ['Heidelberger Landstraße 210', '64297'], date: past(21), slot: '14:00–16:00', status: 'delivered', driver: murat, price: 19.5, offers: [[murat, 19.5, 'accepted']], rating: [4, 'Tisch kam heil an.', 5] });
  order({ customer: niklas, title: 'Regal', img: 'regal', size: 'M', value: 40, p: ['Wilhelm-Leuschner-Straße 31', '64347'], d: ['Bartningstraße 12', '64289'], date: past(33), slot: '16:00–18:00', status: 'cancelled' });
  run(`INSERT INTO messages (id, thread, sender_id, body, system, created_at) VALUES (?,?,?,?,0,?)`, id('m'), `order:${esstischK}`, murat, 'Tisch ist zugestellt. Schönen Tag noch!', new Date(past(21) + 'T15:21:00Z').getTime());
  // Bewertungen für Jonas (für die Bewertungsseite)
  const ratingsJonas: [string, number, string][] = [['Lena', 5, 'Freundlich, Tisch kam heil an.'], ['Tom', 4, 'Etwas später als geplant, aber gut informiert.'], ['Sabine', 5, 'Sehr sorgfältig und pünktlich.']];
  ratingsJonas.forEach(([, stars, comment], i) => order({ customer: i % 2 ? anna : peter, title: ['Bücherregal', 'Kommode', 'Sofa, 2-Sitzer'][i], img: ['regal', 'kommode', 'sofa'][i], size: 'M', value: 60, p: ['Elisabethenstraße 20', '64283'], d: ['Pfungstädter Straße 8', '64297'], date: past(18 + i * 7), slot: '10:00–12:00', status: 'delivered', driver: jonas, price: 21 + i, offers: [[jonas, 21 + i, 'accepted']], rating: [stars, comment, 5] }));
  // Fahrten von Jonas in dieser Woche (für die Verdienstübersicht)
  const dow = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const weekRides: [string, string, number, number][] = [['Umzugskartons (3 Stück)', 'kartons', 16, 0], ['Kleiner Esstisch', 'tisch', 22.5, 1], ['Kommode', 'kommode', 28, 2], ['Sofa, 2-Sitzer', 'sofa', 34, 3], ['Regal', 'regal', 19, 4]];
  [[17.5, 0], [24, 1], [21, 3], [30, 4], [19.5, 5]].forEach(([price, d], i) => order({ customer: i % 2 ? anna : peter, title: ['Stehlampe', 'Kleiner Esstisch', 'Umzugskartons (5 Stück)', 'Sofa, 2-Sitzer', 'Regal'][i], img: ['regal', 'tisch', 'kartons', 'sofa', 'regal'][i], size: 'M', value: 50, p: ['Sandstraße 14', '64285'], d: ['Bartningstraße 12', '64289'], date: addDays(today, d - dow - 7), slot: '14:00–16:00', status: 'delivered', driver: jonas, price, offers: [[jonas, price, 'accepted']], rating: [5, '', 5] }));
  weekRides.filter(([, , , d]) => d <= dow).forEach(([title, img, price, d]) => order({ customer: d % 2 ? anna : peter, title, img, size: 'M', value: 50, p: ['Rheinstraße 40', '64283'], d: ['Grundstraße 7', '64289'], date: addDays(today, d - dow), slot: '10:00–12:00', status: 'delivered', driver: jonas, price, offers: [[jonas, price, 'accepted']], rating: [5, '', 5] }));
  // Verdienst für alle abgeschlossenen Fahrten festschreiben
  run(`UPDATE orders SET fee_cents = CAST(ROUND(price_cents * ? / 100.0) AS INTEGER) WHERE status = 'delivered' AND price_cents IS NOT NULL`, config.platformFeePercent);
  run(`UPDATE orders SET driver_earning_cents = price_cents - fee_cents WHERE status = 'delivered' AND price_cents IS NOT NULL`);
  // Offene Anfragen anderer Kunden
  order({ customer: anna, title: 'Kleiner Esstisch', img: 'tisch', size: 'M', value: 70, p: ['Rheinstraße 40', '64283'], d: ['Heidelberger Landstraße 95', '64297'], date: addDays(today, 1), slot: '14:00–16:00', status: 'open', offers: [[jonas, 18, 'pending'], [lena, 21, 'pending']], ageMin: 35 });
  order({ customer: peter, title: 'Waschmaschine', img: 'wasch', cat: 'Elektrogeräte', size: 'L', value: 100, p: ['Hofgasse 2', '64347'], d: ['Jägertorstraße 30', '64289'], date: addDays(today, 1), slot: '08:00–10:00', status: 'open', offers: [[murat, 32, 'pending']], notes: '2. OG, kein Aufzug', ageMin: 180 });
  order({ customer: anna, title: 'Umzugskartons (5 Stück)', img: 'kartons', cat: 'Kartons & Kisten', size: 'S', value: 30, p: ['Sandstraße 14', '64285'], d: ['Eberstädter Straße 5', '64319'], date: addDays(today, 2), slot: '16:00–18:00', status: 'open', offers: [[lena, 15, 'pending'], [murat, 17, 'pending']], ageMin: 300 });
  const note = (uid: string, type: string, title: string, body: string, ago: number, read = true, link?: object) =>
    run('INSERT INTO notifications (id, user_id, type, title, body, data, read, created_at) VALUES (?,?,?,?,?,?,?,?)', id('n'), uid, type, title, body, JSON.stringify({ link }), read ? 1 : 0, now() - ago);
  note(niklas, 'delivered', 'Auftrag abgeschlossen', 'Kleiner Esstisch wurde zugestellt.', 21 * 86400_000);
  note(jonas, 'delivered', 'Fahrt abgeschlossen', 'Bücherregal wurde übergeben. 21,00 € verdient.', 18 * 86400_000);
  note(jonas, 'new_request', 'Neue Transportanfrage in deiner Nähe', 'Kleiner Esstisch · Darmstadt-Mitte → Darmstadt-Eberstadt', 35 * 60_000, true);
  console.log(`Demo-Daten angelegt. Passwort für alle Demo-Konten: ${DEMO_PASSWORD}`);
  console.log('Kunde: niklas.berger@mail.de · Fahrer: jonas.meier@mail.de · Admin: support@bringmove.de');
}

// Aufruf über `npm run seed`: nie auf dem echten Server (die Browser-Demo ruft seed() direkt auf)
if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.env.NODE_ENV === 'production') { console.error('Demo-Daten werden im Produktivbetrieb nicht angelegt (NODE_ENV=production).'); process.exit(1); }
  seed(); db.close();
}

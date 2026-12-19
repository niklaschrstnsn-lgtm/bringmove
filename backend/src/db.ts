import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { config } from './config.ts';
import { runMigrations } from './migrations.ts';

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('customer','driver','admin')),
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  middle_name TEXT,
  phone TEXT,
  phone_verified INTEGER NOT NULL DEFAULT 0,
  identity_status TEXT NOT NULL DEFAULT 'none',
  birth_date TEXT,
  settings TEXT NOT NULL DEFAULT '{"updates":true,"reminders":true}',
  deleted_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS drivers (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  verification TEXT NOT NULL DEFAULT 'pending',
  reject_reason TEXT,
  case_id TEXT,
  selfie_status TEXT NOT NULL DEFAULT 'ok',
  last_selfie_at INTEGER,
  online INTEGER NOT NULL DEFAULT 0,
  vehicle_type TEXT,
  vehicle_plate TEXT,
  vehicle_area TEXT,
  lat REAL, lng REAL, location_at INTEGER
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS phone_codes (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  phone TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS addresses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  street TEXT NOT NULL,
  zip TEXT NOT NULL,
  district TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file TEXT NOT NULL,
  mime TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  size TEXT NOT NULL CHECK (size IN ('XS','S','M','L')),
  value_cents INTEGER NOT NULL,
  image TEXT,
  pickup_street TEXT NOT NULL, pickup_zip TEXT NOT NULL, pickup_district TEXT NOT NULL,
  seller_name TEXT NOT NULL, seller_phone TEXT NOT NULL,
  drop_street TEXT NOT NULL, drop_zip TEXT NOT NULL, drop_district TEXT NOT NULL,
  notes TEXT,
  win_date TEXT NOT NULL,
  win_slot TEXT NOT NULL,
  win_slot_original TEXT,
  status TEXT NOT NULL,
  driver_id TEXT REFERENCES users(id),
  price_cents INTEGER,
  pickup_code TEXT NOT NULL,
  delivery_code TEXT NOT NULL,
  pickup_attempts INTEGER NOT NULL DEFAULT 0,
  delivery_attempts INTEGER NOT NULL DEFAULT 0,
  code_revealed INTEGER NOT NULL DEFAULT 0,
  reopened INTEGER NOT NULL DEFAULT 0,
  cancelled_by TEXT,
  created_at INTEGER NOT NULL,
  confirmed_at INTEGER, at_pickup_at INTEGER, pickup_at INTEGER,
  at_dropoff_at INTEGER, delivered_at INTEGER, cancelled_at INTEGER
);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS orders_customer ON orders(customer_id);
CREATE INDEX IF NOT EXISTS orders_driver ON orders(driver_id);

CREATE TABLE IF NOT EXISTS order_photos (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  upload_id TEXT NOT NULL REFERENCES uploads(id),
  kind TEXT NOT NULL CHECK (kind IN ('listing','pickup','delivery')),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS offers (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  driver_id TEXT NOT NULL REFERENCES users(id),
  price_cents INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (order_id, driver_id)
);

CREATE TABLE IF NOT EXISTS delays (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  new_time TEXT NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ratings (
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_role TEXT NOT NULL CHECK (from_role IN ('customer','driver')),
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (order_id, from_role)
);

CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  important INTEGER NOT NULL DEFAULT 0,
  read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id, created_at);

CREATE TABLE IF NOT EXISTS push_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  thread TEXT NOT NULL,
  sender_id TEXT,
  body TEXT NOT NULL,
  system INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_thread ON messages(thread, created_at);

CREATE TABLE IF NOT EXISTS thread_reads (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  thread TEXT NOT NULL,
  last_read_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, thread)
);

CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id TEXT REFERENCES orders(id),
  type TEXT NOT NULL,
  description TEXT NOT NULL,
  step INTEGER NOT NULL DEFAULT 0,
  question TEXT,
  answer TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS case_photos (case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE, upload_id TEXT NOT NULL REFERENCES uploads(id));
CREATE TABLE IF NOT EXISTS case_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

/* Warteliste der Website (siehe waitlist.ts) */
CREATE TABLE IF NOT EXISTS waitlist (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('driver','customer','company','market','provider','shop')),
  email TEXT NOT NULL COLLATE NOCASE,
  first_name TEXT,
  company_name TEXT,
  zip TEXT NOT NULL,
  in_area INTEGER NOT NULL,
  vehicle_type TEXT,
  consent_version TEXT NOT NULL,
  consent_at INTEGER NOT NULL,
  utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, utm_content TEXT, utm_term TEXT,
  landing_path TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  confirmed_at INTEGER,
  notified_at INTEGER,
  UNIQUE (role, email)
);

CREATE TABLE IF NOT EXISTS payout_accounts (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  holder TEXT NOT NULL,
  iban_enc TEXT NOT NULL,
  iban_masked TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS payouts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  amount_cents INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('requested','processing','paid','failed')),
  holder TEXT NOT NULL,
  iban_enc TEXT NOT NULL,
  iban_masked TEXT NOT NULL,
  reference TEXT NOT NULL,
  fail_reason TEXT,
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);

/* E-Mail: Einmal-Links (nur als HMAC gespeichert) und Postausgang (siehe email.ts) */
CREATE TABLE IF NOT EXISTS email_tokens (
  id TEXT PRIMARY KEY,
  purpose TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  ref TEXT,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS email_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  to_email TEXT NOT NULL,
  template TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_text TEXT,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

/* Transportunternehmen: Firmendaten zu einem Fahrerkonto mit account_type = 'company' (siehe company.ts) */
CREATE TABLE IF NOT EXISTS companies (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  legal_form TEXT NOT NULL,
  street TEXT, zip TEXT, city TEXT,
  vat_id TEXT, tax_no TEXT, register_no TEXT, register_court TEXT,
  fleet_size INTEGER,
  heavy_vehicles INTEGER NOT NULL DEFAULT 0,
  license_no TEXT,
  insurance_confirmed INTEGER NOT NULL DEFAULT 0,
  trade_license_upload TEXT,
  submitted_at INTEGER,
  created_at INTEGER NOT NULL
);

/* Prüfunterlagen (siehe documents.ts) */
CREATE TABLE IF NOT EXISTS driver_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  upload_id TEXT NOT NULL REFERENCES uploads(id),
  kind TEXT NOT NULL CHECK (kind IN ('id_front','id_back','license_front','license_back','selfie','trade_license')),
  created_at INTEGER NOT NULL
);

/* Fahrer-Angebote zum Festpreis (siehe listings.ts) */
CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  driver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  price_cents INTEGER NOT NULL,
  max_size TEXT NOT NULL CHECK (max_size IN ('XS','S','M','L')),
  zips TEXT,
  helpers INTEGER NOT NULL DEFAULT 0,
  driver_photo TEXT REFERENCES uploads(id),
  vehicle_photo TEXT REFERENCES uploads(id),
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE IF NOT EXISTS sms_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  to_phone TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`;

/* Support-Konsole (siehe staff.ts): Mitarbeiterrollen, interne Notizen, Audit-Protokoll */
const STAFF_SCHEMA = `
CREATE TABLE IF NOT EXISTS staff (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  staff_role TEXT NOT NULL CHECK (staff_role IN ('owner','admin','support','viewer')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS case_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  author_id TEXT,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id TEXT,
  actor_label TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_log_time ON audit_log(created_at);
`;

export type Row = Record<string, any>;

/** Startvorlagen für Textbausteine (Titel, Kategorie, Text) – {vorname} ersetzt die Konsole */
const SNIPPET_DEFAULTS: [string, string, string][] = [
  ['Begrüßung', 'Allgemein', 'Hallo {vorname},\ndanke für deine Nachricht. Ich schaue mir das sofort an und melde mich gleich bei dir.'],
  ['Mehr Infos nötig', 'Allgemein', 'Hallo {vorname},\ndamit ich dir helfen kann, brauche ich noch ein paar Angaben: Um welchen Auftrag geht es, und was genau ist passiert? Fotos helfen uns sehr.'],
  ['Storno kostenlos', 'Auftrag', 'Hallo {vorname},\nbis zur Abholung kannst du deinen Auftrag in der App kostenlos stornieren: Auftrag öffnen → „Auftrag stornieren“. Die vorgemerkte Zahlung wird dann freigegeben.'],
  ['Erstattung veranlasst', 'Zahlung', 'Hallo {vorname},\nwir haben die Erstattung veranlasst. Je nach Bank dauert es ein paar Werktage, bis der Betrag wieder auf deinem Konto ist.'],
  ['Prüfung läuft', 'Fahrer', 'Hallo {vorname},\ndeine Unterlagen sind bei uns eingegangen und werden gerade geprüft. Du bekommst eine Nachricht, sobald die Prüfung abgeschlossen ist.'],
  ['Abschluss', 'Abschluss', 'Hallo {vorname},\nich schließe den Fall jetzt ab. Wenn noch etwas offen ist, schreib uns einfach hier im Chat. Viele Grüße, dein BringMove-Team'],
];

export function openDb(path = config.dbPath) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  // Migrationen für bestehende Datenbanken
  const cols = (db.prepare('PRAGMA table_info(orders)').all() as Row[]).map(c => c.name);
  if (!cols.includes('fee_cents')) db.exec('ALTER TABLE orders ADD COLUMN fee_cents INTEGER');
  if (!cols.includes('driver_earning_cents')) db.exec('ALTER TABLE orders ADD COLUMN driver_earning_cents INTEGER');
  const ucols = (db.prepare('PRAGMA table_info(users)').all() as Row[]).map(c => c.name);
  if (!ucols.includes('email_verified')) db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');
  if (!ucols.includes('avatar_upload')) db.exec('ALTER TABLE users ADD COLUMN avatar_upload TEXT');
  if (!ucols.includes('terms_accepted_at')) db.exec('ALTER TABLE users ADD COLUMN terms_accepted_at INTEGER');
  const dcols = (db.prepare('PRAGMA table_info(drivers)').all() as Row[]).map(c => c.name);
  if (!dcols.includes('account_type')) db.exec(`ALTER TABLE drivers ADD COLUMN account_type TEXT NOT NULL DEFAULT 'individual'`);
  // Warteliste: Rolle 'company' (Transportunternehmen) nachrüsten – SQLite kann CHECK nicht per ALTER ändern
  const wsql = String((db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'waitlist'").get() as Row | undefined)?.sql ?? '');
  if (wsql && !wsql.includes("'company'")) {
    const old = (db.prepare('PRAGMA table_info(waitlist)').all() as Row[]).map(c => c.name as string);
    db.exec('ALTER TABLE waitlist RENAME TO waitlist_old');
    db.exec(SCHEMA.slice(SCHEMA.indexOf('CREATE TABLE IF NOT EXISTS waitlist'), SCHEMA.indexOf(');', SCHEMA.indexOf('CREATE TABLE IF NOT EXISTS waitlist')) + 2));
    db.exec(`INSERT INTO waitlist (${old.join(', ')}) SELECT ${old.join(', ')} FROM waitlist_old`);
    db.exec('DROP TABLE waitlist_old');
  }
  const wcols = (db.prepare('PRAGMA table_info(waitlist)').all() as Row[]).map(c => c.name);
  if (!wcols.includes('confirmed_at')) db.exec('ALTER TABLE waitlist ADD COLUMN confirmed_at INTEGER');
  // Führerschein als Prüfunterlage: ältere Datenbanken haben eine engere CHECK-Regel → Tabelle neu anlegen
  const ddl = (db.prepare(`SELECT sql FROM sqlite_master WHERE name = 'driver_documents'`).get() as Row | undefined)?.sql as string | undefined;
  if (ddl && !ddl.includes('license_front')) db.exec(`BEGIN;
    ALTER TABLE driver_documents RENAME TO driver_documents_old;
    CREATE TABLE driver_documents (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, upload_id TEXT NOT NULL REFERENCES uploads(id),
      kind TEXT NOT NULL CHECK (kind IN ('id_front','id_back','license_front','license_back','selfie','trade_license')), created_at INTEGER NOT NULL);
    INSERT INTO driver_documents SELECT * FROM driver_documents_old; DROP TABLE driver_documents_old; COMMIT;`);
  db.exec(STAFF_SCHEMA);
  // Kundenzahlungen (payments.ts)
  db.exec(`CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, customer_id TEXT NOT NULL,
    amount_cents INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('authorized','captured','released','refunded')), provider TEXT NOT NULL, provider_ref TEXT,
    test INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, captured_at INTEGER, refunded_at INTEGER);
    CREATE INDEX IF NOT EXISTS payments_order ON payments(order_id, created_at);`);
  // Live-Verfolgung: Straße/Richtung des Fahrers, Wegpunkte nur während einer Fahrt (werden danach gelöscht)
  const tcols = (db.prepare('PRAGMA table_info(drivers)').all() as Row[]).map(c => c.name);
  if (!tcols.includes('street')) db.exec('ALTER TABLE drivers ADD COLUMN street TEXT');
  if (!tcols.includes('heading')) db.exec('ALTER TABLE drivers ADD COLUMN heading REAL');
  if (!tcols.includes('speed')) db.exec('ALTER TABLE drivers ADD COLUMN speed REAL');
  // Einsatzgebiet (area.ts): Stadtteil, Umkreis, Benachrichtigung auch offline
  if (!tcols.includes('base_zip')) db.exec('ALTER TABLE drivers ADD COLUMN base_zip TEXT');
  if (!tcols.includes('radius_km')) db.exec('ALTER TABLE drivers ADD COLUMN radius_km INTEGER NOT NULL DEFAULT 10');
  if (!tcols.includes('notify_offline')) db.exec('ALTER TABLE drivers ADD COLUMN notify_offline INTEGER NOT NULL DEFAULT 0');
  db.exec(`CREATE TABLE IF NOT EXISTS ride_track (order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, lat REAL NOT NULL, lng REAL NOT NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS ride_track_order ON ride_track(order_id, at);`);
  const ocols = (db.prepare('PRAGMA table_info(orders)').all() as Row[]).map(c => c.name);
  for (const c of ['pickup_lat', 'pickup_lng', 'drop_lat', 'drop_lng']) if (!ocols.includes(c)) db.exec(`ALTER TABLE orders ADD COLUMN ${c} REAL`);
  // Kunden: eine feste Lieferadresse mit Stockwerk und Aufzug
  const acols = (db.prepare('PRAGMA table_info(addresses)').all() as Row[]).map(c => c.name);
  if (!acols.includes('floor')) db.exec('ALTER TABLE addresses ADD COLUMN floor INTEGER NOT NULL DEFAULT 0');
  if (!acols.includes('elevator')) db.exec('ALTER TABLE addresses ADD COLUMN elevator INTEGER NOT NULL DEFAULT 0');
  // Abholung/Übergabe nicht möglich (issues.ts)
  for (const c of ['issue_stage TEXT', 'issue_reason TEXT', 'issue_note TEXT', 'issue_at INTEGER', 'issue_resolved_at INTEGER', 'issue_case_id TEXT']) if (!ocols.includes(c.split(' ')[0])) db.exec(`ALTER TABLE orders ADD COLUMN ${c}`);
  // Tragehilfe: Anzahl Helfer, Stockwerk und Aufzug je Adresse
  if (!ocols.includes('helpers')) db.exec('ALTER TABLE orders ADD COLUMN helpers INTEGER NOT NULL DEFAULT 0');
  for (const c of ['pickup_floor', 'pickup_elevator', 'drop_floor', 'drop_elevator']) if (!ocols.includes(c)) db.exec(`ALTER TABLE orders ADD COLUMN ${c} INTEGER`);
  // Direktbuchung über ein Fahrer-Angebot (listings.ts)
  if (!ocols.includes('listing_id')) db.exec('ALTER TABLE orders ADD COLUMN listing_id TEXT');
  // Gewichtseinschätzung und Link zur Verkaufsanzeige (adlink.ts)
  if (!ocols.includes('weight')) db.exec('ALTER TABLE orders ADD COLUMN weight TEXT');
  if (!ocols.includes('ad_url')) db.exec('ALTER TABLE orders ADD COLUMN ad_url TEXT');
  // Servicepauschale je Auftrag (pricing.ts), festgeschrieben bei Bestätigung
  if (!ocols.includes('service_cents')) db.exec('ALTER TABLE orders ADD COLUMN service_cents INTEGER');
  // Fahrzeugkatalog (vehicles.ts): Modell-ID oder frei eingegebenes Fahrzeug
  const dcols2 = (db.prepare('PRAGMA table_info(drivers)').all() as Row[]).map(c => c.name);
  if (!dcols2.includes('vehicle_model')) db.exec('ALTER TABLE drivers ADD COLUMN vehicle_model TEXT');
  if (!dcols2.includes('vehicle_custom')) db.exec('ALTER TABLE drivers ADD COLUMN vehicle_custom TEXT');
  if (!ocols.includes('direct_driver_id')) db.exec('ALTER TABLE orders ADD COLUMN direct_driver_id TEXT');
  const ccols = (db.prepare('PRAGMA table_info(cases)').all() as Row[]).map(c => c.name);
  if (!ccols.includes('priority')) db.exec(`ALTER TABLE cases ADD COLUMN priority TEXT NOT NULL DEFAULT 'normal'`);
  const rcols = (db.prepare('PRAGMA table_info(ratings)').all() as Row[]).map(c => c.name);
  if (!rcols.includes('comment_hidden')) db.exec('ALTER TABLE ratings ADD COLUMN comment_hidden INTEGER NOT NULL DEFAULT 0');
  const ucols2 = (db.prepare('PRAGMA table_info(users)').all() as Row[]).map(c => c.name);
  if (!ucols2.includes('blocked_at')) db.exec('ALTER TABLE users ADD COLUMN blocked_at INTEGER');
  if (!ucols2.includes('blocked_reason')) db.exec('ALTER TABLE users ADD COLUMN blocked_reason TEXT');
  if (!ccols.includes('assignee_id')) db.exec('ALTER TABLE cases ADD COLUMN assignee_id TEXT');
  // Helfer im Angebot („inkl. X Helfer“); NULL = wie in der Anfrage
  if (!(db.prepare('PRAGMA table_info(offers)').all() as Row[]).some(c => c.name === 'helpers')) db.exec('ALTER TABLE offers ADD COLUMN helpers INTEGER');
  // Marktplatz (market.ts)
  db.exec(`CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, category TEXT NOT NULL, title TEXT NOT NULL, description TEXT,
      condition TEXT NOT NULL, price_cents INTEGER NOT NULL, price_type TEXT NOT NULL, zip TEXT NOT NULL, size TEXT NOT NULL, pickup INTEGER NOT NULL DEFAULT 1, bringmove INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL CHECK (status IN ('active','review','reserved','sold','removed')), review_reason TEXT, removed_reason TEXT, views INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, published_at INTEGER, expires_at INTEGER, sold_at INTEGER, deleted_at INTEGER);
    CREATE INDEX IF NOT EXISTS items_status ON items(status, published_at);
    CREATE INDEX IF NOT EXISTS items_seller ON items(seller_id);
    CREATE TABLE IF NOT EXISTS item_images (item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE, upload_id TEXT NOT NULL REFERENCES uploads(id), position INTEGER NOT NULL, PRIMARY KEY (item_id, position));
    CREATE TABLE IF NOT EXISTS favorites (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, item_id));
    CREATE TABLE IF NOT EXISTS price_offers (id TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE, buyer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount_cents INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('pending','accepted','declined','withdrawn')), created_at INTEGER NOT NULL, decided_at INTEGER);
    CREATE INDEX IF NOT EXISTS price_offers_item ON price_offers(item_id, status);
    CREATE TABLE IF NOT EXISTS purchases (id TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE, buyer_id TEXT NOT NULL REFERENCES users(id), seller_id TEXT NOT NULL REFERENCES users(id),
      price_cents INTEGER NOT NULL, price_offer_id TEXT, payment_mode TEXT NOT NULL DEFAULT 'private' CHECK (payment_mode IN ('private','platform')), handover TEXT NOT NULL CHECK (handover IN ('pickup','bringmove')),
      status TEXT NOT NULL CHECK (status IN ('requested','accepted','completed','declined','cancelled')), transport_order_id TEXT,
      created_at INTEGER NOT NULL, accepted_at INTEGER, completed_at INTEGER, cancelled_at INTEGER, cancel_reason TEXT);
    CREATE INDEX IF NOT EXISTS purchases_item ON purchases(item_id, status);
    CREATE TABLE IF NOT EXISTS purchase_events (id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE, text TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS purchase_ratings (purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE, from_id TEXT NOT NULL, to_id TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('buyer','seller')),
      stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5), comment TEXT, created_at INTEGER NOT NULL, PRIMARY KEY (purchase_id, from_id));
    CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, target_type TEXT NOT NULL, target_id TEXT NOT NULL, reporter_id TEXT, reporter_email TEXT, reason TEXT NOT NULL, details TEXT,
      status TEXT NOT NULL CHECK (status IN ('open','dismissed','actioned')), note TEXT, created_at INTEGER NOT NULL, resolved_at INTEGER);
    CREATE INDEX IF NOT EXISTS reports_target ON reports(target_type, target_id, status);`);
  // Textbausteine der Support-Konsole (snippets.ts) – beim ersten Anlegen mit Startvorlagen
  if (!(db.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'canned_responses'`).get())) {
    db.exec(`CREATE TABLE canned_responses (id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, body TEXT NOT NULL, created_by TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
    const ins = db.prepare('INSERT INTO canned_responses (id, title, category, body, created_at, updated_at) VALUES (?,?,?,?,?,?)');
    for (const [t, c, b] of SNIPPET_DEFAULTS) ins.run(`cr_${randomBytes(9).toString('base64url')}`, t, c, b, Date.now(), Date.now()); // id() ist hier noch nicht initialisiert
  }
  if (!wcols.includes('notified_at')) db.exec('ALTER TABLE waitlist ADD COLUMN notified_at INTEGER');
  // Ab hier nur noch geordnete Migrationen (migrations.ts)
  runMigrations(db);
  return db;
}

export let db = openDb(process.env.NODE_TEST_CONTEXT ? ':memory:' : config.dbPath);
/** nur für Tests: frische In-Memory-Datenbank */
export function resetDb() { db.close(); db = openDb(':memory:'); }

export const one = (sql: string, ...p: any[]): Row | undefined => db.prepare(sql).get(...p) as Row | undefined;
export const all = (sql: string, ...p: any[]): Row[] => db.prepare(sql).all(...p) as Row[];
export const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);

/** Führt fn in einer Transaktion aus (synchron) */
export function tx<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

export const id = (prefix: string) => `${prefix}_${randomBytes(9).toString('base64url')}`;
export const now = () => Date.now();

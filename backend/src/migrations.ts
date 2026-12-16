/* Geordnete Datenbank-Migrationen (Masterplan „Fundament“).
 *
 * Neue Schemaänderungen kommen ab 06.12.2026 NUR noch hierher – als neuer Eintrag am Ende der Liste,
 * nie einen bestehenden Eintrag ändern. Jede Migration läuft genau einmal (Tabelle `schema_migrations`)
 * und in einer Transaktion. Die älteren Ad-hoc-Anpassungen in `openDb()` bleiben, wie sie sind.
 * Läuft auch im Browser (sql.js): keine node:*-Module, nur db.exec / db.prepare. */
import { normalizeSource, normalizeTag } from './utm.ts';
import { DISTRICTS } from './domain.ts';
type Db = { exec(sql: string): void; prepare(sql: string): { get(...p: unknown[]): unknown; all(...p: unknown[]): unknown[]; run(...p: unknown[]): unknown } };
type Migration = { id: string; up: (db: Db) => void };

const cols = (db: Db, table: string) => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(c => c.name);
const addCols = (db: Db, table: string, defs: string[]) => { const have = cols(db, table); for (const d of defs) if (!have.includes(d.split(' ')[0])) db.exec(`ALTER TABLE ${table} ADD COLUMN ${d}`); };

export const MIGRATIONS: Migration[] = [
  {
    // Kaufablauf v2: beidseitige Bestätigung, Reservierungsablauf, Streitfall, vorbereitet für Plattformzahlung
    id: '2026-12-06-01-purchases-v2',
    up: db => {
      // SQLite-Weg für geänderte CHECK-Regeln: neue Tabelle anlegen, kopieren, alte löschen, umbenennen
      // (so bleiben die Verweise in purchase_events/purchase_ratings auf „purchases“ gültig)
      db.exec(`CREATE TABLE purchases_new (id TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES items(id), buyer_id TEXT NOT NULL REFERENCES users(id), seller_id TEXT NOT NULL REFERENCES users(id),
        price_cents INTEGER NOT NULL, price_offer_id TEXT, payment_mode TEXT NOT NULL DEFAULT 'private' CHECK (payment_mode IN ('private','platform')),
        handover TEXT NOT NULL CHECK (handover IN ('pickup','bringmove')),
        status TEXT NOT NULL CHECK (status IN ('requested','accepted','paid','disputed','completed','declined','cancelled')), transport_order_id TEXT,
        created_at INTEGER NOT NULL, accepted_at INTEGER, completed_at INTEGER, cancelled_at INTEGER, cancel_reason TEXT,
        reserved_until INTEGER, reminder_at INTEGER, seller_confirmed_at INTEGER, buyer_confirmed_at INTEGER,
        disputed_at INTEGER, disputed_by TEXT, dispute_reason TEXT, resolved_at INTEGER, resolved_by TEXT, resolution TEXT,
        fee_cents INTEGER NOT NULL DEFAULT 0, paid_at INTEGER, completed_by TEXT)`);
      db.exec(`INSERT INTO purchases_new (id, item_id, buyer_id, seller_id, price_cents, price_offer_id, payment_mode, handover, status, transport_order_id, created_at, accepted_at, completed_at, cancelled_at, cancel_reason)
        SELECT id, item_id, buyer_id, seller_id, price_cents, price_offer_id, payment_mode, handover, status, transport_order_id, created_at, accepted_at, completed_at, cancelled_at, cancel_reason FROM purchases`);
      db.exec('DROP TABLE purchases');
      db.exec('ALTER TABLE purchases_new RENAME TO purchases');
      // Ältere laufende Reservierungen bekommen die normale Frist ab jetzt
      db.exec(`UPDATE purchases SET reserved_until = ${Date.now() + 7 * 86400_000} WHERE status = 'accepted'`);
      db.exec(`UPDATE purchases SET seller_confirmed_at = completed_at, completed_by = 'seller' WHERE status = 'completed'`);
      db.exec(`CREATE INDEX IF NOT EXISTS purchases_item ON purchases(item_id, status);
        CREATE INDEX IF NOT EXISTS purchases_buyer ON purchases(buyer_id, created_at);
        CREATE INDEX IF NOT EXISTS purchases_seller ON purchases(seller_id, created_at);
        CREATE INDEX IF NOT EXISTS purchases_open ON purchases(status, reserved_until);`);
      addCols(db, 'items', ['expiry_notified_at INTEGER']);
      addCols(db, 'reports', ['reporter_ip TEXT']);
      db.exec('CREATE INDEX IF NOT EXISTS reports_reporter ON reports(reporter_id, created_at)');
      db.exec('CREATE INDEX IF NOT EXISTS reports_ip ON reports(reporter_ip, created_at)');
    },
  },
  {
    // Eine bestätigte Handynummer gehört zu genau einem Konto (gegen Zweitkonten und gefälschte Bewertungen).
    // Bestehende Doppelungen: das zuletzt bestätigte Konto verliert die Bestätigung und muss neu bestätigen.
    id: '2026-12-06-02-unique-verified-phone',
    up: db => {
      db.exec(`UPDATE users SET phone_verified = 0 WHERE phone_verified = 1 AND phone IS NOT NULL AND deleted_at IS NULL AND EXISTS (
        SELECT 1 FROM users o WHERE o.phone = users.phone AND o.phone_verified = 1 AND o.deleted_at IS NULL AND o.created_at < users.created_at)`);
      db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_phone_verified ON users(phone) WHERE phone_verified = 1 AND deleted_at IS NULL');
    },
  },
  {
    // Transport aus Kauf: Verkäufer gibt die Abholadresse frei, Auftrag kennt seinen Kauf
    id: '2026-12-06-03-transport-from-purchase',
    up: db => {
      addCols(db, 'purchases', ['pickup_street TEXT', 'pickup_floor INTEGER', 'pickup_elevator INTEGER', 'pickup_shared_at INTEGER']);
      addCols(db, 'orders', ['purchase_id TEXT']);
      db.exec('CREATE INDEX IF NOT EXISTS orders_purchase ON orders(purchase_id)');
    },
  },
  {
    // Fundament: Drosselung in der DB, eigene Tabelle für Marktplatz-Chats (statt LIKE über alle Nachrichten), Suchtext für Inserate
    id: '2026-12-06-04-foundation',
    up: db => {
      db.exec('CREATE TABLE IF NOT EXISTS rate_hits (key TEXT NOT NULL, at INTEGER NOT NULL)');
      db.exec('CREATE INDEX IF NOT EXISTS rate_hits_key ON rate_hits(key, at)');
      db.exec(`CREATE TABLE IF NOT EXISTS item_threads (thread TEXT PRIMARY KEY, item_id TEXT NOT NULL, buyer_id TEXT NOT NULL, seller_id TEXT NOT NULL, created_at INTEGER NOT NULL, last_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX IF NOT EXISTS item_threads_buyer ON item_threads(buyer_id, last_at)');
      db.exec('CREATE INDEX IF NOT EXISTS item_threads_seller ON item_threads(seller_id, last_at)');
      db.exec(`INSERT OR IGNORE INTO item_threads (thread, item_id, buyer_id, seller_id, created_at, last_at)
        SELECT m.thread, i.id, substr(m.thread, length('item:' || i.id || ':') + 1), i.seller_id, MIN(m.created_at), MAX(m.created_at)
        FROM messages m JOIN items i ON m.thread LIKE 'item:' || i.id || ':%' GROUP BY m.thread`);
      addCols(db, 'items', ['search_text TEXT']);
      db.exec('CREATE INDEX IF NOT EXISTS items_live ON items(status, expires_at, published_at)');
      db.exec('CREATE INDEX IF NOT EXISTS item_images_item ON item_images(item_id, position)');
      db.exec('CREATE INDEX IF NOT EXISTS favorites_user ON favorites(user_id, item_id)');
    },
  },
  {
    // Gewerbliche Verkäufer: Händlerprofil mit Pflichtangaben, Prüfung durch das Team, Kennzeichnung der Inserate
    id: '2026-12-06-05-business-sellers',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS business_sellers (user_id TEXT PRIMARY KEY REFERENCES users(id), company_name TEXT NOT NULL, legal_form TEXT NOT NULL,
        street TEXT NOT NULL, zip TEXT NOT NULL, city TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, representative TEXT NOT NULL,
        register_no TEXT, register_court TEXT, vat_id TEXT, small_business INTEGER NOT NULL DEFAULT 0, withdrawal TEXT NOT NULL, terms TEXT,
        status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected')), reject_reason TEXT, submitted_at INTEGER, reviewed_at INTEGER, reviewed_by TEXT, created_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX IF NOT EXISTS business_status ON business_sellers(status, submitted_at)');
      addCols(db, 'items', ['is_business INTEGER NOT NULL DEFAULT 0']);
    },
  },
  {
    // Plattformzahlung im Marktplatz (Testmodus): Zahlung je Kauf mit Positionen, Auszahlung an Verkäufer zurückgehalten
    id: '2026-12-06-06-market-payments',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS market_payments (id TEXT PRIMARY KEY, purchase_id TEXT NOT NULL REFERENCES purchases(id), buyer_id TEXT NOT NULL, seller_id TEXT NOT NULL,
        amount_cents INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('captured','refunded')), payout_status TEXT NOT NULL CHECK (payout_status IN ('held','released','refunded')),
        provider TEXT NOT NULL, provider_ref TEXT, test INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
        captured_at INTEGER, refunded_at INTEGER, payout_released_at INTEGER)`);
      db.exec('CREATE INDEX IF NOT EXISTS market_payments_purchase ON market_payments(purchase_id, created_at)');
      db.exec('CREATE INDEX IF NOT EXISTS market_payments_seller ON market_payments(seller_id, payout_status)');
      db.exec(`CREATE TABLE IF NOT EXISTS payment_lines (id INTEGER PRIMARY KEY AUTOINCREMENT, payment_id TEXT NOT NULL REFERENCES market_payments(id), kind TEXT NOT NULL, label TEXT NOT NULL, amount_cents INTEGER NOT NULL)`);
      db.exec('CREATE INDEX IF NOT EXISTS payment_lines_payment ON payment_lines(payment_id)');
    },
  },
  {
    // Suchaufträge, Hintergrundaufgaben, Servicegebiete, E-Mail-Zusammenfassung, Ticket-Kategorie
    id: '2026-12-06-07-searches-jobs-areas',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS saved_searches (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL,
        query TEXT NOT NULL, notify INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL, last_notified_at INTEGER)`);
      db.exec('CREATE INDEX IF NOT EXISTS saved_searches_user ON saved_searches(user_id, created_at)');
      db.exec(`CREATE TABLE IF NOT EXISTS saved_search_hits (search_id TEXT NOT NULL REFERENCES saved_searches(id) ON DELETE CASCADE, item_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (search_id, item_id))`);
      db.exec(`CREATE TABLE IF NOT EXISTS job_runs (name TEXT PRIMARY KEY, last_run_at INTEGER, last_ok_at INTEGER, last_error TEXT, last_ms INTEGER, runs INTEGER NOT NULL DEFAULT 0, errors INTEGER NOT NULL DEFAULT 0)`);
      // Servicegebiete: Darmstadt ist Gebiet 1 (PLZ aus DISTRICTS in domain.ts; die Koordinaten bleiben dort)
      db.exec(`CREATE TABLE IF NOT EXISTS service_areas (id TEXT PRIMARY KEY, name TEXT NOT NULL, zips TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL)`);
      db.prepare('INSERT OR IGNORE INTO service_areas (id, name, zips, active, created_at) VALUES (?,?,?,1,?)').run('darmstadt', 'Darmstadt und Umgebung', JSON.stringify(Object.keys(DISTRICTS)), Date.now());
      addCols(db, 'notifications', ['emailed_at INTEGER']);
      // Alles, was es schon gibt, gilt als erledigt – sonst bekäme jeder beim ersten Lauf eine Sammel-E-Mail
      db.exec(`UPDATE notifications SET emailed_at = ${Date.now()} WHERE emailed_at IS NULL`);
      db.exec('CREATE INDEX IF NOT EXISTS notifications_mail ON notifications(emailed_at, read, created_at)');
      addCols(db, 'cases', ['category TEXT']);
    },
  },
  {
    // Anzeigen: Biete/Suche, Anzahl, Tausch, Gewicht, Angaben je Kategorie; Werbung (Hochschieben, Hervorheben, Top-Anzeige)
    id: '2026-12-06-08-item-details-promotions',
    up: db => {
      addCols(db, 'items', [`kind TEXT NOT NULL DEFAULT 'offer'`, 'quantity INTEGER NOT NULL DEFAULT 1', 'trade INTEGER NOT NULL DEFAULT 0', 'weight TEXT', 'attrs TEXT',
        'bumped_at INTEGER', 'highlight_until INTEGER', 'top_until INTEGER']);
      db.exec(`CREATE TABLE IF NOT EXISTS item_promotions (id TEXT PRIMARY KEY, item_id TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, amount_cents INTEGER NOT NULL,
        status TEXT NOT NULL, provider TEXT NOT NULL, provider_ref TEXT, test INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, ends_at INTEGER)`);
      db.exec('CREATE INDEX IF NOT EXISTS item_promotions_item ON item_promotions(item_id, created_at)');
      db.exec('CREATE INDEX IF NOT EXISTS item_promotions_user ON item_promotions(user_id, created_at)');
    },
  },
  {
    // Werbung: anteilige Erstattung bei Entfernung durch das Team, Erinnerung vor Ablauf
    id: '2026-12-07-01-promotion-refunds',
    up: db => { addCols(db, 'item_promotions', ['refunded_cents INTEGER', 'refunded_at INTEGER', 'reminded_at INTEGER']); },
  },
  {
    // Verfügbarkeit der Fahrer: feste Zeiten (Wochentag × Zeitfenster) und Abwesenheit
    id: '2026-12-07-02-driver-availability',
    up: db => { addCols(db, 'drivers', ['availability_limited INTEGER NOT NULL DEFAULT 0', 'availability TEXT', 'away_from TEXT', 'away_until TEXT']); },
  },
  {
    // Montage-Service: Abbau beim Abholen / Aufbau beim Liefern (nur Möbel)
    id: '2026-12-07-03-order-assembly',
    up: db => { addCols(db, 'orders', ["assembly TEXT NOT NULL DEFAULT 'none'"]); },
  },
  {
    // Mehrere Fahrer pro Unternehmen: Teamfahrer (drivers.company_id), Einladungen, Zuweisung von Fahrten
    id: '2026-12-07-04-company-team',
    up: db => {
      addCols(db, 'drivers', ['company_id TEXT']);
      addCols(db, 'orders', ['assigned_driver_id TEXT']);
      db.exec(`CREATE TABLE IF NOT EXISTS company_invites (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
        created_at INTEGER NOT NULL, used_by TEXT, used_at INTEGER, revoked_at INTEGER)`);
      db.exec('CREATE INDEX IF NOT EXISTS drivers_company ON drivers(company_id)');
      db.exec('CREATE INDEX IF NOT EXISTS orders_assigned ON orders(assigned_driver_id, status)');
    },
  },
  {
    // Ganz Deutschland (plz.ts): PLZ-Abfragen außerhalb der Servicegebiete für die Nachfrage-Übersicht in der Konsole
    id: '2026-12-07-05-area-interest',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS area_interest (zip TEXT NOT NULL, day TEXT NOT NULL, who TEXT NOT NULL, source TEXT NOT NULL,
        created_at INTEGER NOT NULL, PRIMARY KEY (zip, day, who))`);
      db.exec('CREATE INDEX IF NOT EXISTS area_interest_time ON area_interest(created_at)');
    },
  },
  {
    // „Mit Google anmelden“ (google.ts): Google-Konto-ID am Nutzer
    id: '2026-12-08-01-google-login',
    up: db => {
      addCols(db, 'users', ['google_sub TEXT']);
      db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL');
    },
  },
  {
    // Private Fahrer: Kleingewerbe (angemeldet/später) und Bestätigung der Versicherung (trade.ts)
    id: '2026-12-08-02-driver-trade',
    up: db => { addCols(db, 'drivers', ['trade_status TEXT', 'insurance_confirmed_at INTEGER']); },
  },
  {
    // Datenschutz: Freigabezeitpunkt merken, damit Ausweis-Rückseite/Führerschein 30 Tage danach gelöscht werden
    id: '2026-12-08-03-driver-verified-at',
    up: db => { addCols(db, 'drivers', ['verified_at INTEGER']); },
  },
  {
    // Werbe-Auswertung (campaigns.ts): anonyme Zählung der Wartelisten-Eintragungen je Quelle (bleibt, auch wenn der
    // Eintrag später gelöscht wird – ohne E-Mail/Name/PLZ) und eingetragene Werbeausgaben
    id: '2026-12-09-01-campaigns',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS waitlist_signups (id TEXT PRIMARY KEY, role TEXT NOT NULL, source TEXT NOT NULL, medium TEXT,
        campaign TEXT, content TEXT, in_area INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, confirmed_at INTEGER)`);
      db.exec('CREATE INDEX IF NOT EXISTS waitlist_signups_time ON waitlist_signups(created_at)');
      db.exec(`CREATE TABLE IF NOT EXISTS ad_spend (id TEXT PRIMARY KEY, source TEXT NOT NULL, campaign TEXT, day TEXT NOT NULL,
        cents INTEGER NOT NULL, note TEXT, created_by TEXT, created_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX IF NOT EXISTS ad_spend_day ON ad_spend(day)');
      const rows = db.prepare('SELECT id, role, utm_source, utm_medium, utm_campaign, utm_content, in_area, created_at, confirmed_at FROM waitlist').all() as Record<string, any>[];
      const ins = db.prepare('INSERT OR IGNORE INTO waitlist_signups (id, role, source, medium, campaign, content, in_area, created_at, confirmed_at) VALUES (?,?,?,?,?,?,?,?,?)');
      for (const r of rows) ins.run(r.id, r.role, normalizeSource(r.utm_source), normalizeTag(r.utm_medium), normalizeTag(r.utm_campaign), normalizeTag(r.utm_content), r.in_area ? 1 : 0, r.created_at, r.confirmed_at ?? null);
    },
  },  {
    // Auszahlung an Verkäufer (sellerpay.ts): Auszahlungskonto beim Zahlungsanbieter je Nutzer, Auszahlung je Marktplatz-Zahlung
    id: '2026-12-10-01-seller-payouts',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS payee_accounts (user_id TEXT PRIMARY KEY REFERENCES users(id), provider TEXT NOT NULL, provider_ref TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending','active')), holder TEXT NOT NULL, iban_masked TEXT, test INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
      addCols(db, 'market_payments', ['payout_ref TEXT', 'paid_out_at INTEGER']);
    },
  },  {
    // Kaufablauf: Zahlungsfrist (Erinnerung), Erinnerung vor dem automatischen Abschluss, Teilerstattung im Streitfall
    id: '2026-12-10-02-purchase-flow',
    up: db => { addCols(db, 'purchases', ['pay_reminder_at INTEGER', 'confirm_reminder_at INTEGER', 'partial_refund_cents INTEGER']); },
  },  {
    // Zwei-Faktor-Anmeldung (TOTP) für Mitarbeitende der Konsole; Schlüssel verschlüsselt (payouts.ts encrypt)
    id: '2026-12-10-03-staff-2fa',
    up: db => { addCols(db, 'users', ['totp_secret TEXT', 'totp_pending TEXT', 'totp_enabled_at INTEGER', 'totp_last_step INTEGER']); },
  },
  {
    // Warteliste: vierte Gruppe „Marktplatz“ (Kaufen & Verkaufen) – SQLite kann CHECK nur über eine neue Tabelle ändern
    id: '2026-12-11-01-waitlist-market',
    up: db => {
      const sql = String((db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'waitlist'").get() as { sql?: string } | undefined)?.sql ?? '');
      if (!sql || sql.includes("'market'")) return;
      db.exec(sql.replace("'company')", "'company','market')").replace(/CREATE TABLE (IF NOT EXISTS )?"?waitlist"?/, 'CREATE TABLE waitlist_new'));
      db.exec('INSERT INTO waitlist_new SELECT * FROM waitlist');
      db.exec('DROP TABLE waitlist');
      db.exec('ALTER TABLE waitlist_new RENAME TO waitlist');
    },
  },
  {
    id: '2026-12-11-02-user-bio',
    up: db => {
      const cols = (db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map(c => c.name);
      if (!cols.includes('bio')) db.exec('ALTER TABLE users ADD COLUMN bio TEXT');
    },
  },
  {
    // Welcher Fassung der AGB (oder der Testphase) das Konto zugestimmt hat – terms.ts
    id: '2026-12-13-01-terms-version',
    up: db => {
      const cols = (db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map(c => c.name);
      if (!cols.includes('terms_version')) db.exec('ALTER TABLE users ADD COLUMN terms_version TEXT');
      // Alle Konten bis hierher stammen aus der Testphase (Zustimmung zur Testphase, nicht zu AGB)
      db.exec("UPDATE users SET terms_version = 'testphase' WHERE terms_version IS NULL AND role <> 'admin'");
    },
  },
  {
    // Transportarten (modes.ts): Fahrer mit Auto/Lastenrad/Fahrrad/zu Fuß, Angebot und Auftrag mit gewählter Transportart
    id: '2026-12-16-01-transport-modes',
    up: db => {
      const cols = (t: string) => (db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map(c => c.name);
      if (!cols('drivers').includes('modes')) db.exec("ALTER TABLE drivers ADD COLUMN modes TEXT NOT NULL DEFAULT 'car'");
      if (!cols('offers').includes('mode')) db.exec('ALTER TABLE offers ADD COLUMN mode TEXT');
      if (!cols('orders').includes('mode')) db.exec('ALTER TABLE orders ADD COLUMN mode TEXT');
      // Neue Größe XS („passt in einen Rucksack“): CHECK-Bedingungen von orders.size und listings.max_size erweitern.
      // SQLite ändert CHECK nur über eine neue Tabelle; Indizes werden danach wiederhergestellt.
      for (const [table, col] of [['orders', 'size'], ['listings', 'max_size']] as const) {
        const sql = String((db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) as { sql?: string } | undefined)?.sql ?? '');
        const check = `${col} IN ('S','M','L')`;
        if (!sql.includes(check)) continue;
        const indexes = (db.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL").all(table) as { sql: string }[]).map(r => r.sql);
        db.exec(sql.replace(check, `${col} IN ('XS','S','M','L')`).replace(new RegExp(`CREATE TABLE (IF NOT EXISTS )?"?${table}"?`), `CREATE TABLE ${table}_new`));
        db.exec(`INSERT INTO ${table}_new SELECT * FROM ${table}`);
        db.exec(`DROP TABLE ${table}`);
        db.exec(`ALTER TABLE ${table}_new RENAME TO ${table}`);
        for (const ix of indexes) db.exec(ix);
      }
    },
  },
  {
    // Empfehlungsprogramm „Freunde werben Freunde“ (referrals.ts) – standardmäßig AUS.
    // Guthabenbuch (credit_ledger) wird nie geändert, nur ergänzt; eindeutiger Schlüssel verhindert Doppelbuchungen.
    id: '2026-12-16-02-referrals',
    up: db => {
      const cols = (t: string) => (db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map(c => c.name);
      if (!cols('users').includes('referral_code')) db.exec('ALTER TABLE users ADD COLUMN referral_code TEXT');
      db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code) WHERE referral_code IS NOT NULL');
      if (!cols('orders').includes('credit_cents')) db.exec('ALTER TABLE orders ADD COLUMN credit_cents INTEGER NOT NULL DEFAULT 0');
      db.exec(`CREATE TABLE IF NOT EXISTS referrals (
        id TEXT PRIMARY KEY,
        referrer_id TEXT NOT NULL REFERENCES users(id),
        referee_id TEXT NOT NULL UNIQUE REFERENCES users(id),
        code TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending','waiting','budget','review','granted','rejected','expired','reversed')),
        order_id TEXT REFERENCES orders(id),
        delivered_at INTEGER, due_at INTEGER, granted_at INTEGER, closed_at INTEGER,
        flag TEXT, reason TEXT,
        test INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      )`);
      db.exec('CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_id)');
      db.exec('CREATE INDEX IF NOT EXISTS idx_referrals_status ON referrals(status)');
      db.exec(`CREATE TABLE IF NOT EXISTS credit_ledger (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id),
        kind TEXT NOT NULL CHECK (kind IN ('bonus','redeem','return','reversal','expire')),
        amount_cents INTEGER NOT NULL,
        budget_cents INTEGER NOT NULL DEFAULT 0,
        lot_id TEXT NOT NULL,
        expires_at INTEGER,
        order_id TEXT, referral_id TEXT,
        uniq TEXT NOT NULL UNIQUE,
        note TEXT, actor TEXT,
        test INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      )`);
      db.exec('CREATE INDEX IF NOT EXISTS idx_credit_user ON credit_ledger(user_id)');
      db.exec('CREATE INDEX IF NOT EXISTS idx_credit_lot ON credit_ledger(lot_id)');
      db.exec('CREATE INDEX IF NOT EXISTS idx_credit_order ON credit_ledger(order_id)');
      db.exec(`CREATE TABLE IF NOT EXISTS referral_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        enabled INTEGER NOT NULL DEFAULT 0,
        referrer_cents INTEGER NOT NULL DEFAULT 500,
        referee_cents INTEGER NOT NULL DEFAULT 500,
        budget_cents INTEGER NOT NULL DEFAULT 15000,
        updated_at INTEGER, updated_by TEXT
      )`);
      db.exec('INSERT OR IGNORE INTO referral_settings (id, enabled) VALUES (1, 0)');
      db.exec('CREATE TABLE IF NOT EXISTS referral_blocks (user_id TEXT PRIMARY KEY REFERENCES users(id), reason TEXT NOT NULL, actor TEXT, created_at INTEGER NOT NULL)');
      db.exec('CREATE TABLE IF NOT EXISTS referral_phone_hashes (hash TEXT PRIMARY KEY, created_at INTEGER NOT NULL)');
      db.exec('CREATE TABLE IF NOT EXISTS credit_reminders (lot_id TEXT PRIMARY KEY, sent_at INTEGER NOT NULL)');
    },
  },
];

export function runMigrations(db: Db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)');
  const done = new Set((db.prepare('SELECT id FROM schema_migrations').all() as { id: string }[]).map(r => r.id));
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN');
    try {
      m.up(db);
      db.prepare('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)').run(m.id, Date.now());
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw new Error(`Migration ${m.id} fehlgeschlagen: ${(e as Error).message}`); }
    finally { db.exec('PRAGMA foreign_keys = ON'); }
  }
}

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
    // Transport-Erstattungen (refunds.ts): Teil- und Vollerstattung mit dokumentierter Verantwortung,
    // Zuordnung jeder Auszahlung zu Fahrten, Rückforderungen mit Prüfung und Widerspruch – keine stille Verrechnung.
    // Nur neue Tabellen/Spalten; payments.status und alle festgeschriebenen Auftragswerte bleiben unverändert.
    id: '2026-12-17-01-transport-refunds',
    up: db => {
      addCols(db, 'payments', ['refunded_cents INTEGER NOT NULL DEFAULT 0']);
      db.exec(`CREATE TABLE IF NOT EXISTS order_refunds (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL REFERENCES orders(id),
        payment_id TEXT NOT NULL,
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        price_part_cents INTEGER NOT NULL DEFAULT 0,
        service_part_cents INTEGER NOT NULL DEFAULT 0,
        liability TEXT NOT NULL CHECK (liability IN ('unclear','platform','driver','customer','goodwill','legacy')),
        fee_reversal_cents INTEGER NOT NULL DEFAULT 0,
        earning_reversal_cents INTEGER NOT NULL DEFAULT 0,
        case_id TEXT, reason TEXT NOT NULL, actor TEXT,
        idem_key TEXT UNIQUE,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX IF NOT EXISTS idx_order_refunds_order ON order_refunds(order_id)');
      db.exec('CREATE INDEX IF NOT EXISTS idx_order_refunds_created ON order_refunds(created_at)');
      // Jede Entscheidung über die Verantwortung einzeln (auch die erste „ungeklärt“)
      db.exec(`CREATE TABLE IF NOT EXISTS refund_liability_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        refund_id TEXT NOT NULL REFERENCES order_refunds(id),
        from_liability TEXT, to_liability TEXT NOT NULL, reason TEXT NOT NULL, actor TEXT, created_at INTEGER NOT NULL)`);
      db.exec(`CREATE TABLE IF NOT EXISTS driver_claims (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id),
        order_id TEXT NOT NULL REFERENCES orders(id),
        refund_id TEXT NOT NULL UNIQUE REFERENCES order_refunds(id),
        amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
        withheld_cents INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK (status IN ('review','disputed','confirmed','settled_order','settled_transfer','settled_offset','waived')),
        statement_due_at INTEGER,
        reason TEXT NOT NULL, evidence TEXT, decision_note TEXT, decided_by TEXT, decided_at INTEGER,
        dispute_text TEXT, disputed_at INTEGER,
        offset_consent_at INTEGER, offset_consent_text TEXT,
        settled_at INTEGER, settled_by TEXT,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX IF NOT EXISTS idx_driver_claims_user ON driver_claims(user_id, status)');
      // Stellungnahmen des Fahrers (Text + eigene Fotos als Belege) und lückenloser Verlauf jeder Rückforderung
      db.exec(`CREATE TABLE IF NOT EXISTS claim_statements (
        id TEXT PRIMARY KEY,
        claim_id TEXT NOT NULL REFERENCES driver_claims(id),
        user_id TEXT NOT NULL REFERENCES users(id),
        text TEXT NOT NULL, photo_ids TEXT NOT NULL DEFAULT '[]',
        after_decision INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX IF NOT EXISTS idx_claim_statements_claim ON claim_statements(claim_id)');
      db.exec(`CREATE TABLE IF NOT EXISTS claim_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        claim_id TEXT NOT NULL REFERENCES driver_claims(id),
        kind TEXT NOT NULL, actor TEXT, text TEXT,
        created_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX IF NOT EXISTS idx_claim_events_claim ON claim_events(claim_id)');
      db.exec(`CREATE TABLE IF NOT EXISTS payout_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        payout_id TEXT NOT NULL REFERENCES payouts(id),
        order_id TEXT, claim_id TEXT,
        kind TEXT NOT NULL CHECK (kind IN ('earning','claim_offset','unassigned')),
        amount_cents INTEGER NOT NULL,
        created_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX IF NOT EXISTS idx_payout_items_payout ON payout_items(payout_id)');
      db.exec('CREATE INDEX IF NOT EXISTS idx_payout_items_order ON payout_items(order_id)');

      const t = Date.now();
      // 1) Altfälle: Erstattungen vor dieser Korrektur bilden ihr bisheriges Verhalten exakt nach
      //    (Verdienst und Provision zählten nicht mehr) – so ändert sich kein Guthaben durch die Migration.
      const refunded = db.prepare(`SELECT p.id, p.order_id, p.amount_cents, p.refunded_at, p.updated_at, o.price_cents, o.fee_cents, o.driver_earning_cents
        FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.status = 'refunded'`).all() as Record<string, any>[];
      for (const p of refunded) {
        const price = Math.min(p.price_cents ?? 0, p.amount_cents);
        const at = p.refunded_at ?? p.updated_at ?? t;
        const rid = `rf_legacy_${p.id}`;
        if (db.prepare('SELECT 1 FROM order_refunds WHERE payment_id = ?').get(p.id)) continue; // schon übernommen
        if (!(p.amount_cents > 0)) continue; // Zahlung ohne Betrag: nichts zu übernehmen (CHECK amount_cents > 0)
        db.prepare(`INSERT OR IGNORE INTO order_refunds (id, order_id, payment_id, amount_cents, price_part_cents, service_part_cents, liability, fee_reversal_cents, earning_reversal_cents, reason, actor, created_at, updated_at)
          VALUES (?,?,?,?,?,?, 'legacy', ?,?, ?, 'Migration', ?, ?)`).run(rid, p.order_id, p.id, p.amount_cents, price, p.amount_cents - price, p.fee_cents ?? 0, p.driver_earning_cents ?? 0,
          'Erstattung vor der Korrektur (Altfall) – Verantwortung nicht dokumentiert', at, t);
        db.prepare(`INSERT INTO refund_liability_log (refund_id, from_liability, to_liability, reason, actor, created_at) VALUES (?, NULL, 'legacy', ?, 'Migration', ?)`)
          .run(rid, 'Übernommen aus der Zeit vor der Korrektur; Guthaben unverändert', t);
        db.prepare('UPDATE payments SET refunded_cents = amount_cents WHERE id = ?').run(p.id);
      }
      // 2) Bestehende Auszahlungen den Fahrten zuordnen (chronologisch, mit dem ursprünglichen Verdienst).
      //    Nicht zuordenbare Reste werden als „unassigned“ festgehalten, damit Summen exakt bleiben.
      const payouts = db.prepare(`SELECT id, user_id, amount_cents, created_at FROM payouts WHERE status != 'failed' ORDER BY user_id, created_at`).all() as Record<string, any>[];
      const used = new Map<string, number>();
      for (const po of payouts) {
        if (db.prepare('SELECT 1 FROM payout_items WHERE payout_id = ?').get(po.id)) continue; // schon zugeordnet
        let rest = po.amount_cents as number;
        const orders = db.prepare(`SELECT o.id, o.driver_earning_cents e FROM orders o
          WHERE o.driver_id = ? AND o.status = 'delivered' AND o.driver_earning_cents IS NOT NULL AND o.delivered_at <= ?
            AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id AND p.status NOT IN ('captured','refunded')
              AND p.rowid = (SELECT p2.rowid FROM payments p2 WHERE p2.order_id = o.id ORDER BY p2.created_at DESC, p2.rowid DESC LIMIT 1))
          ORDER BY o.delivered_at, o.id`).all(po.user_id, po.created_at) as Record<string, any>[];
        for (const o of orders) {
          if (rest <= 0) break;
          const free = (o.e as number) - (used.get(o.id) ?? 0);
          if (free <= 0) continue;
          const take = Math.min(free, rest);
          db.prepare(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) VALUES (?,?, 'earning', ?, ?)`).run(po.id, o.id, take, t);
          used.set(o.id, (used.get(o.id) ?? 0) + take); rest -= take;
        }
        if (rest !== 0) db.prepare(`INSERT INTO payout_items (payout_id, order_id, kind, amount_cents, created_at) VALUES (?, NULL, 'unassigned', ?, ?)`).run(po.id, rest, t);
      }
    },
  },
  {
    // Anmeldung mit Fingerabdruck (Passkeys) für die Support-Konsole (passkeys.ts): öffentliche Schlüssel je Gerät + einmalige Challenges
    id: '2026-12-19-01-staff-passkeys',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS staff_passkeys (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        public_key TEXT NOT NULL,
        alg INTEGER NOT NULL,
        sign_count INTEGER NOT NULL DEFAULT 0,
        rp_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        last_used_at INTEGER
      )`);
      db.exec('CREATE INDEX IF NOT EXISTS staff_passkeys_user ON staff_passkeys(user_id)');
      db.exec(`CREATE TABLE IF NOT EXISTS webauthn_challenges (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        purpose TEXT NOT NULL,
        challenge TEXT NOT NULL,
        rp_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      )`);
    },
  },
  {
    // Neuer Abholcode durch den Support: Der Verkäufer hat per SMS nur den alten Code – ab dann gibt ihn der Kunde weiter (codeVia)
    id: '2026-12-20-01-pickup-code-renewed',
    up: db => {
      db.exec('ALTER TABLE orders ADD COLUMN pickup_code_renewed_at INTEGER');
    },
  },
  {
    // Marktplatz-Entwürfe: Inserat zwischenspeichern, auch unvollständig (Formular als JSON, nur für den Verfasser sichtbar)
    id: '2026-12-21-01-item-drafts',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS item_drafts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        data TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`);
      db.exec('CREATE INDEX IF NOT EXISTS item_drafts_user ON item_drafts (user_id, updated_at)');
    },
  },
  {
    // Auszahlungsschutz (Variante M): gespeicherte, verschlüsselte SEPA-Exportdateien und ihre Posten.
    // Nur neue Tabellen und Indizes – keine Änderung an bestehenden Tabellen, keine Datenänderung, keine Umschlüsselung.
    id: '2026-12-17-02-sepa-exports',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS sepa_exports (
        id TEXT PRIMARY KEY,
        msg_id TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL, execution_date TEXT NOT NULL,
        created_by_id TEXT, created_by_label TEXT NOT NULL,
        tx_count INTEGER NOT NULL, total_cents INTEGER NOT NULL,
        debtor_name TEXT NOT NULL, debtor_iban TEXT NOT NULL,
        xml_enc TEXT NOT NULL, xml_sha256 TEXT NOT NULL, key_id TEXT NOT NULL,
        fetch_count INTEGER NOT NULL DEFAULT 0, last_fetched_at INTEGER)`);
      db.exec(`CREATE TABLE IF NOT EXISTS sepa_export_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        export_id TEXT NOT NULL REFERENCES sepa_exports(id),
        payout_id TEXT NOT NULL UNIQUE REFERENCES payouts(id),
        position INTEGER NOT NULL, amount_cents INTEGER NOT NULL, reference TEXT NOT NULL,
        user_id TEXT NOT NULL, recipient_fp TEXT NOT NULL)`);
      db.exec('CREATE INDEX IF NOT EXISTS idx_sepa_export_items_export ON sepa_export_items(export_id)');
      db.exec('CREATE INDEX IF NOT EXISTS idx_sepa_exports_key ON sepa_exports(key_id)');
    },
  },
  {
    // „Mit Apple anmelden“ (apple.ts): Apple-Konto-ID am Nutzer
    id: '2026-12-21-02-apple-login',
    up(db) {
      addCols(db, 'users', ['apple_sub TEXT']);
      db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_apple_sub ON users(apple_sub) WHERE apple_sub IS NOT NULL');
    },
  },
  {
    // Kuriere in Eigenverantwortung (Wunsch Eigentümer 21.12.2026): auch ohne Gewerbe; dafür zwei Bestätigungen mit Zeitpunkt
    // (Pflichten wie Gewerbe/Steuern selbst erfüllen · selbstständig, Verträge direkt mit Auftraggebern, BringMove vermittelt nur)
    id: '2026-12-21-03-courier-own-responsibility',
    up(db) {
      addCols(db, 'drivers', ['duties_confirmed_at INTEGER', 'independent_confirmed_at INTEGER']);
    },
  },
  {
    // Zeitpunkt, zu dem der Kunde beim Buchen dem vorzeitigen Beginn der Vermittlung zugestimmt hat (Widerrufsrecht)
    id: '2026-12-21-04-withdrawal-consent',
    up: db => { addCols(db, 'orders', ['withdrawal_consent_at INTEGER']); },
  },
  {
    // Provisionssatz je Auftrag festschreiben (Gebühren 8 % + 2 €, 21.12.2026). Bestehende Aufträge bleiben NULL = alter Satz wird
    // über fee_cents (bereits gebucht) bzw. den aktuellen Satz bestimmt.
    id: '2026-12-21-05-order-fee-percent',
    up: db => {
      addCols(db, 'orders', ['fee_percent REAL']);
      // Bereits bestätigte, noch nicht abgerechnete Aufträge behalten den bisherigen Satz (vorher Standard 10 %)
      const before = Number(process.env.PLATFORM_FEE_PERCENT ?? 10);
      db.prepare(`UPDATE orders SET fee_percent = ? WHERE price_cents IS NOT NULL AND fee_cents IS NULL AND confirmed_at IS NOT NULL`).run(before);
    },
  },
  {
    // Wunschpreis des Kunden (Lieferpreis ohne Pauschale; 0 = Nachbarschaftshilfe, nur Trinkgeld) und Art des Angebots
    // ('accept' = zum Wunschpreis, 'counter' = Gegenangebot, 'neighbor' = Nachbarschaftshilfe 0 €). Alte Zeilen: NULL.
    id: '2026-12-21-06-wish-price',
    up: db => { addCols(db, 'orders', ['wish_price_cents INTEGER']); addCols(db, 'offers', ['kind TEXT']); },
  },
  {
    // Trinkgeld nach der Lieferung (100 % an den Kurier), höchstens eins je Auftrag
    id: '2026-12-21-07-order-tips',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS order_tips (
        id TEXT PRIMARY KEY, order_id TEXT NOT NULL UNIQUE REFERENCES orders(id), customer_id TEXT NOT NULL, driver_id TEXT NOT NULL,
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0), provider TEXT NOT NULL, provider_ref TEXT, test INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX IF NOT EXISTS order_tips_driver ON order_tips(driver_id)');
    },
  },
  {
    // Reine Vermittlung (Eigentümer 21.12.2026): Lieferpreis direkt zwischen Auftraggeber und Kurier, über BringMove nur die
    // Servicegebühr. settlement 'direct' wird bei Bestätigung gesetzt; bestehende Aufträge bleiben NULL = früheres Modell.
    // courier_status (private_cost_sharing | commercial) ist aus Kontoart und trade_status berechnet – nie getrennt pflegen.
    // „Nachbarschaftshilfe“ (nur auf dem Entwicklungsstand) entfällt: zu Fuß/Rad ist gewerblich, Nachweis nachreichen.
    id: '2026-12-21-08-direct-settlement',
    up: db => {
      addCols(db, 'orders', ['settlement TEXT']);
      db.exec(`UPDATE drivers SET trade_status = 'later' WHERE trade_status = 'neighbor'`);
      db.exec(`ALTER TABLE drivers ADD COLUMN courier_status TEXT GENERATED ALWAYS AS (CASE
        WHEN account_type = 'company' THEN 'commercial' WHEN account_type != 'individual' THEN NULL
        WHEN trade_status = 'none' THEN 'private_cost_sharing' WHEN trade_status IN ('registered', 'later') THEN 'commercial' END) VIRTUAL`);
    },
  },
  {
    // Eine Zahlungswahrheit (Eigentümer 21.12.2026, letzte Fassung): Gesamtbetrag wieder über die Plattform, 8 % Provision.
    // „Direktzahlung“ gab es nur auf dem Entwicklungsstand/in der Demo (Testzahlungen). Noch laufende Test-Aufträge werden auf den
    // Gesamtbetrag vorgemerkt; echte Zahlungen (test = 0) und abgeschlossene Aufträge bleiben unverändert.
    id: '2026-12-21-09-platform-payment',
    up: db => {
      const running = `SELECT id FROM orders WHERE settlement = 'direct' AND status IN ('confirmed','at_pickup','in_transit','at_dropoff')`;
      db.exec(`UPDATE payments SET status = 'authorized', captured_at = NULL, amount_cents = (SELECT o.price_cents + COALESCE(o.service_cents, 0) FROM orders o WHERE o.id = payments.order_id)
        WHERE test = 1 AND status = 'captured' AND order_id IN (${running})`);
      db.exec(`UPDATE orders SET fee_percent = 8 WHERE id IN (${running}) AND id IN (SELECT order_id FROM payments WHERE test = 1)`);
      db.exec(`UPDATE orders SET settlement = NULL WHERE settlement = 'direct' AND status NOT IN ('delivered','cancelled')`);
    },
  },
  {
    // Nachweis der Pflicht-Bestätigungen (nur anfügen, nie ändern): wer, welche Checkbox, welche Textfassung, wann, welcher Status.
    // Altbestand: nur Bestätigungen übernehmen, die wirklich abgegeben wurden – independent_confirmed_at wurde zeitweise automatisch
    // mitgesetzt und zählt deshalb nicht. Texte je Fassung: CONFIRMATIONS in trade.ts.
    id: '2026-12-21-10-courier-confirmations',
    up: db => {
      db.exec(`CREATE TABLE courier_confirmations (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), checkbox_key TEXT NOT NULL, text_version TEXT NOT NULL,
        accepted_at INTEGER NOT NULL, courier_status TEXT NOT NULL CHECK (courier_status IN ('private_cost_sharing','commercial')))`);
      db.exec('CREATE INDEX courier_confirmations_user ON courier_confirmations(user_id, accepted_at)');
      for (const [key, col] of [['duties', 'duties_confirmed_at'], ['insurance', 'insurance_confirmed_at']])
        db.exec(`INSERT INTO courier_confirmations (id, user_id, checkbox_key, text_version, accepted_at, courier_status)
          SELECT 'cc_alt_${key}_' || user_id, user_id, '${key}', 'altbestand', ${col}, courier_status FROM drivers WHERE ${col} IS NOT NULL AND courier_status IS NOT NULL`);
    },
  },
  {
    // Jahressummen je Anbieter für das Plattformen-Steuertransparenzgesetz (psttg.ts); wird aus den Aufträgen neu berechnet
    id: '2026-12-21-11-provider-year-totals',
    up: db => {
      db.exec(`CREATE TABLE provider_year_totals (
        user_id TEXT NOT NULL REFERENCES users(id), year INTEGER NOT NULL, transactions INTEGER NOT NULL, revenue_cents INTEGER NOT NULL,
        fee_cents INTEGER NOT NULL, tip_cents INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, year))`);
    },
  },
  {
    // Hinweise in Stufen mit Lesebestätigung (hints.ts), Dringlichkeit der Meldungen (moderation.ts), Kurier-Abo nur als Struktur (subscription.ts)
    id: '2026-12-21-12-hints-triage-subscription',
    up: db => {
      db.exec(`CREATE TABLE courier_hints (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), year INTEGER NOT NULL, stage INTEGER NOT NULL, text_version TEXT NOT NULL,
        title TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL, confirmed_at INTEGER, UNIQUE (user_id, year, stage))`);
      db.exec(`ALTER TABLE reports ADD COLUMN triage TEXT CHECK (triage IN ('red','yellow','green'))`); // NULL = Vorschlag nach Grund
      db.exec(`CREATE TABLE courier_subscriptions (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), plan TEXT NOT NULL CHECK (plan IN ('car','bike','foot')),
        status TEXT NOT NULL CHECK (status IN ('active','cancelled','ended')), price_cents INTEGER NOT NULL, text_version TEXT NOT NULL,
        started_at INTEGER NOT NULL, cancelled_at INTEGER, ends_at INTEGER)`);
      db.exec('CREATE INDEX courier_subscriptions_user ON courier_subscriptions(user_id, status)');
    },
  },
  {
    // Live-Standort nur mit Freigabe je Auftrag (location.ts). Bisher gespeicherte Standorte und Wegpunkte werden gelöscht,
    // die alten Spalten in drivers und die Tabelle ride_track bleiben leer und ungenutzt.
    id: '2026-12-22-01-location-sharing',
    up: db => {
      db.exec(`CREATE TABLE location_shares (
        id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id), text_version TEXT NOT NULL,
        started_at INTEGER NOT NULL, ended_at INTEGER, end_reason TEXT, lat REAL, lng REAL, heading INTEGER, located_at INTEGER)`);
      db.exec('CREATE UNIQUE INDEX location_shares_order ON location_shares(order_id) WHERE ended_at IS NULL');
      db.exec('CREATE UNIQUE INDEX location_shares_user ON location_shares(user_id) WHERE ended_at IS NULL');
      db.exec('DELETE FROM ride_track');
      db.exec('UPDATE drivers SET lat = NULL, lng = NULL, location_at = NULL, street = NULL, heading = NULL, speed = NULL');
    },
  },
  {
    // Zahlung beim Buchen, Freigabe nach dem PIN: unveränderten Textbaustein „Storno kostenlos“ angleichen (eigene Fassungen des Teams bleiben)
    id: '2026-12-22-02-snippet-refund',
    up: db => { db.prepare('UPDATE canned_responses SET body = replace(body, ?, ?)').run('Die vorgemerkte Zahlung wird dann freigegeben.', 'Du bekommst dann den vollen Betrag zurück.'); },
  },
  {
    // Mehrere Gegenstände je Transport (items.ts): eigene Tabelle, `orders` bleibt unverändert (Freigabe Eigentümer 22.12.2026)
    id: '2026-12-22-03-order-items',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS order_items (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        name TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        size TEXT NOT NULL CHECK (size IN ('XS','S','M','L')),
        picked_up_at INTEGER, delivered_at INTEGER,
        created_at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS order_items_order ON order_items(order_id, position);`);
    },
  },
  {
    // Fahrzeug auswählen (vehicleneed.ts): Mindest-Fahrzeugstufe einer Anfrage, keine Zeile = „Passend“. Nur neue Tabelle.
    id: '2026-12-22-04-order-vehicle-needs',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS order_vehicle_needs (
        order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
        need TEXT NOT NULL CHECK (need IN ('kombi','transporter')),
        created_at INTEGER NOT NULL);`);
    },
  },
  {
    // Sofort-Transport (express.ts): 2-Stunden-Fenster und 15-Minuten-Angebotsfrist, keine Zeile = normale Anfrage. Nur neue Tabelle.
    id: '2026-12-22-05-order-express',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS order_express (
        order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
        offer_deadline_at INTEGER NOT NULL,
        window_end_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL);`);
    },
  },
  {
    // Geschäfte → Kunden (recipients.ts): Empfänger einer Lieferung (Name, E-Mail, geheimer Verfolgungslink). Nur neue Tabelle.
    id: '2026-12-22-06-order-recipients',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS order_recipients (
        order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        token TEXT NOT NULL UNIQUE,
        notified_at INTEGER,
        created_at INTEGER NOT NULL);`);
    },
  },
  {
    // Anfrage verfeinern (details.ts): freiwillige Zusatzangaben je Anfrage, keine Zeile = keine Angaben. Nur neue Tabelle.
    id: '2026-12-23-01-order-details',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS order_details (
        order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
        furniture_type TEXT,
        fragile INTEGER NOT NULL DEFAULT 0, sensitive INTEGER NOT NULL DEFAULT 0, packed INTEGER NOT NULL DEFAULT 0,
        pickup_place TEXT, drop_place TEXT, drop_place_note TEXT,
        pickup_access TEXT, drop_access TEXT,
        drop_contact_name TEXT, drop_contact_phone TEXT,
        created_at INTEGER NOT NULL);`);
    },
  },
  {
    // Gründe beim Stornieren (cancelreasons.ts): wer hat warum storniert, keine Zeile = keine Angabe. Nur neue Tabelle.
    id: '2026-12-23-02-order-cancellations',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS order_cancellations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL,
        by_role TEXT NOT NULL CHECK (by_role IN ('customer','driver')),
        reason TEXT NOT NULL,
        booked INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS idx_order_cancellations_order ON order_cancellations(order_id);
        CREATE INDEX IF NOT EXISTS idx_order_cancellations_user ON order_cancellations(user_id);`);
    },
  },
  {
    // Trage-Angabe im Angebot (carry.ts): trägt der Kurier, und wie weit? Keine Zeile = keine Angabe. Nur neue Tabelle.
    id: '2026-12-23-03-offer-carry',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS offer_carry (
        offer_id TEXT PRIMARY KEY REFERENCES offers(id) ON DELETE CASCADE,
        place TEXT NOT NULL CHECK (place IN ('flat','door','none')),
        created_at INTEGER NOT NULL);`);
    },
  },
  {
    // Womit wird ein Festpreis-Angebot geliefert (listings.ts), und warum ist es automatisch pausiert? Keine Zeile = Auto (alle bisherigen Angebote). Nur neue Tabelle.
    id: '2026-12-23-04-listing-mode',
    up: db => {
      db.exec(`CREATE TABLE IF NOT EXISTS listing_mode (
        listing_id TEXT PRIMARY KEY REFERENCES listings(id) ON DELETE CASCADE,
        mode TEXT NOT NULL CHECK (mode IN ('car','cargobike','bike','foot')),
        paused TEXT CHECK (paused IN ('vehicle','mode')),
        updated_at INTEGER NOT NULL);`);
    },
  },
  {
    // Support-Assistent ohne KI (supportbot.ts): Übergaben an einen Mitarbeiter mit Thema und Dringlichkeit
    id: '2026-12-23-05-support-handovers',
    up: db => {
      db.exec(`CREATE TABLE support_handovers (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), topic TEXT NOT NULL, order_id TEXT,
        priority TEXT NOT NULL DEFAULT 'normal', created_at INTEGER NOT NULL, answered_at INTEGER)`);
      db.exec('CREATE INDEX support_handovers_user ON support_handovers(user_id, answered_at)');
    },
  },
  {
    // Läden und Firmen (shops.ts): Ladenprofil, Katalog, Folgen, Bewertungen (Tarife/Abos baut eine andere Sitzung)
    id: '2026-12-23-06-shops',
    up: db => {
      db.exec(`CREATE TABLE shops (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL UNIQUE REFERENCES users(id), name TEXT NOT NULL, category TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '', street TEXT NOT NULL DEFAULT '', zip TEXT NOT NULL, city TEXT NOT NULL DEFAULT '', website TEXT NOT NULL DEFAULT '',
        hours TEXT NOT NULL DEFAULT '{}', logo_id TEXT, cover_id TEXT,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','hidden')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX shops_zip ON shops(zip)');
      db.exec(`CREATE TABLE shop_products (id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE, title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '', price_cents INTEGER, image_id TEXT, available INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX shop_products_shop ON shop_products(shop_id)');
      db.exec(`CREATE TABLE shop_follows (shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id),
        created_at INTEGER NOT NULL, PRIMARY KEY (shop_id, user_id))`);
      db.exec(`CREATE TABLE shop_reviews (id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id),
        stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5), comment TEXT NOT NULL DEFAULT '', reply TEXT, reply_at INTEGER, created_at INTEGER NOT NULL, UNIQUE (shop_id, user_id))`);
    },
  },
  {
    // Grenze für private Kuriere (privatelimit.ts): Hinweise je Jahr, gemerkter Stand nach Kontolöschung, Gewerbe hinzufügen. Nur neue Tabellen.
    id: '2026-12-23-06-private-limit',
    up: db => {
      db.exec(`CREATE TABLE private_limit_notices (user_id TEXT NOT NULL REFERENCES users(id), year INTEGER NOT NULL,
        stage TEXT NOT NULL CHECK (stage IN ('near','reached')), created_at INTEGER NOT NULL, PRIMARY KEY (user_id, year, stage))`);
      db.exec(`CREATE TABLE private_limit_carry (phone_key TEXT NOT NULL, year INTEGER NOT NULL, rides INTEGER NOT NULL, cents INTEGER NOT NULL,
        created_at INTEGER NOT NULL, PRIMARY KEY (phone_key, year))`);
      db.exec(`CREATE TABLE trade_requests (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
        status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected')), reason TEXT, created_at INTEGER NOT NULL, decided_at INTEGER)`);
      db.exec('CREATE INDEX trade_requests_user ON trade_requests(user_id, created_at)');
    },
  },
  {
    // Auffälligkeiten (watch.ts): Umgehungsversuche, gesperrte Chats, Stornos nach der Buchung, gesperrte Kuriere, angeforderter Ausweis. Nur neue Tabellen.
    id: '2026-12-23-07-watch',
    up: db => {
      db.exec(`CREATE TABLE contact_attempts (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), thread TEXT NOT NULL,
        found TEXT NOT NULL, excerpt TEXT NOT NULL, created_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX contact_attempts_user ON contact_attempts(user_id, thread, created_at)');
      db.exec('CREATE TABLE chat_locks (user_id TEXT NOT NULL REFERENCES users(id), thread TEXT NOT NULL, created_at INTEGER NOT NULL, lifted_at INTEGER, PRIMARY KEY (user_id, thread))');
      db.exec(`CREATE TABLE booking_cancellations (id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, user_id TEXT NOT NULL,
        by_role TEXT NOT NULL CHECK (by_role IN ('customer','driver')), other_id TEXT, created_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX booking_cancellations_user ON booking_cancellations(user_id, created_at)');
      db.exec('CREATE TABLE suspended_keys (key TEXT PRIMARY KEY, created_at INTEGER NOT NULL)');
      db.exec('CREATE TABLE identity_requests (user_id TEXT PRIMARY KEY REFERENCES users(id), reason TEXT NOT NULL, created_at INTEGER NOT NULL, done_at INTEGER)');
    },
  },
  {
    // Laden-Profile (shops.ts) ergänzen die Tabellen aus 2026-12-23-06-shops: Lieferung, Ausblenden durch das Team, Abteilungen, Neuigkeiten. Vorhandene Läden bleiben erhalten.
    id: '2026-12-23-08-shops',
    up: db => {
      db.exec('ALTER TABLE shops ADD COLUMN delivery INTEGER NOT NULL DEFAULT 1');
      db.exec('ALTER TABLE shops ADD COLUMN hidden_at INTEGER');
      db.exec('ALTER TABLE shops ADD COLUMN hidden_reason TEXT');
      db.exec('ALTER TABLE shop_products ADD COLUMN grp TEXT');
      db.exec('ALTER TABLE shop_products ADD COLUMN paused INTEGER NOT NULL DEFAULT 0');
      db.exec('ALTER TABLE shop_reviews ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0');
      // Bisher hieß „nicht verfügbar“ ausgeblendet, das ist jetzt „pausiert“
      db.exec('UPDATE shop_products SET paused = 1, available = 1 WHERE available = 0');
      // Öffnungszeiten: bis zu zwei Zeiten am Tag, { open, close } → [[von, bis]]
      for (const s of db.prepare('SELECT id, hours FROM shops').all() as { id: string; hours: string }[]) {
        const h = Object.entries(JSON.parse(s.hours || '{}') as Record<string, { open: string; close: string } | null>).filter(([, x]) => x).map(([d, x]) => [d, [[x!.open, x!.close]]]);
        db.prepare('UPDATE shops SET hours = ? WHERE id = ?').run(JSON.stringify(Object.fromEntries(h)), s.id);
      }
      db.exec('CREATE TABLE shop_posts (id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE, text TEXT NOT NULL, image_id TEXT, created_at INTEGER NOT NULL)');
      db.exec('CREATE INDEX shop_posts_shop ON shop_posts(shop_id, created_at)');
      db.exec('CREATE TABLE shop_post_log (shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE, created_at INTEGER NOT NULL)');
    },
  },
  {
    // Laden-Abos (shopplans.ts) und ihre Funktionen (shopextras.ts). Neue Tabellen; ergänzt werden nur die Laden-Tabellen.
    id: '2026-12-23-09-shop-plans',
    up: db => {
      db.exec(`ALTER TABLE shops ADD COLUMN rules TEXT NOT NULL DEFAULT '{}'`);
      db.exec(`CREATE TABLE shop_subscriptions (shop_id TEXT PRIMARY KEY REFERENCES shops(id) ON DELETE CASCADE, plan TEXT NOT NULL CHECK (plan IN ('plus','business')), interval TEXT NOT NULL CHECK (interval IN ('month','year','grant')),
        started_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, cancelled_at INTEGER, next_plan TEXT, next_interval TEXT, reminded_at INTEGER, updated_at INTEGER NOT NULL)`);
      // Zahlungen ohne Verweis auf den Laden: Belege überstehen das Löschen des Ladens
      db.exec(`CREATE TABLE shop_plan_payments (id TEXT PRIMARY KEY, shop_id TEXT NOT NULL, user_id TEXT NOT NULL, plan TEXT NOT NULL, interval TEXT NOT NULL, amount_cents INTEGER NOT NULL, credit_cents INTEGER NOT NULL DEFAULT 0,
        provider TEXT NOT NULL, provider_ref TEXT, test INTEGER NOT NULL, period_start INTEGER NOT NULL, period_end INTEGER NOT NULL, created_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX shop_plan_payments_shop ON shop_plan_payments(shop_id, created_at)');
      db.exec(`CREATE TABLE shop_branches (id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE, name TEXT NOT NULL, street TEXT NOT NULL, zip TEXT NOT NULL, city TEXT NOT NULL,
        hours TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX shop_branches_shop ON shop_branches(shop_id)');
      db.exec('CREATE TABLE shop_staff (user_id TEXT PRIMARY KEY REFERENCES users(id), shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE, created_at INTEGER NOT NULL)');
      db.exec('CREATE INDEX shop_staff_shop ON shop_staff(shop_id)');
      db.exec('CREATE TABLE shop_invites (code TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE, name TEXT NOT NULL, created_at INTEGER NOT NULL)');
      db.exec('CREATE TABLE shop_offers (id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE, title TEXT NOT NULL, text TEXT, last_day TEXT NOT NULL, created_at INTEGER NOT NULL)');
      db.exec('CREATE INDEX shop_offers_shop ON shop_offers(shop_id)');
      db.exec('CREATE TABLE shop_ads (id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE, article_id TEXT, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL)');
      db.exec('CREATE INDEX shop_ads_time ON shop_ads(ends_at)');
      db.exec(`CREATE TABLE shop_reservations (id TEXT PRIMARY KEY, code TEXT NOT NULL, shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE, branch_id TEXT, user_id TEXT NOT NULL REFERENCES users(id), article_id TEXT, article_name TEXT NOT NULL,
        price_cents INTEGER, qty INTEGER NOT NULL, note TEXT, status TEXT NOT NULL CHECK (status IN ('open','ready','declined','done','cancelled','expired')), answer TEXT, hold_until INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX shop_reservations_shop ON shop_reservations(shop_id, status, created_at)');
      db.exec('CREATE INDEX shop_reservations_user ON shop_reservations(user_id, created_at)');
      // Reine Zähler je Tag, ohne Bezug zu Personen
      db.exec(`CREATE TABLE shop_stats (shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE, day TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL, PRIMARY KEY (shop_id, day, kind, ref))`);
    },
  },
  {
    // Warteliste: Welche Einträge sind Geschäfte vor Ort? Eigene Tabelle, waitlist selbst bleibt unverändert (waitlist.ts)
    id: '2026-12-24-01-waitlist-shops',
    up: db => { db.exec('CREATE TABLE IF NOT EXISTS waitlist_shops (waitlist_id TEXT PRIMARY KEY REFERENCES waitlist(id) ON DELETE CASCADE)'); },
  },
  {
    // BringMove Local (local.ts): Webseiten von Geschäften. draft = Entwurf, review = wartet auf Prüfung, live = öffentliche Fassung; name/branch/city stehen für Übersichten doppelt
    id: '2026-12-24-02-local',
    up: db => {
      db.exec(`CREATE TABLE local_sites (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, slug TEXT UNIQUE, status TEXT NOT NULL CHECK (status IN ('draft','live','paused')),
        draft TEXT NOT NULL, review TEXT, review_at INTEGER, live TEXT, checked TEXT, reject_reason TEXT, hidden_at INTEGER, hidden_reason TEXT, test INTEGER NOT NULL DEFAULT 0, preview_key TEXT NOT NULL UNIQUE,
        name TEXT, branch TEXT, city TEXT, city_slug TEXT, confirmed_at INTEGER, published_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX local_sites_city ON local_sites(city_slug, branch)');
      // Reine Zähler je Tag, ohne Bezug zu Personen
      db.exec('CREATE TABLE local_stats (site_id TEXT NOT NULL REFERENCES local_sites(id) ON DELETE CASCADE, day TEXT NOT NULL, kind TEXT NOT NULL, source TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (site_id, day, kind, source))');
    },
  },
  {
    // Direkt bezahlen (directpay.ts) und Abo-Bestellungen der Läden per Überweisung (planorders.ts). Nur neue Tabellen.
    // shop_plan_orders bewusst ohne Verweis auf Laden und Konto: Rechnungen müssen auch nach einer Löschung aufbewahrt werden
    id: '2026-12-24-03-direct-pay',
    up: db => {
      db.exec(`CREATE TABLE direct_payments (order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE, amount_cents INTEGER NOT NULL, due TEXT NOT NULL CHECK (due IN ('pickup','delivery')), methods TEXT NOT NULL, paid_at INTEGER, created_at INTEGER NOT NULL)`);
      db.exec('CREATE TABLE courier_pay_methods (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, methods TEXT NOT NULL, updated_at INTEGER NOT NULL)');
      db.exec(`CREATE TABLE shop_plan_orders (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, shop_id TEXT NOT NULL, user_id TEXT NOT NULL, plan TEXT NOT NULL, interval TEXT NOT NULL, kind TEXT NOT NULL, amount_cents INTEGER NOT NULL, credit_cents INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK (status IN ('open','paid','cancelled')), created_at INTEGER NOT NULL, due_at INTEGER NOT NULL, closed_at INTEGER, closed_by TEXT, invoice_no TEXT UNIQUE, invoice TEXT)`);
      db.exec('CREATE INDEX shop_plan_orders_shop ON shop_plan_orders(shop_id, status)');
    },
  },
  {
    // Eigene Konten für Geschäfte (shopaccount.ts). Nur eine neue Tabelle, users bleibt wie es ist: Dort darf jede bestätigte Handynummer
    // nur einmal stehen (users_phone_verified), die bestätigte Nummer eines Geschäfts steht deshalb hier
    id: '2026-12-24-04-shop-accounts',
    up: db => db.exec('CREATE TABLE shop_accounts (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, phone TEXT UNIQUE, created_at INTEGER NOT NULL)'),
  },
  {
    // „Folgen“ bei den Webseiten der Geschäfte (local.ts), wie shop_follows bei den Läden
    id: '2026-12-24-05-local-follows',
    up: db => {
      db.exec('CREATE TABLE local_follows (site_id TEXT NOT NULL REFERENCES local_sites(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY (site_id, user_id))');
      db.exec('CREATE INDEX local_follows_user ON local_follows(user_id)');
    },
  },
  {
    // Gruppen für Orte und Hochschulen (groups.ts), dazu die ersten Gruppen in Darmstadt. Weitere legt das Team in der Konsole an
    id: '2026-12-25-01-groups',
    up: db => {
      db.exec(`CREATE TABLE communities (id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('place','campus')), name TEXT NOT NULL, about TEXT NOT NULL, join_mode TEXT NOT NULL DEFAULT 'open' CHECK (join_mode IN ('open','request')),
        sort INTEGER NOT NULL DEFAULT 100, hidden_at INTEGER, created_at INTEGER NOT NULL)`);
      db.exec(`CREATE TABLE community_members (group_id TEXT NOT NULL REFERENCES communities(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
        status TEXT NOT NULL CHECK (status IN ('active','pending','removed')), created_at INTEGER NOT NULL, decided_at INTEGER, PRIMARY KEY (group_id, user_id))`);
      db.exec('CREATE INDEX community_members_user ON community_members(user_id)');
      db.exec(`CREATE TABLE community_posts (id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES communities(id) ON DELETE CASCADE, author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        kind TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL, last_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX community_posts_group ON community_posts(group_id, last_at)');
      db.exec('CREATE INDEX community_posts_author ON community_posts(author_id)');
      db.exec(`CREATE TABLE community_replies (id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE, author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL, created_at INTEGER NOT NULL)`);
      db.exec('CREATE INDEX community_replies_post ON community_replies(post_id, created_at)');
      db.exec('CREATE INDEX community_replies_author ON community_replies(author_id)');
      db.exec('CREATE TABLE community_consents (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL)');
      const add = db.prepare('INSERT INTO communities (id, kind, name, about, join_mode, sort, created_at) VALUES (?,?,?,?,?,?,?)'), t = Date.now();
      const place = (id: string, name: string, sort: number) => add.run(id, 'place', name, `Für alle aus ${name}: zusammen transportieren, beim Umzug helfen, Fahrten teilen.`, 'open', sort, t);
      const campus = (id: string, name: string, sort: number) => add.run(id, 'campus', name, 'Für Studierende und Beschäftigte: Umzug ins Wohnheim, Möbel holen, Fahrten teilen. Keine offizielle Gruppe der Hochschule.', 'open', sort, t);
      place('darmstadt', 'Darmstadt', 1); place('bessungen', 'Bessungen', 2); place('eberstadt', 'Eberstadt', 3); place('arheilgen', 'Arheilgen', 4); place('kranichstein', 'Kranichstein', 5);
      campus('tu-darmstadt', 'TU Darmstadt', 10); campus('hochschule-darmstadt', 'Hochschule Darmstadt', 11); campus('evangelische-hochschule-darmstadt', 'Evangelische Hochschule Darmstadt', 12);
    },
  },
  { // Unterhaltung im Postfach löschen (Wunsch Eigentümer 25.12.2026): merkt nur, bis wann dieses Konto nichts mehr sieht
    id: '2026-12-25-02-thread-hides',
    up: db => { db.exec('CREATE TABLE thread_hides (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, thread TEXT NOT NULL, hidden_at INTEGER NOT NULL, PRIMARY KEY (user_id, thread))'); },
  },
  {
    // Gruppen, Schritt 1 nach der Vorlage: Titelbild, Titel und Thema, Fotos, „Gefällt mir“, dazu „Zu verschenken“. Nur neue Tabellen
    id: '2026-12-25-03-group-extras',
    up: db => {
      db.exec('CREATE TABLE community_covers (group_id TEXT PRIMARY KEY REFERENCES communities(id) ON DELETE CASCADE, preset TEXT, upload_id TEXT REFERENCES uploads(id) ON DELETE SET NULL)');
      db.exec(`CREATE TABLE community_post_info (post_id TEXT PRIMARY KEY REFERENCES community_posts(id) ON DELETE CASCADE, title TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL DEFAULT '')`);
      db.exec('CREATE TABLE community_images (post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE, upload_id TEXT NOT NULL REFERENCES uploads(id), position INTEGER NOT NULL, PRIMARY KEY (post_id, upload_id))');
      db.exec('CREATE INDEX community_images_upload ON community_images(upload_id)');
      db.exec('CREATE TABLE community_likes (post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY (post_id, user_id))');
      db.exec('CREATE INDEX community_likes_user ON community_likes(user_id)');
      db.prepare(`INSERT OR IGNORE INTO communities (id, kind, name, about, join_mode, sort, created_at) VALUES ('verschenken-darmstadt','place','Zu verschenken Darmstadt','Dinge kostenlos weitergeben statt wegwerfen. Abholen oder über BringMove bringen lassen.','open',1,?)`).run(Date.now());
      const cover = db.prepare('INSERT INTO community_covers (group_id, preset) SELECT id, ? FROM communities WHERE id = ?');
      for (const [g, p] of [['darmstadt', 'schloss'], ['verschenken-darmstadt', 'verschenken'], ['tu-darmstadt', 'buecher'], ['hochschule-darmstadt', 'schreibtisch'], ['evangelische-hochschule-darmstadt', 'cafe'], ['bessungen', 'strasse'], ['eberstadt', 'laeden'], ['arheilgen', 'fahrrad'], ['kranichstein', 'unterwegs']]) cover.run(p, g);
    },
  },
  {
    // Community nach der Vorlage: Ort und „In meiner Nähe anzeigen“ am Beitrag, private Nachrichten mit Foto, Blockieren. Nur neue Tabellen
    id: '2026-12-25-04-community-people',
    up: db => {
      db.exec(`CREATE TABLE community_post_place (post_id TEXT PRIMARY KEY REFERENCES community_posts(id) ON DELETE CASCADE, place TEXT NOT NULL DEFAULT '', near INTEGER NOT NULL DEFAULT 0)`);
      db.exec('CREATE TABLE person_threads (thread TEXT PRIMARY KEY, a_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, b_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, post_id TEXT, created_at INTEGER NOT NULL, last_at INTEGER NOT NULL)');
      db.exec('CREATE INDEX person_threads_a ON person_threads(a_id, last_at)');
      db.exec('CREATE INDEX person_threads_b ON person_threads(b_id, last_at)');
      db.exec('CREATE TABLE user_blocks (blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY (blocker_id, blocked_id))');
      db.exec('CREATE INDEX user_blocks_blocked ON user_blocks(blocked_id)');
      db.exec('CREATE TABLE message_images (message_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE, upload_id TEXT NOT NULL REFERENCES uploads(id))');
      db.exec('CREATE INDEX message_images_upload ON message_images(upload_id)');
    },
  },
  {
    // Ein-/Aus-Schalter der Konsole (switches.ts). Keine Zeile = Wert vom Server
    id: '2026-12-25-05-feature-switches',
    up(db) { db.exec('CREATE TABLE feature_switches (key TEXT PRIMARY KEY, enabled INTEGER NOT NULL, updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL)'); },
  },
  {
    // Anzeigen von Geschäften (bizads.ts). Bewusst ohne Verweis auf das Konto: Rechnungen müssen auch nach einer Löschung aufbewahrt werden
    id: '2026-12-25-06-business-ads',
    up(db) {
      db.exec(`CREATE TABLE business_ads (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, owner_id TEXT NOT NULL, place TEXT NOT NULL, size TEXT NOT NULL DEFAULT 'medium', title TEXT NOT NULL, text TEXT NOT NULL, image_id TEXT, amount_cents INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('review','accepted','running','ended','rejected','cancelled')), created_at INTEGER NOT NULL, due_at INTEGER, starts_at INTEGER, ends_at INTEGER, reason TEXT,
        seen INTEGER NOT NULL DEFAULT 0, taps INTEGER NOT NULL DEFAULT 0, invoice_no TEXT UNIQUE, invoice TEXT, hidden INTEGER NOT NULL DEFAULT 0)`);
      db.exec('CREATE INDEX business_ads_place ON business_ads(place, status)'); db.exec('CREATE INDEX business_ads_owner ON business_ads(owner_id)');
    },
  },
  {
    // „Weniger davon“ in der Liste „In deiner Nähe“ (nearby.ts)
    id: '2026-12-25-07-nearby',
    up(db) { db.exec('CREATE TABLE nearby_hidden (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, key))'); },
  },
  {
    // Was dem Team schon per E-Mail gemeldet wurde (teamnews.ts). Bestehende offene Fälle gelten als bekannt, damit es beim Update keine Sammel-Mail gibt
    id: '2026-12-25-08-team-news',
    up(db) {
      db.exec('CREATE TABLE team_news (ref TEXT PRIMARY KEY, created_at INTEGER NOT NULL)');
      db.exec(`INSERT INTO team_news (ref, created_at) SELECT 'r:' || id, 0 FROM reports WHERE status = 'open' UNION ALL SELECT 'i:' || id, 0 FROM items WHERE status = 'review'`);
    },
  },
  {
    // Marktplatz: Paket „Galerie“, große Bilder zum Wischen ganz oben (market.ts)
    id: '2026-12-25-09-market-gallery',
    up: db => { addCols(db, 'items', ['gallery_until INTEGER']); },
  },
  {
    // Helfer & Handwerker (services.ts)
    id: '2026-12-29-01-services',
    up(db) {
      db.exec('CREATE TABLE service_providers (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, skills TEXT NOT NULL, about TEXT NOT NULL DEFAULT \'\', active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)');
      db.exec(`CREATE TABLE service_jobs (id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL, title TEXT NOT NULL, details TEXT NOT NULL, people INTEGER NOT NULL DEFAULT 1, street TEXT NOT NULL, zip TEXT NOT NULL,
        day TEXT NOT NULL, slot TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('open','booked','done','cancelled','expired')), provider_id TEXT REFERENCES users(id), price_cents INTEGER, created_at INTEGER NOT NULL, booked_at INTEGER, consent_at INTEGER,
        finished_at INTEGER, done_at INTEGER, ended_at INTEGER, cancelled_by TEXT, cancel_reason TEXT, wiped INTEGER NOT NULL DEFAULT 0)`);
      db.exec('CREATE INDEX service_jobs_status ON service_jobs(status, created_at)'); db.exec('CREATE INDEX service_jobs_customer ON service_jobs(customer_id, created_at)'); db.exec('CREATE INDEX service_jobs_provider ON service_jobs(provider_id, status)');
      db.exec('CREATE TABLE service_photos (job_id TEXT NOT NULL REFERENCES service_jobs(id) ON DELETE CASCADE, upload_id TEXT NOT NULL REFERENCES uploads(id), position INTEGER NOT NULL, PRIMARY KEY (job_id, position))');
      db.exec('CREATE INDEX service_photos_upload ON service_photos(upload_id)');
      db.exec(`CREATE TABLE service_offers (id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES service_jobs(id) ON DELETE CASCADE, provider_id TEXT NOT NULL REFERENCES users(id), price_cents INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL CHECK (status IN ('pending','accepted','declined','withdrawn')), created_at INTEGER NOT NULL, UNIQUE (job_id, provider_id))`);
      db.exec('CREATE INDEX service_offers_provider ON service_offers(provider_id, status)');
      db.exec('CREATE TABLE service_ratings (job_id TEXT PRIMARY KEY REFERENCES service_jobs(id) ON DELETE CASCADE, provider_id TEXT NOT NULL REFERENCES users(id), stars INTEGER NOT NULL, comment TEXT NOT NULL DEFAULT \'\', created_at INTEGER NOT NULL)');
      db.exec('CREATE INDEX service_ratings_provider ON service_ratings(provider_id)');
    },
  },
  {
    // „Ich fahre los“: Der Kunde sieht, dass der Kurier auf dem Weg zur Abholung ist (nur ein Zeitpunkt, kein Standort)
    id: '2026-12-31-01-set-off',
    up: db => { db.exec('ALTER TABLE orders ADD COLUMN set_off_at INTEGER'); },
  },
  {
    // Testaufträge (testorders.ts): vom Team markiert, Kuriere ohne Testkonto sehen sie nicht
    id: '2026-12-31-02-order-flags',
    up: db => { db.exec(`CREATE TABLE order_flags (order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, flag TEXT NOT NULL CHECK (flag IN ('test')), set_by TEXT NOT NULL, set_at INTEGER NOT NULL, PRIMARY KEY (order_id, flag))`); },
  },
  {
    // KI-Hilfe (ai.ts): Zustimmungen und Protokoll ohne Text. Vom Eigentümer am 31.12.2026 freigegeben
    id: '2026-12-31-03-ai',
    up(db) {
      db.exec('CREATE TABLE ai_consents (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, version TEXT NOT NULL, granted_at INTEGER NOT NULL, revoked_at INTEGER)');
      db.exec('CREATE INDEX ai_consents_user ON ai_consents(user_id, granted_at)');
      db.exec(`CREATE TABLE ai_calls (id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE SET NULL, at INTEGER NOT NULL, purpose TEXT NOT NULL, model TEXT NOT NULL,
        input_tokens INTEGER NOT NULL, output_tokens INTEGER NOT NULL, cost_micros INTEGER NOT NULL, result TEXT NOT NULL)`);
      db.exec('CREATE INDEX ai_calls_at ON ai_calls(at)'); db.exec('CREATE INDEX ai_calls_user ON ai_calls(user_id, at)');
    },
  },
  {
    // Passt es ins Auto? (cargo.ts): freiwillige Maße je Anfrage und welche Kuriere schon eine Meldung bekamen. Nur neue Tabellen.
    id: '2026-12-31-04-dims-reach',
    up(db) {
      db.exec('CREATE TABLE order_dims (order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE, length INTEGER NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, created_at INTEGER NOT NULL)');
      db.exec('CREATE TABLE order_reach (order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, driver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY (order_id, driver_id))');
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

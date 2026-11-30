import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const { buildApp } = await import('../src/app.ts');
const { one, openDb } = await import('../src/db.ts');
const app = await buildApp();
const post = async (payload: any) => { const r = await app.inject({ method: 'POST', url: '/api/waitlist', payload }); return { status: r.statusCode, body: r.json() }; };

test('Unternehmen tragen sich mit Firmenname und Ansprechperson ein', async () => {
  const base = { role: 'company', email: 'info@umzug-beispiel.de', zip: '64293', consent: true };
  assert.equal((await post({ ...base, firstName: 'Ali' })).body.error, 'company_name');
  assert.equal((await post({ ...base, companyName: 'Umzüge Beispiel GmbH' })).body.error, 'first_name');
  const ok = await post({ ...base, companyName: 'Umzüge Beispiel GmbH', firstName: 'Ali' });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const row = one('SELECT * FROM waitlist WHERE email = ?', 'info@umzug-beispiel.de')!;
  assert.equal(row.role, 'company'); assert.equal(row.company_name, 'Umzüge Beispiel GmbH');
  const mail = one("SELECT * FROM email_outbox WHERE to_email = 'info@umzug-beispiel.de'")!;
  assert.match(mail.subject, /Unternehmen/);
  assert.equal((await post({ ...base, role: 'spedition' })).status, 400);
});

test('Bestehende Datenbank ohne Rolle „company“ wird verlustfrei migriert', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'bm-db-')), 'alt.db');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE waitlist (id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('driver','customer')), email TEXT NOT NULL COLLATE NOCASE,
    first_name TEXT, zip TEXT NOT NULL, in_area INTEGER NOT NULL, vehicle_type TEXT, consent_version TEXT NOT NULL, consent_at INTEGER NOT NULL,
    utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, utm_content TEXT, utm_term TEXT, landing_path TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE (role, email));
    INSERT INTO waitlist VALUES ('wl_alt','driver','alt@example.de','Lea','64283',1,'Kombi','v1',1,'instagram',NULL,NULL,NULL,NULL,'/fahrer',1,1);`);
  old.close();
  const db = openDb(file);
  const kept = db.prepare('SELECT * FROM waitlist WHERE id = ?').get('wl_alt') as any;
  assert.equal(kept.email, 'alt@example.de'); assert.equal(kept.utm_source, 'instagram'); assert.equal(kept.confirmed_at, null);
  db.prepare(`INSERT INTO waitlist (id, role, email, company_name, zip, in_area, consent_version, consent_at, created_at, updated_at) VALUES ('wl_neu','company','f@x.de','Firma','64283',1,'v1',1,1,1)`).run();
  assert.equal((db.prepare("SELECT COUNT(*) n FROM waitlist").get() as any).n, 2);
  db.close();
});

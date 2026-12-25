/* E-Mail an das Team bei Neuem (teamnews.ts): jeder Fall einmal, stündlich, dringend sofort, ohne Namen */
import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.DB_PATH = ':memory:';
const { all, run, now } = await import('../src/db.ts');
const { createStaff } = await import('../src/staff.ts');
const { teamNews } = await import('../src/teamnews.ts');
const { templates } = await import('../src/email.ts');
const HOUR = 3600_000, report = (id: string, reason: string) => run(`INSERT INTO reports (id, target_type, target_id, reason, details, status, created_at) VALUES (?,'user','u1',?,'geheim','open',?)`, id, reason, now());

test('jeder Fall nur einmal, höchstens stündlich, dringende sofort', () => {
  createStaff({ email: 'chef@test.de', password: 'Sicher!Passwort1', firstName: 'Ada', lastName: 'Test', role: 'owner' });
  const t = now(); assert.equal(teamNews(t), 0);
  report('r1', 'other'); assert.equal(teamNews(t), 1); assert.equal(teamNews(t), 0);
  report('r2', 'other'); assert.equal(teamNews(t + HOUR / 2), 0); assert.equal(teamNews(t + HOUR), 1); // gesammelt, nicht verloren
  report('r3', 'fraud'); assert.equal(teamNews(t + HOUR + 60_000), 1); assert.equal(all('SELECT * FROM team_news').length, 3);
});
test('Text: Anzahl und Art, dringend erkennbar', () => {
  const m = templates.teamNews('Ada', ['2 neue Meldungen', '1 Inserat in Prüfung'], false); assert.equal(m.subject, 'Zu prüfen: 2 neue Meldungen, 1 Inserat in Prüfung'); assert.match(templates.teamNews('Ada', ['1 neue Meldung'], true).subject, /^Dringend/);
});

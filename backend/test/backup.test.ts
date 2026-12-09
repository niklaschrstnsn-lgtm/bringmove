/* Tägliche Datensicherung: konsistente Kopie per VACUUM INTO, nur die letzten Tage bleiben */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

process.env.DB_PATH = ':memory:';
const { backupDatabase, listBackups, backupEnabled } = await import('../src/backup.ts');
const { run, one } = await import('../src/db.ts');

test('Sicherung enthält die Daten, alte Sicherungen werden gelöscht, in Tests ist der Job aus', () => {
  assert.equal(backupEnabled(), false);
  const dir = mkdtempSync(join(tmpdir(), 'bm-backup-'));
  for (const d of ['2026-11-01', '2026-11-02', '2026-11-03']) writeFileSync(join(dir, `bringmove-${d}.db`), 'alt');
  writeFileSync(join(dir, 'notiz.txt'), 'bleibt');
  run(`CREATE TABLE IF NOT EXISTS backup_probe (v TEXT)`); run(`INSERT INTO backup_probe (v) VALUES ('ja')`);
  const name = backupDatabase(dir, 2, new Date('2026-12-10T03:00:00Z'));
  assert.equal(name, 'bringmove-2026-12-10.db');
  assert.deepEqual(listBackups(dir), ['bringmove-2026-12-10.db', 'bringmove-2026-11-03.db']);
  assert.ok(readdirSync(dir).includes('notiz.txt'), 'fremde Dateien bleiben');
  const copy = new DatabaseSync(join(dir, name), { readOnly: true });
  assert.equal((copy.prepare(`SELECT v AS value FROM backup_probe`).get() as any).value, 'ja');
  copy.close();
  // zweiter Lauf am selben Tag überschreibt nicht
  assert.equal(backupDatabase(dir, 2, new Date('2026-12-10T09:00:00Z')), name);
  assert.ok(one('SELECT 1 x'));
});

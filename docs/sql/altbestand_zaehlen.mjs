// BringMove: Altbestand an Prüfunterlagen ZÄHLEN – nur lesen (Stand 17.12.2026)
// Gehört zu docs/LOESCHREGELN_UEBERSICHT.md. NICHT ohne gesonderte Zustimmung des Eigentümers auf Render ausführen.
//
// Aufruf:  node docs/sql/altbestand_zaehlen.mjs <pfad-zur-datenbank> [upload-ordner]
//
// Was das Skript tut:
//   Teil A: öffnet die Datenbank SCHREIBGESCHÜTZT (readOnly: true – SQLite verweigert dann jede Änderung)
//           und führt altbestand_zaehlen.sql aus. Ausgabe: nur Zahlen.
//   Teil B (nur wenn ein Upload-Ordner angegeben ist): liest nur die DATEINAMEN des Ordners (readdir),
//           öffnet, kopiert oder verändert keine Datei und gibt nur Mengen aus.
// Es schreibt nichts: keine Datei, kein Protokoll, keine Datenbank-Änderung.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [dbPath, uploadDir] = process.argv.slice(2);
if (!dbPath || !existsSync(dbPath)) {
  console.error('Aufruf: node docs/sql/altbestand_zaehlen.mjs <datenbank> [upload-ordner]');
  process.exit(1);
}

const sql = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'altbestand_zaehlen.sql'), 'utf8');
// Schutz: die Abfrage darf nur lesen.
const code = sql.replace(/--.*$/gm, '');
if (/\b(insert|update|delete|replace|create|drop|alter|attach|vacuum|reindex|pragma)\b/i.test(code.replace(/'[^']*'/g, "''"))) {
  console.error('Abbruch: die Abfrage enthält ein schreibendes Schlüsselwort.');
  process.exit(1);
}

const db = new DatabaseSync(dbPath, { readOnly: true });
let rows;
try {
  rows = db.prepare(code).all();
} finally {
  db.close();
}

console.log('Teil A – Datenbank (nur Zahlen)\n');
let last = '';
for (const r of rows) {
  if (r.bereich !== last) { console.log(`\n${r.bereich}`); last = r.bereich; }
  console.log(`  ${String(r.anzahl ?? '–').padStart(6)}  [${r.sicherheit}]  ${r.merkmal}`);
}

if (uploadDir) {
  console.log('\nTeil B – Upload-Ordner (nur Dateinamen gezählt, keine Datei geöffnet)\n');
  const ro = new DatabaseSync(dbPath, { readOnly: true });
  const known = new Set(ro.prepare('SELECT file FROM uploads').all().map((r) => r.file));
  ro.close();
  const onDisk = existsSync(uploadDir) ? readdirSync(uploadDir).filter((n) => /^[0-9a-f]{32}\.[a-z0-9]+$/i.test(n)) : [];
  const disk = new Set(onDisk);
  const pub = [...known].filter((f) => !f.startsWith('private/'));
  console.log(`  ${String(onDisk.length).padStart(6)}  [SICHER]  Fotodateien im Ordner`);
  console.log(`  ${String(onDisk.filter((n) => !known.has(n)).length).padStart(6)}  [SICHER]  Dateien ohne Eintrag in der Datenbank (niemandem zugeordnet)`);
  console.log(`  ${String(pub.filter((f) => !disk.has(f)).length).padStart(6)}  [SICHER]  Einträge (Altbestand), deren Datei im Ordner fehlt`);
}

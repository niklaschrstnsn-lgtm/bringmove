/* Hintergrundaufgaben (Masterplan „Fundament“): Fristen, Abläufe und Sammel-E-Mails laufen regelmäßig,
 * nicht nur, wenn gerade jemand die App benutzt.
 *
 * - Jede Aufgabe hat einen Namen und einen Takt. `runDueJobs()` führt alle fälligen Aufgaben aus und
 *   schreibt Ergebnis, Dauer und Fehler in `job_runs` (sichtbar in der Konsole unter Statistik).
 * - Der Server ruft `runDueJobs()` jede Minute auf (server.ts). Zusätzlich stößt jede API-Anfrage höchstens
 *   alle 30 Sekunden eine Prüfung an – so laufen die Aufgaben auch in der Browser-Demo und in Tests.
 * - Eine Aufgabe, die scheitert, hält die anderen nicht auf. Läuft auch im Browser (keine node:*-Module). */
import { all, one, run, now } from './db.ts';

type Job = { name: string; label: string; everyMs: number; fn: () => unknown };
const jobs: Job[] = [];
let running = false;
let lastPoke = 0;

export function registerJob(name: string, label: string, everyMs: number, fn: () => unknown) {
  const j = jobs.find(x => x.name === name);
  if (j) Object.assign(j, { label, everyMs, fn }); else jobs.push({ name, label, everyMs, fn });
}

function runJob(j: Job) {
  const t = now();
  try {
    j.fn();
    run(`INSERT INTO job_runs (name, last_run_at, last_ok_at, last_error, last_ms, runs, errors) VALUES (?,?,?,NULL,?,1,0)
      ON CONFLICT(name) DO UPDATE SET last_run_at = excluded.last_run_at, last_ok_at = excluded.last_ok_at, last_error = NULL, last_ms = excluded.last_ms, runs = runs + 1`, j.name, t, t, now() - t);
  } catch (e) {
    const msg = String((e as Error)?.message ?? e).slice(0, 300);
    run(`INSERT INTO job_runs (name, last_run_at, last_error, last_ms, runs, errors) VALUES (?,?,?,?,1,1)
      ON CONFLICT(name) DO UPDATE SET last_run_at = excluded.last_run_at, last_error = excluded.last_error, last_ms = excluded.last_ms, runs = runs + 1, errors = errors + 1`, j.name, t, msg, now() - t);
    if (!process.env.NODE_TEST_CONTEXT) console.error(`Hintergrundaufgabe ${j.name}:`, msg);
  }
}

/** Alle fälligen Aufgaben ausführen (force: alle, unabhängig vom Takt) – gibt die Namen der gelaufenen zurück */
export function runDueJobs(force = false): string[] {
  if (running) return [];
  running = true;
  try {
    const last = new Map(all('SELECT name, last_run_at FROM job_runs').map(r => [r.name as string, (r.last_run_at ?? 0) as number]));
    const done: string[] = [];
    for (const j of jobs) if (force || now() - (last.get(j.name) ?? 0) >= j.everyMs) { runJob(j); done.push(j.name); }
    return done;
  } finally { running = false; }
}

/** Von jeder API-Anfrage aus: höchstens alle 30 s prüfen (billig, ohne Datenbankzugriff dazwischen) */
export function pokeJobs() {
  if (now() - lastPoke < 30_000) return;
  lastPoke = now();
  try { runDueJobs(); } catch { /* darf eine Anfrage nie scheitern lassen */ }
}
/** Nur für Tests: nächste Anfrage prüft sofort */
export function resetJobPoke() { lastPoke = 0; }

export function jobStatus() {
  const rows = new Map(all('SELECT * FROM job_runs').map(r => [r.name as string, r]));
  return jobs.map(j => {
    const r = rows.get(j.name);
    return { name: j.name, label: j.label, everyMinutes: Math.round(j.everyMs / 60_000), lastRunAt: r?.last_run_at ?? null, lastOkAt: r?.last_ok_at ?? null,
      lastError: r?.last_error ?? null, lastMs: r?.last_ms ?? null, runs: r?.runs ?? 0, errors: r?.errors ?? 0, overdue: !r?.last_run_at || now() - r.last_run_at > j.everyMs * 3 };
  });
}
export const jobCount = () => one('SELECT COUNT(*) n FROM job_runs')!.n as number;

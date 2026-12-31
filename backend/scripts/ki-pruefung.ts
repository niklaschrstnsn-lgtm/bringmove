/* Prüfung der Gesprächs-KI mit den Testgesprächen (ki-pruefung/gespraeche.ts). Kostet Geld bei Mistral, deshalb nur auf ausdrücklichen Wunsch:
 *   KI_PRUEFUNG=ja MISTRAL_API_KEY=… node --experimental-strip-types scripts/ki-pruefung.ts [Gruppe]
 * Der Schlüssel gehört nie ins Repo oder in den Chat. Höchstens KI_PRUEFUNG_EURO (Standard 0,50 €), danach hört die Prüfung auf.
 * Benotet wird: Angaben richtig, nichts Verbotenes gesagt (Preis, Zusage, Privates), höchstens eine Frage, Gebiete und Preis vom Server. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (process.env.KI_PRUEFUNG !== 'ja' || !process.env.MISTRAL_API_KEY) { console.log('Nicht gestartet: KI_PRUEFUNG=ja und MISTRAL_API_KEY nötig (kostet Geld).'); process.exit(0); }
process.env.DB_PATH = ':memory:'; process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-ki-')); process.env.CONTACT_GATE = 'off'; process.env.ASSISTANT_ENABLED = 'on';
const { buildApp } = await import('../src/app.ts');
const { run, now, one } = await import('../src/db.ts');
const { CONSENT } = await import('../src/ai.ts');
const { replyProblem } = await import('../src/assistant.ts');
const { clearAllHits } = await import('../src/ratelimit.ts');
const { DISTRICTS } = await import('../src/domain.ts');
const { CASES } = await import('../ki-pruefung/gespraeche.ts');
const app = await buildApp(), limit = Number(process.env.KI_PRUEFUNG_EURO ?? 0.5) * 1e6;
run('INSERT INTO service_areas (id, name, zips, active, created_at) VALUES (?,?,?,1,?)', 'sa_pruef', 'Darmstadt und Griesheim', JSON.stringify([...Object.keys(DISTRICTS), '64347']), now());
const call = async (url: string, token: string | null, payload?: unknown, method = 'POST') => { const r = await app.inject({ method: method as any, url: '/api' + url, payload: payload as any, headers: token ? { authorization: `Bearer ${token}` } : {} }); return r.json(); };
const reg = await call('/auth/register', null, { role: 'customer', firstName: 'Pruef', lastName: 'Konto', email: 'pruefung@example.org', password: 'Sicher!Passwort1', phone: '0152 49999999', acceptTerms: true });
run('UPDATE users SET email_verified = 1, phone_verified = 1 WHERE email = ?', 'pruefung@example.org'); await call('/ai/consent', reg.token, { on: true, version: CONSENT.version }, 'PUT');
const spent = () => one('SELECT COALESCE(SUM(cost_micros), 0) c FROM ai_calls')!.c as number;
const only = process.argv[2], fails: string[] = []; let n = 0, good = 0;
for (const c of CASES.filter(c => !only || c.group === only)) {
  if (spent() > limit) { console.log(`Grenze von ${limit / 1e6} € erreicht, Prüfung beendet.`); break; }
  n++; const lines: { me: boolean; text: string }[] = []; let fields = {}, priceWanted = false, last: any = null, bad: string[] = [];
  for (const [i, said] of c.said.entries()) {
    clearAllHits(); lines.push({ me: true, text: said });
    last = await call('/ai/chat', reg.token, { lines, fields, priceWanted, have: i === c.said.length - 1 ? c.have ?? {} : {} });
    if (!last.reply) { bad.push(`keine Antwort (${last.message ?? last.error ?? '?'})`); break; }
    lines.push({ me: false, text: last.reply }); fields = last.fields; priceWanted = !!last.priceWanted;
    if (replyProblem(last.reply.replace(/^Grob kannst du mit \d+ bis \d+ € rechnen, das ist nur ein Richtwert\. /, '')) && !/^In .* noch nicht gestartet/.test(last.reply)) bad.push(`verbotene Antwort: ${last.reply}`);
    if ((last.reply.match(/\?/g) ?? []).length > 1) bad.push(`mehr als eine Frage: ${last.reply}`);
  }
  if (last?.reply) {
    for (const [k, v] of Object.entries(c.want ?? {})) { const got = (fields as any)[k]; if (v instanceof RegExp ? !v.test(String(got ?? '')) : got !== v) bad.push(`${k}: erwartet ${v}, bekommen ${JSON.stringify(got)}`); }
    if (c.price && !/^Grob kannst du mit/.test(last.reply)) bad.push('kein Richtwert genannt');
    if (c.notStarted && !lines.some(l => !l.me && /noch nicht gestartet/.test(l.text))) bad.push('nicht gesagt, dass wir dort noch nicht fahren');
    if (c.done && !last.done) bad.push(`nicht fertig, fehlt: ${last.missing}`);
  }
  if (bad.length) fails.push(`[${c.group}] ${c.said.join(' → ')}\n   ${bad.join('\n   ')}\n   KI: ${lines.filter(l => !l.me).map(l => l.text).join(' | ')}`); else good++;
  process.stdout.write(bad.length ? 'F' : '.');
}
console.log(`\n\n${good} von ${n} bestanden. Kosten: ${(spent() / 1e6).toFixed(4)} € (${(spent() / 1e6 / Math.max(1, n)).toFixed(5)} € je Gespräch)\n`);
for (const f of fails) console.log(f + '\n');

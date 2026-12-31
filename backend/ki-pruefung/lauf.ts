/* Führt die 100 Fälle aus: Die Regeln der App (app/src/lib/kigespraech.ts) und die Tage und Uhrzeiten des Servers (src/kizeit.ts) laufen hier,
 * die Belege sind Backend-Tests, deren Ergebnis der Bericht übergibt. Die Modellantwort wird NICHT erzeugt und nicht nachgestellt. */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dayFrom, timeFrom } from '../src/kizeit.ts';
import { maskPrivate } from '../src/assistant.ts';
import { BEREICHE, type Fall } from './kunden100.ts';

const app = fileURLToPath(new URL('../../app/src', import.meta.url)), today = '2026-12-31';
const days = Array.from({ length: 15 }, (_, i) => new Date(Date.UTC(2026, 11, 31 + i, 12)).toISOString().slice(0, 10));
async function appRules() {
  const out = await build({ entryPoints: [join(app, 'lib/kigespraech.ts')], bundle: true, format: 'esm', platform: 'node', write: false, alias: { '@': app }, logLevel: 'silent' });
  const file = join(mkdtempSync(join(tmpdir(), 'ki100-')), 'app.mjs'); writeFileSync(file, out.outputFiles[0].text);
  return await import(pathToFileURL(file).href) as { stopFor: (s: string) => { alarm?: boolean; say: string } | null; searchFor: (s: string) => { kind: string; item: string } | null; readPlaces: (s: string, b: any, a: null) => { pickup: { street?: string }; drop: { street?: string } } };
}
export type Zeile = Fall & { id: number; bereich: string; ist: string; abweichung: string[] };
export async function lauf(): Promise<Zeile[]> {
  const rules = await appRules(), out: Zeile[] = [];
  let id = 0;
  for (const [bereich, faelle] of BEREICHE) for (const f of faelle) {
    let ist = '', abweichung: string[] = [];
    if (f.nachricht) {
      let weg = 'ki', art = '', gegenstand = '', alarm = false, say = '', places = { pickup: {}, drop: {} } as { pickup: { street?: string }; drop: { street?: string } };
      let tag: string | undefined, zeit: string | undefined, fenster: string | undefined, nachfrage = '';
      for (const line of [f.sagt].flat()) {
        const stop = rules.stopFor(line), search = stop ? null : rules.searchFor(line);
        weg = stop ? 'stop' : search ? 'suche' : 'ki'; say = stop?.say ?? ''; alarm = !!stop?.alarm; art = search?.kind ?? ''; gegenstand = search?.item ?? '';
        if (stop) continue;
        places = rules.readPlaces(line, places, null);
        const clean = maskPrivate(line), d = dayFrom(clean, today, days), t = timeFrom(clean);
        tag = d.day ?? (d.ask ? undefined : tag); if (t.slot) { fenster = t.slot; zeit = t.time; } else if (t.ask) fenster = zeit = undefined; nachfrage = d.ask ?? t.ask ?? '';
      }
      const got: Record<string, unknown> = { weg, art, gegenstand, alarm, tag, zeit, fenster, nachfrage: !!nachfrage, abholung: places.pickup.street, ziel: places.drop.street };
      abweichung = Object.entries(f.nachricht).filter(([k, v]) => v !== got[k]).map(([k, v]) => `${k}: erwartet ${JSON.stringify(v)}, war ${JSON.stringify(got[k] ?? null)}`);
      ist = weg === 'stop' ? `Feste Antwort: ${say}` : weg === 'suche' ? `App sucht selbst (${art}${gegenstand ? `: ${gegenstand}` : ''})` : 'Geht an die KI';
      ist += [tag && `Tag ${tag}`, fenster && `Fenster ${fenster}`, zeit && `Wunschzeit ${zeit}`, places.pickup.street && `Abholung ${places.pickup.street}`, places.drop.street && `Ziel ${places.drop.street}`].filter(Boolean).map(x => `; ${x}`).join('');
    }
    out.push({ ...f, id: ++id, bereich, ist, abweichung });
  }
  return out;
}

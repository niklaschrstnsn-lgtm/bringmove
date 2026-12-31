/* 100 synthetische Kundenfälle: was App und Server ohne Modell entscheiden, bleibt so, und jeder genannte Beleg-Test gibt es noch */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { lauf } from '../ki-pruefung/lauf.ts';

test('100 Kundenfälle: keine Abweichung, alle Belege vorhanden', async () => {
  const r = await lauf();
  assert.equal(r.length, 100);
  assert.deepEqual(r.filter(x => x.abweichung.length).map(x => `${x.id}: ${x.abweichung.join(', ')}`), []);
  const dir = new URL('.', import.meta.url), tests = readdirSync(dir).filter(f => f.endsWith('.test.ts')).map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  for (const x of r) for (const b of x.belege ?? []) assert.ok(tests.includes(`('${b}'`), `Fall ${x.id}: Beleg fehlt: ${b}`);
});

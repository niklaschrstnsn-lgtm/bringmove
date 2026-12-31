import test from 'node:test';
import assert from 'node:assert/strict';
import { dayFrom, timeFrom } from '../src/kizeit.ts';

// Donnerstag, 31.12.2026
const today = '2026-12-31', days = Array.from({ length: 15 }, (_, i) => new Date(Date.UTC(2026, 11, 31 + i, 12)).toISOString().slice(0, 10));
const day = (s: string) => dayFrom(s, today, days), time = (s: string) => timeFrom(s);

test('Uhrzeiten landen nie in einem anderen Zeitfenster', () => {
  for (const [said, t, slot] of [['Mittwoch um 15 Uhr', '15:00', '14:00–16:00'], ['Am Mittwoch gegen 15 Uhr', '15:00', '14:00–16:00'], ['ich muss um 15 Uhr am Abholort sein', '15:00', '14:00–16:00'],
    ['15:30 Uhr', '15:30', '14:00–16:00'], ['um halb 4', '15:30', '14:00–16:00'], ['gegen 3', '15:00', '14:00–16:00'], ['um 16 Uhr', '16:00', '16:00–18:00'], ['um 9 uhr', '09:00', '08:00–10:00']]) assert.deepEqual(time(said), { time: t, slot, named: true }, said);
  assert.equal(time('zwischen 16 und 18 Uhr').slot, '16:00–18:00');
  assert.equal(time('von 16 bis 17 Uhr').slot, '16:00–18:00');
  assert.equal(timeFrom('15', true).slot, '14:00–16:00');
});
test('Unklares oder Unmögliches wird nachgefragt, nie geraten', () => {
  for (const said of ['zwischen 14 und 18 Uhr', 'bis 16 Uhr', 'um 22 Uhr']) { const r = time(said); assert.ok(r.ask && !r.slot, said); }
  for (const said of ['um 3 Kartons geht es', 'Ein Sofa, 2 Meter', '15']) assert.equal(time(said).slot, undefined, said);
});
test('Tage werden ab heute gerechnet', () => {
  assert.equal(day('Nächsten Samstag').day, '2027-01-02');
  assert.equal(day('Am Mittwoch gegen 15 Uhr').day, '2027-01-06');
  assert.equal(day('morgen früh').day, '2027-01-01');
  assert.equal(day('übermorgen').day, '2027-01-02');
  assert.equal(day('heute').day, today);
  assert.ok(day('Donnerstag').ask); assert.ok(day('Mittwoch oder Freitag').ask);
  assert.equal(day('Guten Morgen, ein Sofa').day, undefined);
  assert.equal(day('Ein Sofa').named, false);
});

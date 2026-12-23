/* Berliner Stunde und heutige Zeitfenster – unabhängig davon, ob ICU „10“ oder „10 Uhr“ formatiert */
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { berlinHour, berlinDate, slotAvailable, slotEnd } = await import('../src/domain.ts');

test('berlinHour liefert eine Zahl von 0 bis 23', () => {
  const today = berlinDate();
  for (const h of ['08', '10', '13', '19', '23']) {
    const ts = slotEnd(today, `00:00–${h}:00`) + 5 * 60_000; // hh:05 Berliner Zeit
    assert.equal(berlinHour(ts), Number(h));
  }
});

test('Heutige Zeitfenster sind buchbar, wenn sie frühestens in einer Stunde enden', () => {
  const real = Date.now;
  try {
    const today = berlinDate();
    Date.now = () => slotEnd(today, '00:00–10:00'); // 10:00 Uhr
    assert.equal(slotAvailable(today, '08:00–10:00'), false);
    assert.equal(slotAvailable(today, '10:00–12:00'), true);
    assert.equal(slotAvailable(today, '18:00–20:00'), true);
    Date.now = () => slotEnd(today, '00:00–11:00') + 10 * 60_000; // 11:10 Uhr
    assert.equal(slotAvailable(today, '10:00–12:00'), false);
    assert.equal(slotAvailable(today, '12:00–14:00'), true);
  } finally { Date.now = real; }
});

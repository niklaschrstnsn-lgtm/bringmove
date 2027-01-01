/* Fehler aus dem KI-Gespräch im Livebetrieb (01.01.2027, Bildschirmfotos des Eigentümers) */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readable } from '../src/assistant.ts';
import { timeFrom, dayFrom } from '../src/kizeit.ts';

test('Antwort lesbar: keine „die Adresse“-Sätze, keine Datumszahlen', () => {
  assert.equal(readable('Alles klar, Karton von [Adresse] nach [Adresse]. An welchem Tag soll er los?'), 'An welchem Tag soll er los?');
  assert.equal(readable('Verstanden, Abholung in [Adresse]. Und wohin soll der Karton?'), 'Und wohin soll der Karton?');
  assert.equal(readable('Wo genau in [Ort] soll der Karton hin?'), 'Wo genau soll der Karton hin?');
  assert.equal(readable('Ich habe den 2027-01-02 zwischen 08:00 und 10:00 notiert.'), 'Ich habe den Samstag, 2. Januar zwischen 08:00 und 10:00 notiert.');
});
test('Uhrzeit und Tag nur aus den Worten des Kunden', () => {
  assert.equal(timeFrom('Um 10 Uhr morgens').slot, '10:00–12:00');
  assert.equal(dayFrom('Um 10 Uhr morgens', '2027-01-01', ['2027-01-01', '2027-01-02']).named, false);
});

test('Filter: keine falschen Treffer, Reisepass wird nicht verkauft', async () => {
  const { contactFindings } = await import('../src/contact.ts'), { riskCheck } = await import('../src/market.ts');
  for (const ok of ['Das Signal im Keller ist schlecht', 'Der Messenger Bag ist dabei', 'Lampe in Signalrot']) assert.deepEqual(contactFindings(ok), [], ok);
  for (const bad of ['Schreib mir über Signal', 'meine Signal Nummer', 'per Messenger']) assert.equal(contactFindings(bad).length, 1, bad);
  assert.ok(riskCheck('PS5 Spiel', 'Ab 18, viele Waffen im Spiel'), 'geht in die Prüfung, wird nicht abgelehnt');
  assert.throws(() => riskCheck('Karton', 'Pistole mit Munition'));
  assert.throws(() => riskCheck('Reisepass', ''));
});

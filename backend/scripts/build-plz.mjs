/* Erzeugt backend/src/plzdata.ts (alle deutschen Zustell-PLZ mit Ort und Mittelpunkt).
 *
 * Quellen (beide frei nutzbar, Namensnennung in docs/DATENQUELLEN.md und in der App):
 *  - Orte + Koordinaten: GeoNames Postal Codes DE (CC BY 4.0), als CSV z. B. aus
 *    https://raw.githubusercontent.com/zauberware/postal-codes-json-xml-csv/master/data/DE.zip (zipcodes.de.csv)
 *  - Liste der Zustell-PLZ (ohne Großkunden-/Postfach-PLZ): npm-Paket „postleitzahlen“ (data/plz.json),
 *    © OpenStreetMap-Mitwirkende (ODbL)
 *
 * Aufruf: node scripts/build-plz.mjs <zipcodes.de.csv> <plz.json>
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [csvPath, listPath] = process.argv.slice(2);
if (!csvPath || !listPath) { console.error('Aufruf: node scripts/build-plz.mjs <zipcodes.de.csv> <plz.json>'); process.exit(1); }

function parseCsv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

const [head, ...rows] = parseCsv(readFileSync(csvPath, 'utf8'));
const col = name => head.indexOf(name);
const iZip = col('zipcode'), iPlace = col('place'), iLat = col('latitude'), iLng = col('longitude'), iState = col('state_code');
const delivery = new Set(JSON.parse(readFileSync(listPath, 'utf8')));

const by = new Map();
for (const r of rows) {
  if (!r[iZip] || !delivery.has(r[iZip])) continue;
  if (!by.has(r[iZip])) by.set(r[iZip], []);
  by.get(r[iZip]).push(r);
}
const lines = [];
for (const zip of [...by.keys()].sort()) {
  const rs = by.get(zip);
  const names = [...new Set(rs.map(r => r[iPlace].trim()).filter(Boolean))].slice(0, 4);
  if (names.some(n => /[|;]/.test(n))) throw new Error(`Trennzeichen im Ortsnamen: ${zip}`);
  const lat = rs.reduce((s, r) => s + Number(r[iLat]), 0) / rs.length;
  const lng = rs.reduce((s, r) => s + Number(r[iLng]), 0) / rs.length;
  lines.push(`${zip}|${names.join('/')}|${lat.toFixed(3)}|${lng.toFixed(3)}|${rs[0][iState]}`);
}
const out = `/* Automatisch erzeugt mit scripts/build-plz.mjs – nicht von Hand ändern.
 * ${lines.length} deutsche Zustell-PLZ: PLZ|Orte (mit / getrennt)|Breite|Länge|Bundesland.
 * Daten: GeoNames (CC BY 4.0, geonames.org); PLZ-Liste © OpenStreetMap-Mitwirkende (ODbL). */
export const PLZ_DATA = ${JSON.stringify(lines.join(';'))};
`;
writeFileSync(new URL('../src/plzdata.ts', import.meta.url), out);
console.log(`${lines.length} PLZ, ${Math.round(out.length / 1024)} KB`);

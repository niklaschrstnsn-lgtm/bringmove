/* Mitarbeiterkonto für die Support-Konsole anlegen (z. B. den ersten Inhaber auf dem Server).
 * Aufruf: npm run staff:create -- <E-Mail> <Vorname> <Nachname> [owner|admin|support|viewer]
 * Das Passwort wird abgefragt (STAFF_PASSWORD als Umgebungsvariable geht auch, z. B. in Skripten). */
import { createInterface } from 'node:readline/promises';
import { createStaff, STAFF_ROLES, type StaffRole } from './staff.ts';
import { HttpError } from './domain.ts';

const [email, firstName, lastName, role = 'owner'] = process.argv.slice(2);
if (!email || !firstName || !lastName || !STAFF_ROLES.includes(role as StaffRole)) {
  console.error('Aufruf: npm run staff:create -- <E-Mail> <Vorname> <Nachname> [owner|admin|support|viewer]');
  process.exit(1);
}
let password = process.env.STAFF_PASSWORD ?? '';
if (!password) { const rl = createInterface({ input: process.stdin, output: process.stdout }); password = await rl.question('Passwort (mind. 8 Zeichen, Groß-/Kleinbuchstaben, Zahl, Sonderzeichen): '); rl.close(); }
try {
  createStaff({ email, password, firstName, lastName, role: role as StaffRole });
  console.log(`Mitarbeiterkonto angelegt: ${email} (${role}). Anmeldung unter /console/`);
} catch (e) {
  console.error(e instanceof HttpError ? e.message : e); process.exit(1);
}

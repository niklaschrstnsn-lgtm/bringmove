/* Testkonten des Eigentümers (Niklas) für Demo und lokale Entwicklung: je ein Konto als Kunde, Fahrer und Firma,
 * bereits geprüft, damit sofort getestet werden kann. Nur Konten – keine Beispiel-Aufträge.
 * Wird NIE in Produktion angelegt (NODE_ENV=production bricht ab). Passwort für alle: OWNER_PASSWORD. */
import { one, run, tx, id, now } from './db.ts';
import { config } from './config.ts';
import { hashPassword } from './auth.ts';
import { postMessage } from './messaging.ts';

export const OWNER_PASSWORD = 'BringMove!2026';
export const OWNER_ACCOUNTS = [
  { kind: 'customer', email: 'niklas.kunde@bringmove.de', label: 'Kunde' },
  { kind: 'driver', email: 'niklas.fahrer@bringmove.de', label: 'Fahrer' },
  { kind: 'company', email: 'niklas.firma@bringmove.de', label: 'Firma' },
] as const;

export function ensureOwnerAccounts() {
  // config.dev statt process.env.NODE_ENV: der Demo-Build ersetzt process.env.NODE_ENV fest durch "production"
  if (!config.dev) return 0;
  let created = 0;
  const pw = hashPassword(OWNER_PASSWORD);
  OWNER_ACCOUNTS.forEach((a, i) => {
    if (one('SELECT 1 FROM users WHERE email = ?', a.email)) return;
    const uid = id('u'), t = now();
    tx(() => {
      run(`INSERT INTO users (id, role, email, password_hash, first_name, last_name, phone, phone_verified, identity_status, email_verified, birth_date, created_at)
           VALUES (?,?,?,?,?,?,?,1,'verified',1,?,?)`, uid, a.kind === 'customer' ? 'customer' : 'driver', a.email, pw, 'Niklas', 'Christensen', `+4915100000${i + 1}0`, '01.01.1995', t);
      if (a.kind !== 'customer') {
        run(`INSERT INTO drivers (user_id, verification, selfie_status, last_selfie_at, online, vehicle_type, vehicle_plate, vehicle_area, account_type)
             VALUES (?, 'verified', 'ok', ?, 0, ?, ?, ?, ?)`, uid, t, a.kind === 'company' ? 'Transporter' : 'Kombi', a.kind === 'company' ? 'DA-NC 2' : 'DA-NC 1',
          a.kind === 'company' ? 'ca. 3,2 m × 1,7 m' : 'ca. 1,7 m × 1,0 m', a.kind === 'company' ? 'company' : 'individual');
      }
      if (a.kind === 'company') {
        run(`INSERT INTO companies (user_id, name, legal_form, street, zip, city, tax_no, fleet_size, heavy_vehicles, insurance_confirmed, submitted_at, created_at)
             VALUES (?, 'Testfirma Niklas', 'Einzelunternehmen', 'Luisenplatz 1', '64283', 'Darmstadt', 'Testkonto', 1, 0, 1, ?, ?)`, uid, t, t);
      }
      postMessage(`support:${uid}`, null, 'Willkommen bei BringMove! Das ist dein Testkonto – bei Fragen sind wir hier für dich da.');
    });
    created++;
  });
  return created;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = ensureOwnerAccounts();
  console.log(n ? `${n} Testkonten angelegt.` : 'Testkonten sind schon vorhanden (oder NODE_ENV=production).');
  OWNER_ACCOUNTS.forEach(a => console.log(`${a.label}: ${a.email} · Passwort ${OWNER_PASSWORD}`));
}

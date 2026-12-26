/* Was in der Konsole unter „Prüfungen“ wirklich offen ist. Menüzahl, Cockpit und Liste zählen dasselbe:
 * Gelöschte Konten behalten ihre Zeile in drivers, dürfen aber keine Aufgabe mehr auslösen (Meldung des Eigentümers 26.12.2026). */
import { one } from './db.ts';

const n = (sql: string) => one(sql)!.n as number;
const drivers = (where: string) => n(`SELECT COUNT(*) n FROM drivers d JOIN users u ON u.id = d.user_id WHERE u.deleted_at IS NULL AND ${where}`);
export const openChecks = () => ({
  drivers: drivers(`d.verification = 'pending'`), selfies: drivers(`d.selfie_status = 'checking'`),
  identities: n(`SELECT COUNT(*) n FROM users WHERE identity_status = 'pending' AND deleted_at IS NULL`),
  trade: n(`SELECT COUNT(*) n FROM trade_requests t JOIN users u ON u.id = t.user_id WHERE t.status = 'pending' AND u.deleted_at IS NULL`),
});
export const suspendedDrivers = () => drivers(`d.verification = 'suspended'`);
export const driversOnline = () => drivers('d.online = 1');

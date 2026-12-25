// Startet das echte Backend mit leerer Datenbank für die Konsolen-Klicktests
import { spawn } from 'node:child_process';
import { rmSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const tmp = fileURLToPath(new URL('../.tmp/', import.meta.url));
rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
export const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
const child = spawn(process.execPath, ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'src/server.ts'], {
  cwd: fileURLToPath(new URL('../../backend/', import.meta.url)), stdio: 'inherit',
  env: { ...process.env, PAYMENT_MODE: 'platform' /* Erstattungen und Auszahlungen gibt es nur bei Zahlung über BringMove */, PLATFORM_FEE_PERCENT: '10', INVOICE_NAME: 'Test Inhaber', INVOICE_ADDRESS: 'Musterstraße 1, 64283 Darmstadt', INVOICE_IBAN: 'DE89370400440532013000', INVOICE_TAX_ID: '00 000 00000', INVOICE_VAT: 'klein', SERVICE_FEE_CENTS: '200' /* runde Beträge für die Erstattungs- und Auszahlungs-Klicktests */, PORT: process.argv[2] ?? '4311', DB_PATH: tmp + 'db.sqlite', UPLOAD_DIR: tmp + 'uploads', JWT_SECRET: 'e2e-' + 'x'.repeat(40),
    OWNER_EMAIL: OWNER.email, OWNER_PASSWORD: OWNER.password, CONTACT_GATE: 'off' /* Eingangssperre prüft demo.spec.ts */, AUTO_APPROVE_IDENTITY: 'true', AUTO_APPROVE_DRIVERS: 'false', NODE_ENV: 'development' },
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { child.kill(s); process.exit(0); });
child.on('exit', code => process.exit(code ?? 0));

import { buildApp } from './app.ts';
import { config } from './config.ts';

/* Schutz vor Fehlkonfiguration: Eine öffentliche HTTPS-Adresse im Entwicklungsmodus heißt fast immer
 * „NODE_ENV=production vergessen“ – dann würden SMS-Codes in der Antwort stehen. Lieber gar nicht starten. */
if (config.dev && /^https:\/\//.test(config.publicUrl) && process.env.ALLOW_DEV_ON_PUBLIC_URL !== 'true') {
  console.error('Abbruch: PUBLIC_URL ist eine https-Adresse, aber NODE_ENV ist nicht "production". Bitte NODE_ENV=production setzen (siehe docs/SECURITY.md).');
  process.exit(1);
}
if (config.devOpenAdmin && !config.adminKey) console.warn('Achtung: DEV_OPEN_ADMIN=true – /api/admin/* ist ohne Anmeldung erreichbar. Nur lokal verwenden!');

const app = await buildApp();
await app.listen({ port: config.port, host: config.host });
console.log(`BringMove API läuft auf ${config.publicUrl}/api`);
if (!config.twilio.sid) console.log('SMS: Entwicklungsmodus – Nachrichten erscheinen in der Konsole und unter /api/admin/sms');

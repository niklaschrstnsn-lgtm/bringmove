import { buildApp } from './app.ts';
import { config } from './config.ts';

const app = await buildApp();
await app.listen({ port: config.port, host: config.host });
console.log(`BringMove API läuft auf ${config.publicUrl}/api`);
if (!config.twilio.sid) console.log('SMS: Entwicklungsmodus – Nachrichten erscheinen in der Konsole und unter /api/admin/sms');

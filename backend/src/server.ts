import { buildApp } from './app.ts';
import { config } from './config.ts';
import { smsConfigured } from './messaging.ts';

/* Schutz vor Fehlkonfiguration: Eine öffentliche HTTPS-Adresse im Entwicklungsmodus heißt fast immer
 * „NODE_ENV=production vergessen“ – dann würden SMS-Codes in der Antwort stehen. Lieber gar nicht starten. */
if (config.dev && /^https:\/\//.test(config.publicUrl) && process.env.ALLOW_DEV_ON_PUBLIC_URL !== 'true') {
  console.error('Abbruch: PUBLIC_URL ist eine https-Adresse, aber NODE_ENV ist nicht "production". Bitte NODE_ENV=production setzen (siehe docs/SECURITY.md).');
  process.exit(1);
}
/* Zahlungskonfiguration (Mollie-Grundlage, Eigentümer 22.12.2026), fail-closed: unbekannter Anbieter, falsches Schlüsselformat
 * oder ein Live-Schlüssel bei geschlossener Echtgeld-Sperre → kein Start. Render behält dann die laufende Version. */
{
  const { paymentConfigProblem, mollieMode } = await import('./mollie.ts');
  const { realPayouts } = await import('./payouts.ts');
  const problem = paymentConfigProblem({ provider: config.paymentProvider, apiKey: config.mollie.apiKey }, realPayouts.open);
  if (problem) { console.error(`Abbruch: ${problem}`); process.exit(1); }
  if (config.paymentProvider === 'mollie') console.log(`Mollie: ${mollieMode() === 'test' ? 'Testmodus (test_-Schlüssel, „Testzahlung“ bleibt sichtbar)' : 'Live-Modus'}`);
  if (config.paymentProvider === 'mollie') { const { connectMissing } = await import('./mollie.ts'); const m = connectMissing(); if (m.length) console.warn(`HINWEIS: Einrichtung der Kurierkonten bei Mollie ist aus – es fehlt: ${m.join(', ')}.`); }
}
if (config.devOpenAdmin && !config.adminKey) console.warn('Achtung: DEV_OPEN_ADMIN=true – /api/admin/* ist ohne Anmeldung erreichbar. Nur lokal verwenden!');

const app = await buildApp();

/* Auszahlungsschutz: Status der SEPA-Exportschlüssel melden (nie den Wert) – hält den Start nicht an.
 * Danach Startprüfung (Fail-closed): Ist ein offener SEPA-Export nicht lesbar, startet der Server nicht.
 * Bestandsdaten (IBANs, Zwei-Faktor-Geheimnisse) werden dabei nicht gelesen. */
{
  const { sepaKeyStatus } = await import('./sepa-crypto.ts');
  const { checkOpenSepaExports } = await import('./payouts.ts');
  const k = sepaKeyStatus();
  if (k.status === 'ok') console.log(`SEPA-Exportschlüssel: Kennung ${k.keyId}${k.dev ? ' (Entwicklungsschlüssel – SEPA_EXPORT_KEY nicht gesetzt)' : ''}${k.previous.length ? `; frühere Schlüssel: ${k.previous.map(p => p.keyId).join(', ')}` : ''}`);
  else console.warn(`WARNUNG: ${k.reason} Neue SEPA-Exporte werden abgelehnt (key_config), bis ein gültiger SEPA_EXPORT_KEY gesetzt ist (docs/SECURITY.md).`);
  for (const x of k.invalidPrevious) console.warn(`WARNUNG: SEPA_EXPORT_KEY_PREVIOUS, Eintrag ${x.position}: ${x.reason} – wird nicht verwendet.`);
  const broken = checkOpenSepaExports();
  if (broken.length) {
    for (const b of broken) console.error(`Abbruch: Offener SEPA-Export ${b.msgId} (${b.id}) ist nicht lesbar: ${b.error}. Er benötigt den SEPA-Exportschlüssel mit Kennung ${b.keyId}; bitte als SEPA_EXPORT_KEY oder SEPA_EXPORT_KEY_PREVIOUS setzen (docs/SECURITY.md).`);
    process.exit(1);
  }
}

// Erstes Inhaber-Konto der Support-Konsole aus OWNER_EMAIL/OWNER_PASSWORD (nur wenn es noch keinen Inhaber gibt)
if (process.env.OWNER_EMAIL && process.env.OWNER_PASSWORD) {
  const { one } = await import('./db.ts');
  const { createStaff } = await import('./staff.ts');
  if (!one(`SELECT 1 FROM staff WHERE staff_role = 'owner'`)) {
    try { createStaff({ email: process.env.OWNER_EMAIL, password: process.env.OWNER_PASSWORD, firstName: 'BringMove', lastName: 'Inhaber', role: 'owner' }); console.log(`Inhaber-Konto angelegt: ${process.env.OWNER_EMAIL} – OWNER_PASSWORD jetzt aus den Einstellungen entfernen.`); }
    catch (e) { console.error('Inhaber-Konto konnte nicht angelegt werden:', (e as Error).message); }
  }
}
await app.listen({ port: config.port, host: config.host });
// Hintergrundaufgaben (jobs.ts): Fristen, Marktplatz, Suchaufträge, Sammel-E-Mails – jede Minute prüfen, was fällig ist
{ const { runDueJobs } = await import('./jobs.ts'); setInterval(() => { try { runDueJobs(); } catch (e) { console.error('Hintergrundaufgaben:', (e as Error).message); } }, 60_000).unref(); }
console.log(`BringMove API läuft auf ${config.publicUrl}/api`);
if (!smsConfigured()) {
  if (config.dev) console.log('SMS: Entwicklungsmodus – Nachrichten erscheinen in der Konsole und unter /api/admin/sms');
  else console.warn('WARNUNG: Kein SMS-Dienst (SMS_PROVIDER=brevo mit BREVO_API_KEY oder TWILIO_*) – Handynummern können nicht bestätigt werden, neue Kunden kommen nicht durch die Registrierung.');
} else console.log(`SMS: Versand über ${config.sms.provider === 'brevo' ? 'Brevo' : 'Twilio'} (Absender ${config.sms.sender})`);
if (!config.dev && config.paymentProvider === 'test') console.warn('HINWEIS: Zahlungen laufen im Testmodus (PAYMENT_PROVIDER=test) – es wird kein Geld eingezogen, Kunden sehen „Testzahlung“.');
if (!config.dev && !(config.email.provider && config.email.brevoKey && config.email.fromAddress)) console.warn('WARNUNG: Kein E-Mail-Versand (EMAIL_PROVIDER/BREVO_API_KEY/EMAIL_FROM_ADDRESS) – Bestätigungs- und Passwort-Mails gehen nicht raus.');

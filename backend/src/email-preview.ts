/* Vorschau aller E-Mail-Vorlagen als eine HTML-Seite (ohne Versand).
 * Aufruf: npm run email:preview -- <Ausgabedatei.html> */
import { readFileSync, writeFileSync } from 'node:fs';
import { config } from './config.ts';
import { templates, eventMail, renderMail, MAIL_IMAGES } from './email.ts';

// Für die Vorschau die Bilder einbetten. Im Versand bleiben es https-Adressen der Website.
config.email.imageUrl = 'mail-bild:';
const pics = Object.values(MAIL_IMAGES).map(f => [`mail-bild:/${f}`, 'data:image/png;base64,' + readFileSync(new URL(`../../website/src/assets/img/mail/${f}`, import.meta.url)).toString('base64')]);
const embed = (html: string) => pics.reduce((h, [from, to]) => h.replaceAll(from, to), html);

const out = process.argv[2] || 'email-vorschau.html';
type Group = { title: string; mails: [string, ReturnType<typeof renderMail>][] };
const groups: Group[] = [];
const group = (title: string) => { const g: Group = { title, mails: [] }; groups.push(g); return g; };

const konto = group('Konto & Sicherheit');
konto.mails.push(
  ['E-Mail bestätigen', renderMail(templates.verifyEmail('Lea', 'beispiel-token'))],
  ['Passwort zurücksetzen', renderMail(templates.passwordReset('Lea', 'beispiel-token'))],
  ['Passwort geändert', renderMail(templates.passwordChanged('Lea'))],
  ['E-Mail-Adresse geändert (an alte Adresse)', renderMail(templates.emailChangedNotice('Lea', 'lea.neu@example.de'))],
  ['Konsole: Passwort zurücksetzen', renderMail(templates.staffPasswordReset('Lea', 'beispiel-token'))],
  ['Konsole: Passwort geändert', renderMail(templates.staffPasswordChanged('Lea'))],
  ['Konsole: Support-Chat wartet', renderMail(templates.staffHandover('Lea', 'Schaden oder Problem bei der Übergabe', false))],
  ['Konsole: Etwas zu prüfen', renderMail(templates.teamNews('Lea', ['2 neue Meldungen', '1 Inserat in Prüfung'], false))],
  ['Konsole: Neue Anmeldung', renderMail(templates.staffLoginNotice('Lea', 'Passwort und Code aus der Authenticator-App', 'Chrome auf Android'))],
);
// Ereignis-Mails mit Beispiel-Auftrag (ohne Datenbank: Details werden direkt gesetzt)
const order = (price: string, who = 'Preis'): [string, string][] => [['Auftrag', 'Grauer Sessel'], ['Strecke', 'Darmstadt-Bessungen → Darmstadt-Kranichstein'], ['Termin', '03.12.2026, 10:00–12:00 Uhr'], [who, price]];
const ev = (g: Group, label: string, type: string, title: string, body: string, details?: [string, string][]) => {
  const m = eventMail(type, title, body, null, undefined, null, 'Lea')!; if (details) m.details = details; g.mails.push([label, renderMail(m)]);
};
const kunde = group('Kunden');
ev(kunde, 'Kurier steht fest (Unternehmen)', 'driver_assigned', 'Dein Kurier steht fest', 'Mia M. von Team Transporte GmbH holt „Grauer Sessel“ ab.', order('24,50 €'));
ev(kunde, 'Kurier hat storniert', 'driver_cancelled', 'Kurier hat storniert – deine Anfrage ist wieder offen', 'Du kannst ein anderes gültiges Angebot auswählen.', order('24,50 €'));
ev(kunde, 'Code-Eingabe gesperrt', 'code_locked', 'Code-Eingabe gesperrt', 'Bei „Grauer Sessel“ wurde der Code dreimal falsch eingegeben. Der Support meldet sich.', order('24,50 €'));
ev(kunde, 'Auftrag abgeschlossen', 'delivered', 'Auftrag abgeschlossen', 'Grauer Sessel wurde zugestellt. Wie war\'s?', order('24,50 €'));
ev(kunde, 'Erstattung', 'refund', 'Zahlung erstattet', 'Für „Grauer Sessel“ wurden 24,50 € erstattet.', order('24,50 €'));
ev(kunde, 'Identität bestätigt', 'identity_ok', 'Identität bestätigt', 'Deine Identität ist bestätigt. Du kannst jetzt Transporte buchen.');
ev(kunde, 'Identität nicht bestätigt', 'identity_rejected', 'Identität nicht bestätigt', 'Bitte melde dich beim Support.');

const fahrer = group('Kurier & Unternehmen');
ev(fahrer, 'Prüfung bestanden', 'verified', 'Prüfung erfolgreich', 'Willkommen bei BringMove! Du kannst jetzt online gehen.');
ev(fahrer, 'Prüfung nicht bestanden', 'rejected', 'Kurierprüfung nicht bestätigt', 'Das Foto der Ausweis-Rückseite ist nicht lesbar.');
ev(fahrer, 'Konto gesperrt', 'suspended', 'Kurierkonto vorübergehend gesperrt', 'Wegen einer offenen Klärung kannst du aktuell keine neuen Aufträge annehmen.');
ev(fahrer, 'Live-Selfie fällig', 'selfie_due', 'Live-Selfie fällig', 'Bitte bestätige vor dem nächsten Online-Gehen kurz, dass du es bist.');
ev(fahrer, 'Angebot angenommen', 'offer_accepted', 'Dein Angebot wurde angenommen', 'Grauer Sessel · Abholung 10:00–12:00 Uhr', order('22,50 €', 'Dein Preis'));
ev(fahrer, 'Direktbuchung', 'direct_booking', 'Neue Direktbuchung', 'Grauer Sessel · 10:00–12:00 Uhr · 25,00 € (Festpreis „Kleintransport Darmstadt“). Bitte bestätige oder lehne ab.', order('25,00 €', 'Dein Preis'));
ev(fahrer, 'Teamkurier: neue Lieferfahrt', 'ride_assigned', 'Neue Lieferfahrt für dich', 'Grauer Sessel · Darmstadt-Bessungen → Darmstadt-Kranichstein · 03.12.2026, 10:00–12:00 Uhr', order('22,50 €', 'Dein Preis').slice(0, 3));
ev(fahrer, 'Neuer Termin', 'rescheduled', 'Neuer Termin vereinbart', 'Grauer Sessel: 04.12.2026, 14:00–16:00 Uhr (Abholung)', order('22,50 €', 'Dein Preis').slice(0, 3));
ev(fahrer, 'Kunde hat storniert', 'cancelled', 'Auftrag storniert', 'Grauer Sessel wurde vom Kunden storniert.', order('22,50 €', 'Dein Preis').slice(0, 3));
ev(fahrer, 'Lieferfahrt abgeschlossen', 'delivered', 'Lieferfahrt abgeschlossen', 'Grauer Sessel wurde übergeben. 20,25 € verdient.', order('22,50 €', 'Dein Preis'));
ev(fahrer, 'Nicht mehr im Team', 'team_removed', 'Nicht mehr im Team', 'Team Transporte GmbH hat dich aus dem Team genommen. Du kannst als selbstständiger Kurier weitermachen.');
ev(fahrer, 'Auszahlung überwiesen', 'payout_paid', 'Auszahlung überwiesen', '86,40 € wurden auf DE89 •••• 3000 überwiesen.');
ev(fahrer, 'Auszahlung fehlgeschlagen', 'payout_failed', 'Auszahlung fehlgeschlagen', 'Die Bank hat die Überweisung abgelehnt. Bitte prüfe dein Auszahlungskonto. Der Betrag ist wieder verfügbar.');
ev(fahrer, 'Auszahlungskonto geändert', 'payout_account', 'Auszahlungskonto geändert', 'Auszahlungen gehen ab jetzt auf DE89 •••• 3000. Warst du das nicht? Melde dich sofort beim Support.');

const support = group('Support');
ev(support, 'Rückfrage', 'case_question', 'Rückfrage zu Fall BM-2051', 'Welches neue Zeitfenster passt dir?');
ev(support, 'Fall abgeschlossen', 'case_closed', 'Fall BM-2051 abgeschlossen', 'Wir haben den Betrag erstattet. Danke für deine Geduld.');

const sammel = group('Sammel-E-Mail & Warteliste');
sammel.mails.push(['Zusammenfassung (ohne Push)', renderMail({
  subject: '3 neue Benachrichtigungen bei BringMove', name: 'Lea', heading: '3 neue Benachrichtigungen', kicker: 'Zusammenfassung', tone: 'blue', icon: '✉', preheader: 'Neues Angebot für Grauer Sessel',
  lines: ['Das ist passiert, seit du zuletzt in der App warst:'],
  details: [['Neues Angebot', 'Grauer Sessel: 24,50 € inkl. 1 Helfer'], ['Neue Nachricht', 'Mia M.: Passt 10:30 Uhr?'], ['Suchauftrag', '2 neue Treffer für „Sofa“']],
  button: { label: 'BringMove öffnen', url: 'https://bringmove.de/app/notifications' },
  after: ['Du bekommst diese Zusammenfassung, weil auf deinem Gerät keine Push-Mitteilungen aktiv sind. Abbestellen: Profil → Benachrichtigungen → „Zusammenfassung per E-Mail“.'],
})]);
sammel.mails.push(
  ['Warteliste bestätigen (Kunde, ohne Namen)', renderMail(templates.waitlistConfirm('customer', '', 'beispiel-token', 'w_beispiel'))],
  ['Warteliste bestätigen (Kuriere)', renderMail(templates.waitlistConfirm('driver', 'Lea', 'beispiel-token', 'w_beispiel'))],
  ['Start-Mail (Kunde)', renderMail(templates.launch('customer', 'Lea', 'w_beispiel'))],
  ['Start-Mail (Unternehmen)', renderMail(templates.launch('company', 'Lea', 'w_beispiel'))],
);
const mails = groups.flatMap(g => g.mails);

const page = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BringMove E-Mails</title>
<style>body{margin:0;background:#dfe5f1;font:15px system-ui,sans-serif;color:#1B2443}header{padding:24px 16px;text-align:center}h1{margin:0 0 4px;font-size:22px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(380px,1fr));gap:24px;padding:0 16px 40px;max-width:1300px;margin:0 auto}
h2{max-width:1300px;margin:8px auto 12px;padding:0 16px;font-size:18px}h2 span{font-weight:400;color:#4F5B7D}figure{margin:0}figcaption{font-weight:600;margin:0 0 8px}.subj{font-weight:400;color:#4F5B7D;font-size:13px}iframe{width:100%;height:820px;border:0;border-radius:14px;background:#fff;box-shadow:0 2px 10px rgba(11,31,91,.12)}
@media(max-width:420px){.grid{grid-template-columns:1fr}}</style></head><body>
<header><h1>BringMove – alle E-Mails</h1><div>${mails.length} Vorlagen · Vorschau ohne Versand · Beispieldaten</div></header>
${groups.map(g => `<h2>${g.title} <span>(${g.mails.length})</span></h2><div class="grid">
${g.mails.map(([label, m]) => `<figure><figcaption>${label}<br><span class="subj">Betreff: ${m.subject.replace(/</g, '&lt;')}</span></figcaption><iframe loading="lazy" title="${label}" srcdoc="${embed(m.html).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></iframe></figure>`).join('\n')}
</div>`).join('\n')}
</body></html>`;
writeFileSync(out, page);
console.log(`Vorschau geschrieben: ${out}`);

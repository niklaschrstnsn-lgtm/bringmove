/* Vorschau aller E-Mail-Vorlagen als eine HTML-Seite (ohne Versand).
 * Aufruf: npm run email:preview -- <Ausgabedatei.html> */
import { readFileSync, writeFileSync } from 'node:fs';
import { config } from './config.ts';
import { templates, eventMail, renderMail } from './email.ts';

// Für die Vorschau das Logo einbetten (bringmove.de ist noch nicht online). Im Versand bleibt es eine https-Adresse.
if (!config.email.logoUrl) { try { config.email.logoUrl = 'data:image/png;base64,' + readFileSync(new URL('../../website/src/static/icon-192.png', import.meta.url)).toString('base64'); } catch { /* ohne Logo */ } }

const out = process.argv[2] || 'email-vorschau.html';
const mails: [string, ReturnType<typeof renderMail>][] = [
  ['E-Mail bestätigen', renderMail(templates.verifyEmail('Niklas', 'beispiel-token'))],
  ['Passwort zurücksetzen', renderMail(templates.passwordReset('Niklas', 'beispiel-token'))],
  ['Passwort geändert', renderMail(templates.passwordChanged('Niklas'))],
  ['Warteliste bestätigen (Fahrer)', renderMail(templates.waitlistConfirm('driver', 'Lea', 'beispiel-token', 'w_beispiel'))],
  ['Start-Mail (Kunde)', renderMail(templates.launch('customer', 'Lea', 'w_beispiel'))],
];
// Ereignis-Mails mit Beispiel-Auftrag (ohne Datenbank: Details werden direkt gesetzt)
const sample: [string, string][] = [['Auftrag', 'Grauer Sessel'], ['Strecke', 'Darmstadt-Bessungen → Darmstadt-Kranichstein'], ['Termin', '03.12.2026, 10:00–12:00 Uhr'], ['Preis', '22,50 €']];
const ev = (label: string, type: string, title: string, body: string, withOrder = true) => {
  const m = eventMail(type, title, body)!; if (withOrder) m.details = sample; mails.push([label, renderMail(m)]);
};
ev('Fahrer: Angebot angenommen', 'offer_accepted', 'Dein Angebot wurde angenommen', 'Grauer Sessel · Abholung 10:00–12:00 Uhr');
ev('Kunde: Auftrag abgeschlossen', 'delivered', 'Auftrag abgeschlossen', 'Grauer Sessel wurde zugestellt. Wie war\'s?');
ev('Fahrer: Auszahlungskonto geändert (Sicherheit)', 'payout_account', 'Auszahlungskonto geändert', 'Auszahlungen gehen ab jetzt auf DE89 •••• 3000. Warst du das nicht? Melde dich sofort beim Support.', false);
ev('Support: Rückfrage', 'case_question', 'Rückfrage zu Fall BM-2051', 'Welches neue Zeitfenster passt dir?', false);

const page = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BringMove E-Mails</title>
<style>body{margin:0;background:#dfe5f1;font:15px system-ui,sans-serif;color:#1B2443}header{padding:24px 16px;text-align:center}h1{margin:0 0 4px;font-size:22px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(380px,1fr));gap:24px;padding:0 16px 40px;max-width:1300px;margin:0 auto}
figure{margin:0}figcaption{font-weight:600;margin:0 0 8px}.subj{font-weight:400;color:#4F5B7D;font-size:13px}iframe{width:100%;height:780px;border:0;border-radius:14px;background:#fff;box-shadow:0 2px 10px rgba(11,31,91,.12)}
@media(max-width:420px){.grid{grid-template-columns:1fr}}</style></head><body>
<header><h1>BringMove – E-Mail-Vorlagen</h1><div>${mails.length} Vorlagen · Vorschau ohne Versand</div></header><div class="grid">
${mails.map(([label, m]) => `<figure><figcaption>${label}<br><span class="subj">Betreff: ${m.subject.replace(/</g, '&lt;')}</span></figcaption><iframe title="${label}" srcdoc="${m.html.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></iframe></figure>`).join('\n')}
</div></body></html>`;
writeFileSync(out, page);
console.log(`Vorschau geschrieben: ${out}`);

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.WEBSITE_URL = 'https://www.example.test';
const { buildApp } = await import('../src/app.ts');
const { one, all, run } = await import('../src/db.ts');
const { resetEmailThrottle } = await import('../src/email.ts');
const { resetThrottle } = await import('../src/waitlist.ts');
const app = await buildApp();

type R = { status: number; body: any };
async function call(method: string, url: string, payload?: any, token?: string): Promise<R> {
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.json() };
}
/** letzte Mail an eine Adresse aus dem Postausgang + Token aus dem Link */
function lastMail(to: string, template?: string): Record<string, any> {
  const m = one(`SELECT * FROM email_outbox WHERE to_email = ? ${template ? 'AND template = ?' : ''} ORDER BY id DESC LIMIT 1`, to, ...(template ? [template] : []));
  assert.ok(m, `keine Mail an ${to}`);
  const token = m!.body_text?.match(/\?token=([\w.%-]+)/)?.[1];
  return { ...m!, token: token ? decodeURIComponent(token) : undefined };
}
const PW = 'Sicher!Passwort1';

test('Registrierung verschickt Bestätigungslink; Bestätigen setzt emailVerified', async () => {
  const r = await call('POST', '/auth/register', { role: 'customer', email: 'kira@example.de', password: PW, acceptTerms: true, firstName: 'Kira', lastName: 'Test' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.user.emailVerified, false);
  const mail = lastMail('kira@example.de', 'verifyEmail');
  assert.match(mail.body_text, /https:\/\/www\.example\.test\/e-mail-bestaetigen\/\?token=/);
  const v = await call('POST', '/auth/email/verify', { token: mail.token });
  assert.equal(v.status, 200);
  assert.equal((await call('GET', '/me', undefined, r.body.token)).body.emailVerified, true);
  // Zweiter Klick auf denselben Link: kein Fehler, Adresse ist ja bestätigt
  const again = await call('POST', '/auth/email/verify', { token: mail.token });
  assert.equal(again.status, 200); assert.equal(again.body.already, true);
  // Tokens liegen nicht im Klartext in der Datenbank
  assert.equal(one('SELECT 1 x FROM email_tokens WHERE token_hash = ?', mail.token), undefined);
});

test('Erneut senden: der Link aus der ersten Mail funktioniert weiter', async () => {
  const r = await call('POST', '/auth/register', { role: 'customer', email: 'zweimal@example.de', password: PW, acceptTerms: true, firstName: 'Zwei', lastName: 'Mal' });
  const first = lastMail('zweimal@example.de', 'verifyEmail').token;
  await call('POST', '/me/email/send-verification', undefined, r.body.token);
  assert.notEqual(lastMail('zweimal@example.de', 'verifyEmail').token, first);
  const v = await call('POST', '/auth/email/verify', { token: first });
  assert.equal(v.status, 200);
  assert.equal((await call('GET', '/me', undefined, r.body.token)).body.emailVerified, true);
});

test('E-Mail ändern: neue Adresse muss bestätigt werden, alte wird informiert, alter Link wird ungültig', async () => {
  const r = await call('POST', '/auth/register', { role: 'customer', email: 'alt@example.de', password: PW, acceptTerms: true, firstName: 'Alt', lastName: 'Test' });
  const oldLink = lastMail('alt@example.de', 'verifyEmail').token;
  await call('PATCH', '/me', { email: 'neu@example.de' }, r.body.token);
  assert.equal(lastMail('alt@example.de', 'emailChangedNotice').template, 'emailChangedNotice');
  const fresh = lastMail('neu@example.de', 'verifyEmail').token;
  assert.equal((await call('POST', '/auth/email/verify', { token: oldLink })).body.error, 'invalid_token');
  assert.equal((await call('POST', '/auth/email/verify', { token: fresh })).status, 200);
});

test('Passwort vergessen: gleiche Antwort für unbekannte Adressen, Reset beendet Sitzungen', async () => {
  resetEmailThrottle();
  const reg = await call('POST', '/auth/register', { role: 'driver', email: 'fahrer@example.de', password: PW, acceptTerms: true, phone: '0151 7654321', firstName: 'Fritz', lastName: 'Test' });
  const unknown = await call('POST', '/auth/password/forgot', { email: 'gibtsnicht@example.de' });
  const known = await call('POST', '/auth/password/forgot', { email: 'Fahrer@Example.de' });
  assert.deepEqual(unknown, known);
  assert.equal(one('SELECT COUNT(*) n FROM email_outbox WHERE to_email = ?', 'gibtsnicht@example.de')!.n, 0);
  const { token } = lastMail('fahrer@example.de', 'passwordReset');
  assert.equal((await call('POST', '/auth/password/reset', { token, password: 'kurz' })).body.error, 'weak_password');
  const ok = await call('POST', '/auth/password/reset', { token, password: 'Neu!Passwort22' });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal((await call('GET', '/me', undefined, reg.body.token)).status, 401, 'alte Sitzung muss beendet sein');
  assert.equal((await call('POST', '/auth/login', { email: 'fahrer@example.de', password: 'Neu!Passwort22' })).status, 200);
  assert.equal(lastMail('fahrer@example.de').template, 'passwordChanged');
  assert.equal((await call('POST', '/auth/password/reset', { token, password: 'Noch!Eins333' })).body.error, 'token_used');
});

test('Passwort-Link läuft ab und ist zweckgebunden', async () => {
  resetEmailThrottle();
  await call('POST', '/auth/password/forgot', { email: 'kira@example.de' });
  const { token } = lastMail('kira@example.de', 'passwordReset');
  assert.equal((await call('POST', '/auth/email/verify', { token })).body.error, 'invalid_token');
  run("UPDATE email_tokens SET expires_at = 1 WHERE purpose = 'password_reset'");
  assert.equal((await call('POST', '/auth/password/reset', { token, password: 'Neu!Passwort22' })).body.error, 'token_expired');
});

test('Passwort vergessen wird gedrosselt', async () => {
  resetEmailThrottle();
  let last = 0;
  for (let i = 0; i < 5; i++) last = (await call('POST', '/auth/password/forgot', { email: 'kira@example.de' })).status;
  assert.equal(last, 429);
});

test('Warteliste: Double-Opt-in, Bestätigung, Start-Mail nur an Bestätigte, Abmelden löscht', async () => {
  resetThrottle();
  const sign = (email: string) => call('POST', '/waitlist', { role: 'driver', email, firstName: 'Lea', zip: '64283', consent: true });
  await sign('lea@example.de'); await sign('tom@example.de');
  const confirmMail = lastMail('lea@example.de', 'waitlistConfirm');
  assert.match(confirmMail.body_text, /warteliste-bestaetigen/);
  assert.match(confirmMail.body_text, /Abmelden: https:\/\/www\.example\.test\/abmelden\//);
  assert.equal((await call('POST', '/waitlist/confirm', { token: confirmMail.token })).status, 200);
  // erneute Eintragung einer bestätigten Adresse verschickt keine neue Bestätigungsmail
  const before = one("SELECT COUNT(*) n FROM email_outbox WHERE to_email = 'lea@example.de'")!.n;
  await sign('lea@example.de');
  assert.equal(one("SELECT COUNT(*) n FROM email_outbox WHERE to_email = 'lea@example.de'")!.n, before);

  // Eintrag außerhalb freigeschalteter Gebiete (bundesweite Warteliste) bekommt keine Start-Mail
  await call('POST', '/waitlist', { role: 'driver', email: 'ben@example.de', firstName: 'Ben', zip: '10115', consent: true });
  assert.equal((await call('POST', '/waitlist/confirm', { token: lastMail('ben@example.de', 'waitlistConfirm').token })).status, 200);
  assert.deepEqual((await call('POST', '/admin/waitlist/notify', { role: 'driver', dryRun: true })).body, { ok: true, wouldSend: 1, outside: 1 });
  const sent = await call('POST', '/admin/waitlist/notify', { role: 'driver' });
  assert.equal(sent.body.sent, 1);
  assert.equal(one("SELECT COUNT(*) n FROM email_outbox WHERE to_email = 'tom@example.de' AND template = 'launch'")!.n, 0);
  assert.equal(one("SELECT COUNT(*) n FROM email_outbox WHERE to_email = 'ben@example.de' AND template = 'launch'")!.n, 0);
  assert.equal((await call('POST', '/admin/waitlist/notify', { role: 'driver' })).body.sent, 0, 'niemand bekommt die Start-Mail doppelt');

  const launch = lastMail('lea@example.de', 'launch');
  const unsub = launch.body_text.match(/abmelden\/\?token=([\w.%-]+)/)![1];
  assert.equal((await call('POST', '/waitlist/unsubscribe', { token: 'wl_x.falsch' })).body.error, 'invalid_token');
  assert.equal((await call('POST', '/waitlist/unsubscribe', { token: decodeURIComponent(unsub) })).status, 200);
  assert.equal(one("SELECT 1 x FROM waitlist WHERE email = 'lea@example.de'"), undefined);
});

test('Postausgang ist für den Support einsehbar', async () => {
  const r = await call('GET', '/admin/emails');
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body) && r.body.length > 0);
  assert.ok(all('SELECT * FROM email_outbox').every(m => m.status === 'dev-outbox'));
});

test('Ereignis-Mails: gestaltet, mit Statuszeile und direktem Link in die App', async () => {
  const { eventMail, renderMail } = await import('../src/email.ts');
  const m = eventMail('offer_accepted', 'Dein Angebot wurde angenommen', 'Sessel · Abholung 10:00–12:00 Uhr', null, undefined, { screen: 'driver/ride' })!;
  assert.equal(m.kicker, 'Neuer Auftrag'); assert.equal(m.tone, 'green'); assert.ok(m.steps!.length >= 3);
  assert.match(m.button!.url, /\/app\/driver\/ride$/);
  const r = renderMail(m);
  assert.match(r.html, /So geht es weiter/); assert.match(r.html, /Neuer Auftrag/);
  assert.match(r.text, /1\. Die genaue Abholadresse/); assert.match(r.text, /Lieferfahrt öffnen: http/);
  const warn = renderMail(eventMail('payout_account', 'Auszahlungskonto geändert', 'Warst du das nicht?')!);
  assert.match(warn.html, /\/app\/driver\/payout-account/);
  assert.doesNotMatch(warn.html, /Falls der Button nicht funktioniert/, 'Ersatzlink nur bei Einmal-Links');
});

test('Alle Mails: persönliche Anrede mit Vornamen, Logo, Slogan und Gruß', async () => {
  const { eventMail, greetName, notifyEmail, renderMail, templates } = await import('../src/email.ts');
  const mails = [templates.verifyEmail('Lea', 't'), templates.passwordReset('Lea', 't'), templates.passwordChanged('Lea'), templates.emailChangedNotice('Lea', 'neu@example.de'),
    templates.waitlistConfirm('driver', 'Lea', 't', 'w'), templates.launch('company', 'Lea', 'w'), eventMail('delivered', 'Auftrag abgeschlossen', 'Zugestellt.', null, undefined, null, 'Lea')!];
  for (const m of mails) {
    const r = renderMail(m);
    assert.match(r.html, /<h1[^>]*>Hallo Lea!<\/h1>/, m.subject); assert.match(r.text, /Hallo Lea!/, m.subject);
    assert.match(r.html, /mail\/kopf-1\.png/); assert.match(r.html, /Menschen verbinden\. Dinge bewegen\./); assert.match(r.html, /Dein BringMove-Team/);
  }
  // Ohne Namen (Warteliste Kunden) neutral, nie „Hallo !“ oder „undefined“
  const ohne = renderMail(templates.waitlistConfirm('customer', '', 't', 'w'));
  assert.match(ohne.html, /<h1[^>]*>Hallo!<\/h1>/); assert.doesNotMatch(ohne.html, /undefined|null/);
  // Name kommt bei App-Ereignissen aus dem Konto
  const u = one('SELECT id, email, first_name FROM users WHERE deleted_at IS NULL LIMIT 1')!;
  notifyEmail(u.id, { type: 'case_closed', title: 'Fall abgeschlossen', body: 'Erledigt.', important: true });
  assert.match(one(`SELECT body_text FROM email_outbox WHERE to_email = ? AND template = 'event' ORDER BY id DESC LIMIT 1`, u.email)!.body_text, new RegExp(`Hallo ${u.first_name}!`));
  // Namen, die wie Links oder Werbung aussehen, landen nicht in Mails an Fremde
  assert.equal(greetName(' lea  marie '), 'Lea marie'); assert.equal(greetName('Dr. Lea'), 'Dr. Lea'); assert.equal(greetName('Zoë-Ann'), 'Zoë-Ann');
  for (const bad of ['Gewinn www.boese.example', 'http://x', 'Code 1234', 'a@b', 'x'.repeat(41), '', null]) assert.equal(greetName(bad), '');
});

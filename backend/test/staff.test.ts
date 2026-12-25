import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ADMIN_KEY = 'test-admin-key';
const { buildApp } = await import('../src/app.ts');
const { createStaff } = await import('../src/staff.ts');
const { one } = await import('../src/db.ts');

const app = await buildApp();
type R = { status: number; body: any };
async function call(method: string, url: string, token?: string, payload?: any): Promise<R> {
  const headers: Record<string, string> = token === 'KEY' ? { 'x-admin-key': 'test-admin-key' } : token ? { authorization: `Bearer ${token}` } : {};
  const res = await app.inject({ method: method as any, url: '/api' + url, payload, headers });
  return { status: res.statusCode, body: res.json() };
}
const PW = 'Sicher!Passwort1';
const login = async (email: string) => { const r = await call('POST', '/staff/login', undefined, { email, password: PW }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.token as string; };

test('Support-Konsole: Rollen, Tickets, Notizen, Chat, Prüfungen, Audit', async () => {
  createStaff({ email: 'chefin@bringmove.de', password: PW, firstName: 'Clara', lastName: 'Chef', role: 'owner' });
  const owner = await login('chefin@bringmove.de');
  assert.equal((await call('GET', '/staff/me', owner)).body.role, 'owner');

  // Inhaber legt Support-Mitarbeiter und Lesezugang an
  let r = await call('POST', '/staff/team', owner, { email: 'sam@bringmove.de', password: PW, firstName: 'Sam', lastName: 'Support', role: 'support' });
  assert.equal(r.status, 200); const samId = r.body.id;
  await call('POST', '/staff/team', owner, { email: 'vera@bringmove.de', password: PW, firstName: 'Vera', lastName: 'Viewer', role: 'viewer' });
  const sam = await login('sam@bringmove.de'), vera = await login('vera@bringmove.de');

  // Kunden- und Fahrerkonten kommen nicht in die Konsole
  r = await call('POST', '/auth/register', undefined, { role: 'customer', email: 'kunde@test.de', password: PW, acceptTerms: true, firstName: 'Kim', lastName: 'Kunde', phone: '0151 1234567' });
  const kunde = r.body.token, kundeId = r.body.user.id;
  assert.equal((await call('POST', '/staff/login', undefined, { email: 'kunde@test.de', password: PW })).status, 401);
  assert.equal((await call('GET', '/staff/overview', kunde)).status, 403);
  assert.equal((await call('GET', '/staff/overview')).status, 401);

  // Kunde meldet ein Problem und schreibt dem Support
  r = await call('POST', '/cases', kunde, { type: 'Frage zur Buchung', description: 'Wie ändere ich mein Zeitfenster?' });
  const cid = r.body.id;
  await call('POST', '/threads/' + encodeURIComponent(`support:${kundeId}`) + '/messages', kunde, { body: 'Kann ich mit einem Mitarbeiter sprechen?' });

  r = await call('GET', '/staff/overview', sam);
  assert.equal(r.body.tickets.new, 1); assert.equal(r.body.chats.unanswered, 1); assert.equal(r.body.payouts, null);

  // Nur-lesen darf sehen, aber nichts ändern
  assert.equal((await call('GET', `/staff/tickets/${cid}`, vera)).status, 200);
  assert.equal((await call('POST', `/staff/tickets/${cid}/review`, vera)).status, 403);
  assert.equal((await call('POST', `/staff/chats/${kundeId}`, vera, { body: 'Hi' })).status, 403);
  // Support: Telefonnummer nur maskiert, keine Fahrerfreigabe, keine alten Admin-Endpunkte
  r = await call('GET', `/staff/tickets/${cid}`, sam);
  assert.match(r.body.user.phone, /••••/);
  assert.equal((await call('GET', '/staff/audit', sam)).status, 403);
  assert.equal((await call('GET', '/admin/payouts', sam)).status, 403);

  // Bearbeitung: Prüfung (automatisch zugewiesen), Priorität, Notiz, Rückfrage, Antwort, Abschluss
  await call('POST', `/staff/tickets/${cid}/review`, sam);
  r = await call('GET', '/staff/tickets?assignee=me', sam); assert.equal(r.body[0].id, cid);
  assert.equal((await call('PATCH', `/staff/tickets/${cid}`, sam, { priority: 'urgent' })).status, 200);
  assert.equal((await call('PATCH', `/staff/tickets/${cid}`, sam, { priority: 'sofort' })).status, 400);
  await call('POST', `/staff/tickets/${cid}/notes`, sam, { body: 'Kunde ist Stammkunde, kulant sein.' });
  await call('POST', `/staff/tickets/${cid}/question`, sam, { question: 'Welches neue Zeitfenster passt dir?' });
  assert.equal((await call('GET', `/cases/${cid}`, kunde)).body.step, 2);
  // Interne Notizen sieht der Kunde nie
  assert.ok(!JSON.stringify((await call('GET', `/cases/${cid}`, kunde)).body).includes('Stammkunde'));
  await call('POST', `/cases/${cid}/answer`, kunde, { answer: 'Morgen 14–16 Uhr' });
  r = await call('GET', `/staff/tickets/${cid}`, sam);
  assert.equal(r.body.status, 'Antwort erhalten'); assert.equal(r.body.notes.length, 1); assert.equal(r.body.priority, 'urgent');
  await call('POST', `/staff/tickets/${cid}/close`, sam, { message: 'Erledigt, neues Zeitfenster eingetragen.' });
  assert.equal((await call('POST', `/staff/tickets/${cid}/close`, sam, {})).status, 409);
  assert.equal((await call('GET', `/cases/${cid}`, kunde)).body.step, 4);

  // Support-Chat: Antwort kommt beim Kunden an
  await call('POST', `/staff/chats/${kundeId}`, sam, { body: 'Hallo Kim, wie können wir helfen?' });
  r = await call('GET', '/threads/' + encodeURIComponent(`support:${kundeId}`) + '/messages', kunde);
  assert.ok(r.body.some((m: any) => m.fromSupport && m.body.includes('Hallo Kim')));
  assert.equal((await call('GET', '/staff/chats', sam)).body[0].waiting, false);

  // Fahrerprüfung: nur Administration/Inhaber
  r = await call('POST', '/auth/register', undefined, { role: 'driver', email: 'fahrer@test.de', password: PW, acceptTerms: true, firstName: 'Fred', lastName: 'Fahrer', phone: '0151 7654321' });
  const fahrerId = r.body.user.id;
  assert.equal((await call('POST', `/staff/drivers/${fahrerId}/verify`, sam)).status, 403);
  assert.equal((await call('POST', `/staff/drivers/${fahrerId}/verify`, owner)).status, 200);
  assert.equal(one('SELECT verification FROM drivers WHERE user_id = ?', fahrerId)!.verification, 'verified');

  // Nutzersuche
  r = await call('GET', '/staff/users?q=Kim', vera); assert.equal(r.body.length, 1); assert.equal(r.body[0].email, 'kunde@test.de');
  assert.ok(!(await call('GET', '/staff/users', vera)).body.some((u: any) => u.role === 'admin'));

  // Audit-Protokoll hält die Aktionen fest
  r = await call('GET', '/staff/audit', owner);
  const actions = r.body.map((a: any) => a.action);
  for (const a of ['Mitarbeiter angelegt', 'Ticket: review', 'Ticket-Priorität geändert', 'Interne Notiz', 'Ticket: close', 'Support-Nachricht gesendet', 'Fahrer: verify'])
    assert.ok(actions.includes(a), `fehlt im Audit: ${a}`);

  // Zugang entziehen: Sitzung endet sofort, offene Tickets werden frei
  await call('POST', '/cases', kunde, { type: 'Frage', description: 'Noch eine Frage zum Ablauf.' });
  const cid2 = (await call('GET', '/staff/tickets', sam)).body[0].id;
  await call('PATCH', `/staff/tickets/${cid2}`, sam, { assigneeId: 'me' });
  assert.equal((await call('PATCH', `/staff/team/${samId}`, owner, { active: false })).status, 200);
  assert.equal((await call('GET', '/staff/me', sam)).status, 401);
  assert.equal((await call('POST', '/staff/login', undefined, { email: 'sam@bringmove.de', password: PW })).status, 403);
  assert.equal(one('SELECT assignee_id FROM cases WHERE id = ?', cid2)!.assignee_id, null);

  // Letzter Inhaber kann nicht entfernt werden; Admin-Schlüssel wirkt als Inhaber
  const ownerId = (await call('GET', '/staff/me', owner)).body.id;
  assert.equal((await call('PATCH', `/staff/team/${ownerId}`, owner, { role: 'admin' })).status, 400);
  assert.equal((await call('PATCH', `/staff/team/${ownerId}`, 'KEY', { role: 'admin' })).status, 409);
  assert.equal((await call('GET', '/staff/audit', 'KEY')).status, 200);
});

test('Support-Konsole: Sperre nach 5 falschen Passwörtern', async () => {
  createStaff({ email: 'lock@bringmove.de', password: PW, firstName: 'Lo', lastName: 'Ck', role: 'support' });
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/staff/login', undefined, { email: 'lock@bringmove.de', password: 'falsch' })).status, 401);
  assert.equal((await call('POST', '/staff/login', undefined, { email: 'lock@bringmove.de', password: PW })).status, 429);
});

async function upload(token: string) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  assert.equal(res.statusCode, 200, res.body); return res.json() as { id: string; url: string };
}

test('Prüfunterlagen: nicht öffentlich, nur ab Administration, Abruf im Audit', async () => {
  createStaff({ email: 'admin2@bringmove.de', password: PW, firstName: 'Ada', lastName: 'Admin', role: 'admin' });
  createStaff({ email: 'sup2@bringmove.de', password: PW, firstName: 'Su', lastName: 'Port', role: 'support' });
  const adm = await login('admin2@bringmove.de'), sup = await login('sup2@bringmove.de');
  let r = await call('POST', '/auth/register', undefined, { role: 'driver', email: 'doku@test.de', password: PW, acceptTerms: true, firstName: 'Dora', lastName: 'Doku', phone: '0151 2223334' });
  const t = r.body.token, uid = r.body.user.id;
  const a = await upload(t), b = await upload(t), s = await upload(t), other = await upload(t);
  r = await call('POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Dora', lastName: 'Doku', birthDate: '01.01.1990', vehicleType: 'Kombi', vehiclePlate: 'DA-DD 1', idPhotoIds: [a.id, b.id], licensePhotoIds: [(await upload(t)).id, (await upload(t)).id], selfiePhotoId: s.id });
  assert.equal(r.status, 200, JSON.stringify(r.body));

  // Öffentlicher Upload-Ordner: Prüfunterlagen gesperrt, andere Fotos weiter erreichbar
  const path = (u: string) => new URL(u).pathname;
  assert.equal((await app.inject({ method: 'GET', url: path(a.url) })).statusCode, 404);
  assert.equal((await app.inject({ method: 'GET', url: path(s.url) })).statusCode, 404);
  assert.equal((await app.inject({ method: 'GET', url: path(other.url) })).statusCode, 200);

  // Support darf nicht, Administration schon
  assert.equal((await call('GET', `/staff/users/${uid}/documents`, sup)).status, 403);
  r = await call('GET', `/staff/users/${uid}/documents`, adm);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.map((d: any) => d.kind).sort(), ['id_back', 'id_front', 'license_back', 'license_front', 'selfie']);
  const file = await app.inject({ method: 'GET', url: r.body[0].file, headers: { authorization: `Bearer ${adm}` } });
  assert.equal(file.statusCode, 200); assert.equal(file.headers['content-type'], 'image/jpeg'); assert.equal(file.headers['cache-control'], 'no-store');
  assert.equal((await app.inject({ method: 'GET', url: r.body[0].file, headers: { authorization: `Bearer ${sup}` } })).statusCode, 403);
  assert.equal((await app.inject({ method: 'GET', url: r.body[0].file })).statusCode, 401);
  assert.ok((await call('GET', '/staff/audit', adm)).body.some((x: any) => x.action === 'Prüfunterlagen angesehen' && x.target === uid));

  // Kunden-Ausweisfotos werden ebenfalls als Prüfunterlage gespeichert
  r = await call('POST', '/auth/register', undefined, { role: 'customer', email: 'ausweis@test.de', password: PW, acceptTerms: true, firstName: 'Ida', lastName: 'Ausweis', phone: '0151 9998887' });
  const ct = r.body.token, cid = r.body.user.id; const p = await upload(ct);
  assert.equal((await call('POST', '/me/identity', ct, { photoIds: [p.id] })).status, 200);
  assert.equal((await app.inject({ method: 'GET', url: path(p.url) })).statusCode, 404);
  assert.equal((await call('GET', `/staff/users/${cid}/documents`, adm)).body[0].kind, 'id_front');
  assert.equal((await call('POST', '/me/identity', ct, { photoIds: ['fremd'] })).status, 400);
});

test('Admin-Endpunkte sind ohne Anmeldung zu, sobald nicht ausdrücklich geöffnet', async () => {
  const { config } = await import('../src/config.ts');
  const open = config.devOpenAdmin;
  try {
    config.devOpenAdmin = false;
    assert.equal((await call('GET', '/admin/sms')).status, 401);
    assert.equal((await call('GET', '/admin/sms', 'KEY')).status, 200);
  } finally { config.devOpenAdmin = open; }
});

test('Selfie-Prüfung: Warteschlange, Ablehnen mit Grund, Freigeben, nur ab Administration', async () => {
  createStaff({ email: 'admin3@bringmove.de', password: PW, firstName: 'Ad', lastName: 'Min', role: 'admin' });
  createStaff({ email: 'sup3@bringmove.de', password: PW, firstName: 'Su', lastName: 'P', role: 'support' });
  const adm = await login('admin3@bringmove.de'), sup = await login('sup3@bringmove.de');
  let r = await call('POST', '/auth/register', undefined, { role: 'driver', email: 'selfie@test.de', password: PW, acceptTerms: true, firstName: 'Sel', lastName: 'Fie', phone: '0151 3334445' });
  const t = r.body.token, uid = r.body.user.id;
  r = await call('POST', '/driver/selfie', t, { photoId: (await upload(t)).id });
  assert.equal(r.body.driver.selfieStatus, 'checking');
  assert.equal((await call('GET', '/staff/overview', adm)).body.selfies.pending, 1);
  r = await call('GET', '/staff/verifications', adm);
  assert.equal(r.body.selfies[0].id, uid); assert.ok(r.body.selfies[0].submittedAt);
  assert.equal((await call('POST', `/staff/drivers/${uid}/selfie-ok`, sup)).status, 403);
  assert.equal((await call('POST', `/staff/drivers/${uid}/selfie-reject`, adm, { reason: 'zu' })).status, 400);
  assert.equal((await call('POST', `/staff/drivers/${uid}/selfie-reject`, adm, { reason: 'Gesicht nicht erkennbar.' })).status, 200);
  assert.equal(one('SELECT selfie_status FROM drivers WHERE user_id = ?', uid)!.selfie_status, 'due');
  assert.equal((await call('POST', `/staff/drivers/${uid}/selfie-ok`, adm)).status, 409, 'nichts mehr zu prüfen');
  await call('POST', '/driver/selfie', t, { photoId: (await upload(t)).id });
  assert.equal((await call('POST', `/staff/drivers/${uid}/selfie-ok`, adm)).status, 200);
  assert.equal(one('SELECT selfie_status FROM drivers WHERE user_id = ?', uid)!.selfie_status, 'ok');
  assert.equal((await call('GET', '/staff/verifications', adm)).body.selfies.length, 0);
  const audit = (await call('GET', '/staff/audit', adm)).body;
  assert.ok(audit.some((a: any) => a.action === 'Fahrer: selfie-reject' && a.detail === 'Gesicht nicht erkennbar.'));
  assert.ok(audit.some((a: any) => a.action === 'Fahrer: selfie-ok' && a.target === uid));
});

test('Konsole: eigenes Passwort ändern beendet andere Sitzungen', async () => {
  createStaff({ email: 'pw@bringmove.de', password: PW, firstName: 'Paula', lastName: 'Passwort', role: 'owner' });
  const a = await login('pw@bringmove.de'), b = await login('pw@bringmove.de');
  const NEU = 'Ganz!Neues2Passwort';
  assert.equal((await call('POST', '/staff/me/password', a, { current: 'falsch', password: NEU })).status, 400);
  assert.equal((await call('POST', '/staff/me/password', a, { current: PW, password: 'kurz' })).status, 400);
  assert.equal((await call('POST', '/staff/me/password', a, { current: PW, password: PW })).status, 400);
  assert.equal((await call('POST', '/staff/me/password', 'KEY', { current: PW, password: NEU })).status, 400);
  assert.equal((await call('POST', '/staff/me/password', a, { current: PW, password: NEU })).status, 200);
  assert.equal((await call('GET', '/staff/me', a)).status, 200);
  assert.equal((await call('GET', '/staff/me', b)).status, 401);
  assert.equal((await call('POST', '/staff/login', undefined, { email: 'pw@bringmove.de', password: PW })).status, 401);
  assert.equal((await call('POST', '/staff/login', undefined, { email: 'pw@bringmove.de', password: NEU })).status, 200);
});

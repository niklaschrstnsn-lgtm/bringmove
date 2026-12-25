/* Fotoschutz Priorität 1 (docs/FOTOSCHUTZ_ANALYSE.md): Prüfunterlagen privat ab dem ersten Moment,
 * verwaiste Prüffotos nach 24 h löschen, Löschung bei Kontolöschung, Zugriff nur ab Administration.
 * Nur Testdaten in Temp-Ordnern – keine echten Fotos. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
const UP = process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
const PRIV = `${UP}-private`;
process.env.AUTO_APPROVE_DRIVERS = 'true';
const { buildApp } = await import('../src/app.ts');
const { one, all, run, id, now } = await import('../src/db.ts');
const { cleanupOrphanDocuments, addDocument } = await import('../src/documents.ts');
const { createStaff } = await import('../src/staff.ts');
const { assertPrivateDirSafe } = await import('../src/files.ts');
const { config } = await import('../src/config.ts');
const { jobStatus } = await import('../src/jobs.ts');
const app = await buildApp();

const PW = 'Sicher!Passwort1';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
const call = async (method: string, url: string, token?: string, payload?: any) => {
  const r = await app.inject({ method: method as any, url: '/api' + url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.statusCode, body: r.body ? r.json() : null };
};
async function upload(token: string, doc: boolean) {
  const boundary = 'xx' + Math.random();
  const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), JPEG, Buffer.from(`\r\n--${boundary}--\r\n`)]);
  const res = await app.inject({ method: 'POST', url: '/api/uploads' + (doc ? '?purpose=document' : ''), payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  assert.equal(res.statusCode, 200, res.body);
  const r = res.json() as { id: string; url: string | null };
  return { ...r, file: one('SELECT file FROM uploads WHERE id = ?', r.id)!.file as string };
}
const bare = (file: string) => file.replace(/^private\//, '');
/** ohne Anmeldung über alle bekannten Umwege abrufen – nichts darf 200 liefern */
async function publicStatuses(file: string) {
  const n = bare(file);
  const urls = [`/uploads/${n}`, `/uploads/${n}?x=1`, `/uploads/./${n}`, `/uploads/x/../${n}`, `/uploads/%${n.charCodeAt(0).toString(16)}${n.slice(1)}`,
    `/UPLOADS/${n}`, `/uploads/private/${n}`, `/uploads/../${UP.split('/').pop()}-private/${n}`, `/uploads/..%2f${UP.split('/').pop()}-private%2f${n}`,
    `/${UP.split('/').pop()}-private/${n}`];
  const out: number[] = [];
  for (const url of urls) { out.push((await app.inject({ url })).statusCode); out.push((await app.inject({ method: 'HEAD', url })).statusCode); }
  return out;
}
/** Altbestand nachstellen: Foto, das VOR dem Fotoschutz hochgeladen wurde (öffentlicher Ordner, ohne Kennzeichen),
 * optional als Prüfunterlage eingereicht. Liefert, was unverändert bleiben muss. */
function legacy(uid: string, kind: string | null) {
  const name = randomBytes(16).toString('hex') + '.jpg', upId = id('up'), bytes = randomBytes(64);
  writeFileSync(join(UP, name), bytes);
  run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', upId, uid, name, 'image/jpeg', now() - 30 * 86400_000);
  if (kind) run('INSERT INTO driver_documents (user_id, upload_id, kind, created_at) VALUES (?,?,?,?)', uid, upId, kind, now() - 30 * 86400_000);
  return { id: upId, name, bytes, kind };
}
/** Altbestand ist unangetastet: Eintrag, Speicherort, Inhalt, Zuordnung – nichts in den privaten Ordner kopiert */
function assertUntouched(l: ReturnType<typeof legacy>) {
  assert.equal(one('SELECT file FROM uploads WHERE id = ?', l.id)?.file, l.name, 'Eintrag unverändert');
  assert.deepEqual(readFileSync(join(UP, l.name)), l.bytes, 'Datei unverändert am alten Ort');
  assert.equal(existsSync(join(PRIV, l.name)), false, 'nicht in den privaten Ordner verschoben/kopiert');
  if (l.kind) assert.ok(one('SELECT 1 FROM driver_documents WHERE upload_id = ? AND kind = ?', l.id, l.kind), 'Zuordnung bleibt');
}
let seq = 0;
async function driver() {
  seq++;
  const r = await call('POST', '/auth/register', undefined, { role: 'driver', email: `fahrer${seq}@example.org`, password: PW, acceptTerms: true, firstName: 'Test', lastName: `Fahrer ${String.fromCharCode(64 + seq)}`, phone: `0151 5500${String(seq).padStart(4, '0')}` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { token: r.body.token as string, uid: r.body.user.id as string };
}
const onboarding = (t: string, ids: { id1: string; id2: string; selfie: string; lic1: string; lic2: string; trade: string }) => call('POST', '/driver/onboarding', t, {
  firstName: 'Test', lastName: 'Fahrer', birthDate: '01.01.1990', vehicleType: 'Kombi', vehiclePlate: 'XX-T 1',
  idPhotoIds: [ids.id1, ids.id2], licensePhotoIds: [ids.lic1, ids.lic2], selfiePhotoId: ids.selfie, trade: 'registered', tradePhotoId: ids.trade, insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true });

test('NEU: Prüffoto ist ab dem ersten Moment privat – ohne Link, nicht im öffentlichen Ordner, auf keinem Umweg abrufbar', async () => {
  const d = await driver();
  const up = await upload(d.token, true);
  assert.equal(up.url, null, 'kein öffentlicher Link');
  assert.ok(up.file.startsWith('private/'));
  assert.equal(existsSync(join(UP, bare(up.file))), false, 'nicht im öffentlichen Ordner');
  assert.equal(existsSync(join(PRIV, bare(up.file))), true, 'im privaten Ordner');
  for (const s of await publicStatuses(up.file)) assert.notEqual(s, 200);

  // normales Foto bleibt öffentlich (Artikel, Übergabe …)
  const pub = await upload(d.token, false);
  assert.ok(pub.url?.endsWith('/uploads/' + pub.file));
  assert.equal((await app.inject({ url: '/uploads/' + pub.file })).statusCode, 200);
});

test('NEU: Anmeldung mit neuen Prüffotos – alle privat, ohne Link, nirgends abrufbar', async () => {
  const d = await driver();
  const ups = { id1: (await upload(d.token, true)).id, id2: (await upload(d.token, true)).id, selfie: (await upload(d.token, true)).id, lic1: (await upload(d.token, true)).id, lic2: (await upload(d.token, true)).id, trade: (await upload(d.token, true)).id };
  const r = await onboarding(d.token, ups);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const docs = all('SELECT d.kind, u.file FROM driver_documents d JOIN uploads u ON u.id = d.upload_id WHERE d.user_id = ?', d.uid);
  assert.equal(docs.length, 6);
  assert.ok(docs.every(x => x.file.startsWith('private/') && existsSync(join(PRIV, bare(x.file))) && !existsSync(join(UP, bare(x.file)))), 'alle Unterlagen nur im privaten Ordner');
  for (const x of docs) for (const st of await publicStatuses(x.file)) assert.notEqual(st, 200);
  // Antworten der App enthalten keine Links auf Prüfunterlagen
  assert.doesNotMatch(JSON.stringify((await call('GET', '/me', d.token)).body), /private\//);
  assert.doesNotMatch(JSON.stringify((await call('GET', '/me/export', d.token)).body), /private\/|\/uploads\//);
});

test('ALTBESTAND: vor dem Fotoschutz aufgenommenes Foto wird beim Einreichen nicht verschoben – bleibt am alten Ort, gesperrt wie bisher', async () => {
  const d = await driver();
  const before = legacy(d.uid, null); // z. B. Ausweis vor dem Deploy fotografiert, Anmeldung erst danach abgeschickt
  assert.equal((await app.inject({ url: '/uploads/' + before.name })).statusCode, 200, 'vor dem Einreichen öffentlich (bisheriges Verhalten)');
  const ups = { id1: before.id, id2: (await upload(d.token, true)).id, selfie: (await upload(d.token, true)).id, lic1: (await upload(d.token, true)).id, lic2: (await upload(d.token, true)).id, trade: (await upload(d.token, true)).id };
  assert.equal((await onboarding(d.token, ups)).status, 200);
  assertUntouched({ ...before, kind: 'id_front' });
  for (const st of await publicStatuses(before.name)) assert.notEqual(st, 200, 'nach dem Einreichen gesperrt (bisherige Sperre)');
  // ältere App-Version nach dem Deploy (ohne Kennzeichen): ebenfalls nicht verschoben, nach dem Einreichen gesperrt
  const oldApp = await upload(d.token, false);
  assert.equal((await call('POST', '/driver/selfie', d.token, { photoId: oldApp.id })).status, 200);
  assert.equal(one('SELECT file FROM uploads WHERE id = ?', oldApp.id)!.file, oldApp.file);
  assert.ok(existsSync(join(UP, oldApp.file)));
  assert.equal((await app.inject({ url: '/uploads/' + oldApp.file })).statusCode, 404);
});

test('NEU + ALTBESTAND: Zugriff nur ab Administration; Altbestand im öffentlichen Ordner bleibt gesperrt und unverändert', async () => {
  const d = await driver();
  // Altbestand nachstellen: vor dem Update eingereichte Unterlage im öffentlichen Ordner
  const legacyName = 'a'.repeat(32) + '.jpg', legacyId = id('up');
  writeFileSync(join(UP, legacyName), JPEG);
  run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', legacyId, d.uid, legacyName, 'image/jpeg', now());
  run('INSERT INTO driver_documents (user_id, upload_id, kind, created_at) VALUES (?,?,?,?)', d.uid, legacyId, 'id_front', now());
  const fresh = await upload(d.token, true);
  addDocument(d.uid, fresh.id, 'selfie');
  addDocument(d.uid, legacyId, 'id_front'); // erneut zugeordnet: Altbestand wird NICHT verschoben
  assert.equal(one('SELECT file FROM uploads WHERE id = ?', legacyId)!.file, legacyName, 'Altbestand unverändert');
  assert.ok(existsSync(join(UP, legacyName)), 'Altbestand liegt weiter am alten Ort');
  assert.equal(existsSync(join(PRIV, legacyName)), false);
  for (const s of await publicStatuses(legacyName)) assert.notEqual(s, 200);

  for (const [i, role] of (['owner', 'admin', 'support', 'viewer'] as const).entries())
    createStaff({ email: `team${i}@example.org`, password: PW, firstName: 'Team', lastName: role, role });
  const login = async (i: number) => (await call('POST', '/staff/login', undefined, { email: `team${i}@example.org`, password: PW })).body.token as string;
  const [owner, admin, support, viewer] = [await login(0), await login(1), await login(2), await login(3)];
  const customer = (await call('POST', '/auth/register', undefined, { role: 'customer', email: 'kunde-foto@example.org', password: PW, acceptTerms: true, firstName: 'Kim', lastName: 'Kunde' })).body.token as string;

  for (const upid of [fresh.id, legacyId]) {
    const get = (t?: string) => app.inject({ url: `/api/staff/files/${upid}`, headers: t ? { authorization: `Bearer ${t}` } : {} });
    assert.equal((await get()).statusCode, 401, 'ohne Anmeldung');
    assert.equal((await get(d.token)).statusCode, 403, 'Fahrer selbst');
    assert.equal((await get(customer)).statusCode, 403, 'Kunde');
    assert.equal((await get(support)).statusCode, 403, 'Support');
    assert.equal((await get(viewer)).statusCode, 403, 'Nur lesen');
    for (const t of [admin, owner]) {
      const r = await get(t);
      assert.equal(r.statusCode, 200); assert.equal(r.headers['cache-control'], 'no-store'); assert.deepEqual(r.rawPayload, JPEG);
    }
  }
  const list = await call('GET', `/staff/users/${d.uid}/documents`, admin);
  assert.equal(list.status, 200);
  assert.ok(list.body.every((x: any) => x.file.startsWith('/api/staff/files/')));
  assert.equal((await call('GET', `/staff/users/${d.uid}/documents`, support)).status, 403);
  assert.ok(one(`SELECT 1 FROM audit_log WHERE action = 'Prüfunterlagen angesehen' AND target = ?`, d.uid), 'Abruf im Audit');
});

test('NEU + ALTBESTAND: nur neue verwaiste Prüffotos werden nach 24 Stunden gelöscht – Altbestand, eingereichte, öffentliche und junge Fotos bleiben', async () => {
  const d = await driver();
  const orphan = await upload(d.token, true), young = await upload(d.token, true), linked = await upload(d.token, true), pub = await upload(d.token, false);
  addDocument(d.uid, linked.id, 'selfie');
  // Altbestand: alte, nie eingereichte und alte eingereichte Fotos – beide älter als 24 h
  const oldOrphan = legacy(d.uid, null), oldDoc = legacy(d.uid, 'id_back');
  for (const u of [orphan, linked, pub]) run('UPDATE uploads SET created_at = ? WHERE id = ?', now() - 25 * 3600_000, u.id);
  const before = (one(`SELECT COUNT(*) n FROM uploads`)!.n as number);
  const r = cleanupOrphanDocuments();
  assert.ok(r.deleted >= 1);
  assert.equal(one('SELECT 1 FROM uploads WHERE id = ?', orphan.id), undefined);
  assert.equal(existsSync(join(PRIV, bare(orphan.file))), false, 'Datei gelöscht');
  for (const keep of [young, linked]) { assert.ok(one('SELECT 1 FROM uploads WHERE id = ?', keep.id)); assert.ok(existsSync(join(PRIV, bare(keep.file)))); }
  assert.ok(existsSync(join(UP, pub.file)), 'öffentliches Foto bleibt');
  assert.ok((one(`SELECT COUNT(*) n FROM uploads`)!.n as number) < before);
  cleanupOrphanDocuments(now() + 365 * 86400_000); // auch ein Jahr später
  assertUntouched(oldOrphan); assertUntouched(oldDoc);
  // zweckentfremdet (z. B. als Inserats-Foto verknüpft): kein Fehler, bleibt stehen
  const used = await upload(d.token, true);
  run('UPDATE uploads SET created_at = ? WHERE id = ?', now() - 25 * 3600_000, used.id);
  run(`INSERT INTO items (id, seller_id, title, category, condition, price_cents, price_type, zip, size, status, created_at, updated_at) VALUES ('it_fk', ?, 'Test', 'Möbel', 'gut', 100, 'fixed', '64283', 'M', 'active', ?, ?)`, d.uid, now(), now());
  run('INSERT INTO item_images (item_id, upload_id, position) VALUES (?,?,0)', 'it_fk', used.id);
  assert.doesNotThrow(() => cleanupOrphanDocuments());
  assert.ok(one('SELECT 1 FROM uploads WHERE id = ?', used.id)); assert.ok(existsSync(join(PRIV, bare(used.file))));
  assert.ok(jobStatus().some((j: any) => j.name === 'documents.orphans'), 'Hintergrundaufgabe angemeldet');
});

test('NEU + ALTBESTAND: Kontolöschung löscht nur neue Prüfunterlagen – Altbestand bleibt unangetastet und in der Konsole sichtbar', async () => {
  const d = await driver();
  const ups = { id1: (await upload(d.token, true)).id, id2: (await upload(d.token, true)).id, selfie: (await upload(d.token, true)).id, lic1: (await upload(d.token, true)).id, lic2: (await upload(d.token, true)).id, trade: (await upload(d.token, true)).id };
  assert.equal((await onboarding(d.token, ups)).status, 200);
  const newFiles = all('SELECT u.file FROM driver_documents dd JOIN uploads u ON u.id = dd.upload_id WHERE dd.user_id = ?', d.uid).map(x => x.file as string);
  assert.equal(newFiles.length, 6);
  const pending = await upload(d.token, true); // neu aufgenommen, nie eingereicht
  const oldDoc = legacy(d.uid, 'selfie'), oldOrphan = legacy(d.uid, null); // Altbestand
  const pub = await upload(d.token, false); // z. B. Artikelfoto

  const r = await call('DELETE', '/me', d.token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  // neu: alles weg
  assert.equal(one(`SELECT COUNT(*) n FROM uploads WHERE user_id = ? AND file LIKE 'private/%'`, d.uid)!.n, 0);
  for (const f of [...newFiles, pending.file]) assert.equal(existsSync(join(PRIV, bare(f))), false, f);
  // Altbestand: unangetastet
  assertUntouched(oldDoc); assertUntouched(oldOrphan);
  assert.deepEqual(all('SELECT kind FROM driver_documents WHERE user_id = ?', d.uid).map(x => x.kind), ['selfie']);
  // andere Fotos bleiben
  assert.deepEqual(readFileSync(join(UP, pub.file)), JPEG);

  // Konsole zeigt den Altbestand weiter an (wie bisher), die neuen Unterlagen nicht mehr
  createStaff({ email: 'admin-loesch@example.org', password: PW, firstName: 'Ad', lastName: 'Min', role: 'admin' });
  const admin = (await call('POST', '/staff/login', undefined, { email: 'admin-loesch@example.org', password: PW })).body.token as string;
  const list = (await call('GET', `/staff/users/${d.uid}/documents`, admin)).body;
  assert.equal(list.length, 1);
  const f = await app.inject({ url: list[0].file, headers: { authorization: `Bearer ${admin}` } });
  assert.equal(f.statusCode, 200); assert.deepEqual(f.rawPayload, oldDoc.bytes);
  for (const st of await publicStatuses(oldDoc.name)) assert.notEqual(st, 200);
});

test('Startprüfung: privater Ordner darf nie im öffentlichen liegen', () => {
  const saved = config.privateDir;
  try {
    for (const bad of [UP, join(UP, 'private'), join(UP, '..')]) {
      config.privateDir = bad;
      assert.throws(() => assertPrivateDirSafe(), /PRIVATE_DIR/, bad);
    }
    config.privateDir = PRIV; assert.doesNotThrow(() => assertPrivateDirSafe());
  } finally { config.privateDir = saved; }
});

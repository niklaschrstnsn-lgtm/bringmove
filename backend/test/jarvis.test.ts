/* Jarvis (persönlicher Sprachassistent in der Konsole): Gesprächs-Zugang nur mit Statistik-Recht, eigene Sicherheits-Header */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'bm-up-'));
process.env.ELEVENLABS_API_KEY = '';
const { buildApp } = await import('../src/app.ts');
const { createStaff } = await import('../src/staff.ts');
const { config } = await import('../src/config.ts');
const app = await buildApp();
const PW = 'Sicher!Passwort1';
const login = async (email: string) => (await app.inject({ method: 'POST', url: '/api/staff/login', payload: { email, password: PW } })).json().token as string;
createStaff({ email: 'chef@test.de', password: PW, firstName: 'Che', lastName: 'F', role: 'owner' });
createStaff({ email: 'leser@test.de', password: PW, firstName: 'Le', lastName: 'Ser', role: 'viewer' });

test('Jarvis: Agent nur für Inhaber/Administration, Aufruf wird protokolliert', async () => {
  const get = (token?: string) => app.inject({ method: 'GET', url: '/api/staff/jarvis/session', headers: token ? { authorization: `Bearer ${token}` } : {} });
  assert.equal((await get()).statusCode, 401);
  assert.equal((await get(await login('leser@test.de'))).statusCode, 403);
  const owner = await login('chef@test.de');
  const r = await get(owner);
  assert.equal(r.statusCode, 200);
  assert.equal(r.json().agentId, config.jarvisAgentId);
  assert.equal(r.json().signedUrl, undefined);
  const audit = (await app.inject({ method: 'GET', url: '/api/staff/audit', headers: { authorization: `Bearer ${owner}` } })).json();
  const rows = Array.isArray(audit) ? audit : audit.rows ?? audit.items ?? [];
  assert.ok(JSON.stringify(rows).includes('Jarvis-Gespräch gestartet'));
});

test('Jarvis-Seite: Mikrofon und ElevenLabs erlaubt, übrige Konsole bleibt ohne Mikrofon', async () => {
  const j = await app.inject({ method: 'GET', url: '/console/jarvis.html' });
  assert.equal(j.statusCode, 200);
  assert.match(String(j.headers['permissions-policy']), /microphone=\(self\)/);
  assert.match(String(j.headers['content-security-policy']), /wss:\/\/api\.elevenlabs\.io/);
  assert.equal(j.headers['cache-control'], 'no-store');
  // Audio-Bausteine kommen von uns selbst (kein blob:/data: in script-src); nur WebAssembly für den Umrechner
  const csp = String(j.headers['content-security-policy']);
  assert.match(csp, /script-src 'self' 'wasm-unsafe-eval';/);
  assert.doesNotMatch(csp, /script-src[^;]*(blob:|data:|'unsafe-eval')/);
  for (const f of ['rawAudioProcessor.js', 'audioConcatProcessor.js', 'libsamplerate.worklet.js']) {
    const w = await app.inject({ method: 'GET', url: '/console/jarvis-worklets/' + f });
    assert.equal(w.statusCode, 200, f); assert.match(String(w.headers['content-type']), /javascript/);
  }
  const c = await app.inject({ method: 'GET', url: '/console/' });
  assert.match(String(c.headers['permissions-policy']), /microphone=\(\)/);
  assert.doesNotMatch(String(c.headers['content-security-policy']), /elevenlabs|wasm/);
});

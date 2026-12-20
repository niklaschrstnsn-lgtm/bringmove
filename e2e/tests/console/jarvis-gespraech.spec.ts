/* Jarvis: Gespräch wirklich starten – Test-Mikrofon, ElevenLabs-Verbindung durch eine Attrappe ersetzt.
   Prüft vor allem, dass die Audio-Bausteine (Worklets) unter der strengen CSP der Seite laden (Fehler vom 19.12.2026 auf dem Handy). */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
test.use({ permissions: ['microphone'], launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] } });

test('Inhaber ruft Jarvis: Verbindung steht, Begrüßung kommt an, Audio lädt ohne CSP-Fehler', async ({ page }) => {
  const errors: string[] = [], csp: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Content Security Policy|worklet/i.test(m.text())) csp.push(m.text()); });
  const sent: any[] = [];
  await page.routeWebSocket(/elevenlabs\.io/, ws => {
    ws.onMessage(raw => {
      const msg = JSON.parse(String(raw));
      sent.push(msg);
      if (msg.type === 'conversation_initiation_client_data') {
        ws.send(JSON.stringify({ type: 'conversation_initiation_metadata', conversation_initiation_metadata_event: { conversation_id: 'conv_test', agent_output_audio_format: 'pcm_16000', user_input_audio_format: 'pcm_16000' } }));
        ws.send(JSON.stringify({ type: 'agent_response', agent_response_event: { agent_response: 'Guten Abend, Sir. Testbegrüßung.' } }));
      }
    });
  });

  await page.goto('/console/');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort', { exact: true }).fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await page.getByRole('link', { name: 'Jarvis', exact: true }).click();
  await expect(page.getByText('Bereit, Sir.')).toBeVisible();

  // Audio-Bausteine laden unter der CSP der Seite (auch der Umrechner für andere Abtastraten)
  const loaded = await page.evaluate(async () => {
    const ctx = new AudioContext();
    const r: Record<string, string> = {};
    for (const f of ['rawAudioProcessor.js', 'audioConcatProcessor.js', 'libsamplerate.worklet.js']) {
      try { await ctx.audioWorklet.addModule('/console/jarvis-worklets/' + f); r[f] = 'ok'; } catch (e) { r[f] = String(e); }
    }
    return r;
  });
  expect(loaded).toEqual({ 'rawAudioProcessor.js': 'ok', 'audioConcatProcessor.js': 'ok', 'libsamplerate.worklet.js': 'ok' });

  await page.getByRole('button', { name: 'Jarvis rufen' }).click();
  await expect(page.getByRole('button', { name: 'Beenden' })).toBeVisible();
  await expect(page.getByText('Testbegrüßung')).toBeVisible();
  await expect(page.getByText(/nicht erreichbar/)).toHaveCount(0);
  // Live-Lage ging als Variable mit
  const init = sent.find(m => m.type === 'conversation_initiation_client_data');
  expect(init.dynamic_variables.lage).toContain('heute');
  expect(init.dynamic_variables.lage_kurz).toBeTruthy();

  await page.getByRole('button', { name: 'Beenden' }).click();
  await expect(page.getByRole('button', { name: 'Jarvis rufen' })).toBeVisible();
  expect(errors).toEqual([]);
  expect(csp).toEqual([]);
});

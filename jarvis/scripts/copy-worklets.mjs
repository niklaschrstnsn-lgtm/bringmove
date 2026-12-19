// Audio-Worklets der ElevenLabs-Verbindung selbst ausliefern (die strenge CSP der Konsole erlaubt kein blob:/data: in script-src).
// Ziel: backend/console/jarvis-worklets/ – Dateien immer aus den installierten Paketen kopieren, nie von Hand ändern.
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const out = root + '../backend/console/jarvis-worklets/';
mkdirSync(out, { recursive: true });
for (const [from, to] of [
  ['node_modules/@elevenlabs/client/worklets/rawAudioProcessor.js', 'rawAudioProcessor.js'],
  ['node_modules/@elevenlabs/client/worklets/audioConcatProcessor.js', 'audioConcatProcessor.js'],
  ['node_modules/@alexanderolsen/libsamplerate-js/dist/libsamplerate.worklet.js', 'libsamplerate.worklet.js'],
]) copyFileSync(root + from, out + to);
console.log('Worklets kopiert nach', out);

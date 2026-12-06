// Baut die Browser-Demo vor den Tests (überspringen mit E2E_SKIP_BUILD=1, z. B. wenn demo/dist schon aktuell ist)
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export default function globalSetup() {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  if (process.env.E2E_SKIP_BUILD && existsSync(root + 'demo/dist/index.html')) return;
  console.log('› Baue Browser-Demo (node demo/build.mjs) …');
  execSync('node demo/build.mjs', { cwd: root, stdio: 'inherit' });
}

// Baut das Browser-Backend für die Demo: node demo/build.mjs <ausgabe.js>
import { build } from 'esbuild';
const s = p => new URL(p, import.meta.url).pathname;
await build({
  entryPoints: [s('./entry.ts')], bundle: true, format: 'iife', platform: 'browser', target: 'es2020', minify: process.env.DEBUG ? false : true,
  outfile: process.argv[2] ?? 'dist/demo-api.js', logLevel: 'warning', charset: 'ascii', loader: { '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl', '.woff2': 'dataurl' }, define: { 'import.meta.url': '""' },
  alias: {
    'node:sqlite': s('./shims/sqlite.ts'), 'node:crypto': s('./shims/crypto.ts'), crypto: s('./shims/crypto.ts'),
    'node:fs': s('./shims/fs.ts'), fs: s('./shims/fs.ts'), 'node:path': s('./shims/fs.ts'), path: s('./shims/fs.ts'),
    'node:url': s('./shims/fs.ts'), 'node:stream/promises': s('./shims/fs.ts'),
    fastify: s('./shims/fastify.ts'), buffer: s('./shims/buffer.ts'), '@fastify/cors': s('./shims/plugin.ts'), '@fastify/multipart': s('./shims/plugin.ts'), '@fastify/static': s('./shims/plugin.ts'),
  },
});

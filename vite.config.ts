import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const SHORT_SHA_LENGTH = 7;
const RADIX_BASE36 = 36;
const SERVICE_WORKER_FILE = 'sw.js';
const BUILD_ID_PLACEHOLDER = '__BUILD_ID__';

/** Commit SHA in CI, a timestamp locally. Changes on every deploy. */
const BUILD_ID = process.env.GITHUB_SHA?.slice(0, SHORT_SHA_LENGTH) ?? Date.now().toString(RADIX_BASE36);

/**
 * Stamps the build ID into the service worker so each deploy produces a byte-different
 * file, which is how browsers detect that an installed app has an update.
 */
function stampServiceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'stamp-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    async closeBundle() {
      const file = resolve(outDir, SERVICE_WORKER_FILE);
      const source = await readFile(file, 'utf8');
      await writeFile(file, source.replaceAll(BUILD_ID_PLACEHOLDER, BUILD_ID));
    },
  };
}

// Relative base so the build works under any GitHub Pages repo path.
export default defineConfig({
  base: './',
  plugins: [react(), stampServiceWorker()],
  worker: { format: 'es' },
  define: { __APP_VERSION__: JSON.stringify(BUILD_ID) },
});

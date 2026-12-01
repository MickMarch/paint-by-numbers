import { cp, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const SHORT_SHA_LENGTH = 7;
const RADIX_BASE36 = 36;
const SERVICE_WORKER_FILE = 'sw.js';
const MANIFEST_FILE = 'manifest.webmanifest';
const ICONS_DIR = 'icons';
const PLACEHOLDERS = {
  buildId: '__BUILD_ID__',
  cachePrefix: '__CACHE_PREFIX__',
  excludedSubpaths: '__EXCLUDED_SUBPATHS__',
  ownsLegacyCaches: '__OWNS_LEGACY_CACHES__',
  appName: '__APP_NAME__',
  appShortName: '__APP_SHORT_NAME__',
  themeColor: '__THEME_COLOR__',
} as const;

type ChannelName = 'prod' | 'dev';

interface ChannelConfig {
  appName: string;
  appShortName: string;
  themeColor: string;
  /** Cache names start with this, so each channel only ever deletes its own caches. No prefix may start another. */
  cachePrefix: string;
  /** Cleans up caches from builds that predate channel prefixes. */
  ownsLegacyCaches: boolean;
  /** Paths below this build's scope that belong to another channel's service worker. */
  excludedSubpaths: string[];
  /** Replaces the default icons when set. */
  iconsDir?: string;
}

/** Prod serves the site root; dev is deployed into the `dev/` folder of the same Pages site. */
const CHANNELS: Record<ChannelName, ChannelConfig> = {
  prod: {
    appName: 'Paint by Numbers',
    appShortName: 'Paint',
    themeColor: '#4f46e5',
    cachePrefix: 'pbn-prod-',
    ownsLegacyCaches: true,
    excludedSubpaths: ['dev/'],
  },
  dev: {
    appName: 'Paint by Numbers Dev',
    appShortName: 'Paint Dev',
    themeColor: '#d97706',
    cachePrefix: 'pbn-dev-',
    ownsLegacyCaches: false,
    excludedSubpaths: [],
    iconsDir: 'channels/dev/icons',
  },
};

const CHANNEL_NAME: ChannelName = process.env.APP_CHANNEL === 'dev' ? 'dev' : 'prod';
const CHANNEL = CHANNELS[CHANNEL_NAME];

/** Explicit BUILD_ID in CI (each branch's own commit), a timestamp locally. Changes on every deploy. */
const BUILD_ID =
  process.env.BUILD_ID?.slice(0, SHORT_SHA_LENGTH) ||
  process.env.GITHUB_SHA?.slice(0, SHORT_SHA_LENGTH) ||
  Date.now().toString(RADIX_BASE36);

function fillPlaceholders(source: string): string {
  return source
    .replaceAll(PLACEHOLDERS.buildId, BUILD_ID)
    .replaceAll(PLACEHOLDERS.cachePrefix, CHANNEL.cachePrefix)
    .replaceAll(PLACEHOLDERS.excludedSubpaths, JSON.stringify(CHANNEL.excludedSubpaths))
    .replaceAll(PLACEHOLDERS.ownsLegacyCaches, String(CHANNEL.ownsLegacyCaches))
    .replaceAll(PLACEHOLDERS.appName, CHANNEL.appName)
    .replaceAll(PLACEHOLDERS.appShortName, CHANNEL.appShortName)
    .replaceAll(PLACEHOLDERS.themeColor, CHANNEL.themeColor);
}

/**
 * Stamps build and channel values into the service worker and manifest. A new build ID makes
 * the service worker byte-different, which is how installed apps detect an update.
 */
function stampChannel(): Plugin {
  let outDir = 'dist';
  return {
    name: 'stamp-channel',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    transformIndexHtml: fillPlaceholders,
    async closeBundle() {
      if (CHANNEL.iconsDir) await cp(CHANNEL.iconsDir, resolve(outDir, ICONS_DIR), { recursive: true });
      for (const file of [SERVICE_WORKER_FILE, MANIFEST_FILE]) {
        const path = resolve(outDir, file);
        await writeFile(path, fillPlaceholders(await readFile(path, 'utf8')));
      }
    },
  };
}

// Relative base so the build works under any GitHub Pages repo path, including the dev folder.
export default defineConfig({
  base: './',
  plugins: [react(), stampChannel()],
  worker: { format: 'es' },
  define: {
    __APP_VERSION__: JSON.stringify(BUILD_ID),
    __APP_CHANNEL__: JSON.stringify(CHANNEL_NAME),
  },
});

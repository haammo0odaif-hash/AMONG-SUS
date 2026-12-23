import { readFileSync } from 'node:fs';
import tailwind from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

/** Tells the service worker which files this version of the game is made of. */
const serviceWorker: Plugin = {
  name: 'service-worker',
  generateBundle(_, bundle) {
    const files = Object.keys(bundle).filter((file) => file.startsWith('assets/')).map((file) => `/${file}`);
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: readFileSync('client/sw.js', 'utf8').replace(/\[\/\*.*?\*\/\]/, JSON.stringify(files)) });
  },
};

export default defineConfig({
  root: 'client',
  publicDir: '../public',
  plugins: [tailwind(), serviceWorker],
  build: { outDir: '../dist', emptyOutDir: true, target: 'safari16.4', chunkSizeWarningLimit: 2000 },
});

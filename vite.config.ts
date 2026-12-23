import tailwind from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'client',
  publicDir: '../public',
  plugins: [tailwind()],
  build: { outDir: '../dist', emptyOutDir: true, target: 'safari16.4', chunkSizeWarningLimit: 2000 },
});

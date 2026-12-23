import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { rename } from 'node:fs/promises';

/** Atlas independiente: una carpeta estática (`dist-atlas/`) que abre sin cuenta ni API en cualquier servidor. */
export default defineConfig({
  plugins: [react(), { name: 'atlas-index', closeBundle: () => rename('dist-atlas/atlas.html', 'dist-atlas/index.html') }],
  base: './',
  publicDir: false,
  build: { target: 'es2022', outDir: 'dist-atlas', emptyOutDir: true, chunkSizeWarningLimit: 1500, rollupOptions: { input: 'atlas.html' } },
});

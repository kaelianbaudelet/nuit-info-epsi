import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const apiTarget = process.env.API_URL ?? 'http://localhost:3333';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Le front consomme directement les sources TypeScript du paquet partagé.
    alias: { '@musee/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)) },
  },
  server: { port: 5173, proxy: { '/api': apiTarget } },
  preview: { port: 5173, proxy: { '/api': apiTarget } },
  // three.js pèse ~1 Mo à lui seul.
  build: { chunkSizeWarningLimit: 1600 },
});

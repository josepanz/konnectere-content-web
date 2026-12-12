import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const target = process.env['CONTENT_BFF_URL'] ?? 'http://localhost:3004';
const authTarget = process.env['AUTH_BFF_URL'] ?? 'http://localhost:3001';

/** App de desarrollo standalone: monta el módulo en un host mínimo y proxea `/api/content` y `/api/auth`. */
export default defineConfig({
  root: resolve(import.meta.dirname, 'dev'),
  plugins: [react(), tailwindcss()],
  define: { __CONTENT_WEB_VERSION__: JSON.stringify('0.0.0-dev') },
  server: {
    port: 5173,
    proxy: {
      '/api/content': { target, changeOrigin: false, xfwd: true },
      '/api/auth': { target: authTarget, changeOrigin: false, xfwd: true },
    },
  },
});

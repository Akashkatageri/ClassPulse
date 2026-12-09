import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { backendPort } from '../server/ports.js';

// Vite rewrites the proxy host to the backend so origin validation stays enabled.
const backend = 'http://127.0.0.1:' + backendPort();
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  esbuild: { jsx: 'automatic' },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/socket.io': { target: backend, ws: true, changeOrigin: true, rewriteWsOrigin: true },
      '/api': { target: backend, changeOrigin: true },
    },
  },
});

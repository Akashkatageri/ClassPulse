import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createStore } from './roomStore.js';
import { attachRealtime } from './realtime.js';
import { backendPort } from './ports.js';

const frontend = fileURLToPath(new URL('../client/dist/', import.meta.url));

// The dashboard bundle and room transport share one server and one origin in production.
export function makeServer({ store = createStore(), publicOrigin = process.env.PUBLIC_ORIGIN, tickMs } = {}) {
  const app = express();
  app.disable('x-powered-by');
  /**
   * Set response policies for the HTML shell and static assets.
   * SVG QR codes and local styles work without loading remote image or script assets.
   */
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; " +
        "connect-src 'self' ws: wss:; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'",
    });
    next();
  });
  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use(express.static(frontend, { index: false, dotfiles: 'deny' }));
  /**
   * Serve the frontend shell for direct links to supported views only.
   * A typo or unrelated API URL should return a clear HTTP error.
   */
  app.get(/^\/(?:(?:host|join|exit|pocket)\/[0-9]{4})?\/?$/, (req, res) => {
    res.sendFile('index.html', { root: frontend }, error => {
      if (error && !res.headersSent) res.status(error.status ?? 500).type('text')
        .send('Frontend bundle unavailable. Build ClassPulse before starting the production server.');
    });
  });
  app.use((req, res) => res.status(404).type('text').send('Page not found'));
  const http = createServer(app);
  const realtime = attachRealtime(http, store, { publicOrigin, tickMs });
  return { http, store, ...realtime };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = backendPort();
  const server = makeServer();
  server.http.on('error', error => {
    console.error('ClassPulse could not start', error.code ?? error.name);
    process.exitCode = 1;
  });
  server.http.listen(port, '0.0.0.0', () => process.stdout.write('ClassPulse is listening on port ' + port + '\n'));
  process.once('SIGTERM', () => { void server.close(); });
}

import { createServer } from 'vite';
import { makeServer } from '../server/index.js';
import { backendPort } from '../server/ports.js';
import viteConfig from '../client/vite.config.js';

// Use the Vite API to run both dev listeners within the same Node process.
const backend = makeServer();
await new Promise((resolve, reject) => {
  backend.http.once('error', reject);
  backend.http.listen(backendPort(), '127.0.0.1', resolve);
});
try {
  const frontend = await createServer({ ...viteConfig, configFile: false });
  await frontend.listen();
  frontend.printUrls();
  process.once('SIGINT', async () => {
    await Promise.all([frontend.close(), backend.close()]);
  });
} catch (error) {
  await backend.close();
  throw error;
}

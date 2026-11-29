import {createApp} from './server/server.mjs';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.SERVER_PORT || process.env.PORT) || 8080;
const {server} = createApp({
  dbPath: process.env.DB_PATH || resolve(ROOT, 'data/cyberforge.json'),
  staticDir: resolve(ROOT, 'dist-server'),
  cookieSecure: process.env.COOKIE_SECURE === '1' || process.env.NODE_ENV === 'production',
  trustProxy: process.env.TRUST_PROXY === '1',
  webOrigins: process.env.WEB_ORIGIN || '',
});

server.listen(port, '0.0.0.0', () => console.log(`[cyberforge] listening on port ${port}`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));

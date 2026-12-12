import { createServer as createHttpServer, type Server } from 'node:http';
import { sendJson } from '../utils/http.ts';

/**
 * Builds the API's HTTP server (no port bound until listen() is called,
 * which keeps it testable — see tests/health.test.ts).
 *
 * Current surface: a health check only. Product data is served by Supabase
 * directly to the web app; API modules land here as they are built out.
 */
export function createServer(): Server {
  return createHttpServer((req, res) => {
    if (req.url === '/health') {
      sendJson(res, 200, { status: 'ok' });
      return;
    }
    sendJson(res, 404, { error: { code: 'NOT_FOUND' } });
  });
}

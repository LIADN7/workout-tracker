import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { extname, join, normalize, resolve, sep } from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

export type StaticServer = {
  origin: string;
  /** Absolute URL of a path below the base path. */
  url: (path?: string) => string;
  /** `hanging`: connections are accepted but never answered. `failing`: every answer is a 503. */
  behaviour: 'normal' | 'hanging' | 'failing';
  /** Stops the server and drops open connections, so the origin becomes truly unreachable. */
  close: () => Promise<void>;
};

/**
 * Minimal static file server for build output, mimicking GitHub Pages: files are served below a
 * base path with a short HTTP cache lifetime. Unlike `vite preview` it can be shut down mid-test,
 * which is how the offline tests make the network genuinely unavailable (including to the
 * service worker, which Playwright's `setOffline` does not reliably cover).
 */
export async function startStaticServer(
  directory: string,
  basePath: string,
): Promise<StaticServer> {
  const root = resolve(directory);
  const sockets = new Set<Socket>();

  const server = createServer((request, response) => {
    if (result.behaviour === 'hanging') return;
    if (result.behaviour === 'failing') {
      response.writeHead(503, { 'content-type': 'text/plain' }).end('Service unavailable');
      return;
    }
    void (async () => {
      const { pathname } = new URL(request.url ?? '/', 'http://localhost');
      if (!pathname.startsWith(basePath)) {
        response.writeHead(404).end('Not found');
        return;
      }

      let relativePath = decodeURIComponent(pathname.slice(basePath.length));
      if (relativePath === '' || relativePath.endsWith('/')) relativePath += 'index.html';
      const filePath = normalize(join(root, relativePath));
      if (!filePath.startsWith(root + sep)) {
        response.writeHead(403).end('Forbidden');
        return;
      }

      try {
        const body = await readFile(filePath);
        response.writeHead(200, {
          'content-type': MIME_TYPES[extname(filePath)] ?? 'application/octet-stream',
          'cache-control': 'max-age=600',
        });
        response.end(body);
      } catch {
        response.writeHead(404).end('Not found');
      }
    })();
  });

  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });

  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  let closed = false;
  const result: StaticServer = {
    behaviour: 'normal',
    origin,
    url: (path = '') => `${origin}${basePath}${path}`,
    close: async () => {
      if (closed) return;
      closed = true;
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((done) => server.close(() => done()));
    },
  };
  return result;
}

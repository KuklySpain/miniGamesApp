// Solo desarrollo: ejecuta las funciones de /api dentro del servidor de Vite
// (en producción las ejecuta Vercel). Así `npm run dev` sirve app y servidor juntos.
import type { Plugin } from 'vite';
import type { IncomingMessage } from 'node:http';

const leer = (req: IncomingMessage) =>
  new Promise<Buffer>((resolve, reject) => {
    const partes: Buffer[] = [];
    req.on('data', (c: Buffer) => partes.push(c)).on('end', () => resolve(Buffer.concat(partes))).on('error', reject);
  });

export function apiLocal(): Plugin {
  return {
    name: 'api-local',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url ?? '';
        const m = url.match(/^\/api\/([a-z-]+)(?:\?|$)/);
        if (!m) return next();
        try {
          const mod = await server.ssrLoadModule(`/api/${m[1]}.ts`);
          const handler = mod[req.method ?? 'GET'];
          if (typeof handler !== 'function') {
            res.statusCode = 405;
            return res.end();
          }
          const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await leer(req);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
          const response: Response = await handler(new Request(`http://localhost${url}`, { method: req.method, headers, body }));
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (e) {
          server.config.logger.error(String((e as Error).stack ?? e));
          res.statusCode = 500;
          res.end(JSON.stringify({ error: 'interno' }));
        }
      });
    },
  };
}

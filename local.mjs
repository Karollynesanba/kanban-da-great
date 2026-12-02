import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import './build.mjs';
const { default: worker } = await import('./dist/server/index.js');

const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 8787);
const env = process.env;
if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY?.startsWith('sb_secret_')) {
  console.error('Defina SUPABASE_URL e SUPABASE_SECRET_KEY no arquivo .env.');
  process.exit(1);
}

const server = createServer(async (incoming, outgoing) => {
  try {
    if (incoming.headers.host !== `${host}:${port}`) {
      outgoing.writeHead(403).end();
      return;
    }
    const request = new Request(`http://${host}:${port}${incoming.url}`, {
      method: incoming.method,
      headers: incoming.headers,
      ...(incoming.method === 'GET' || incoming.method === 'HEAD'
        ? {}
        : { body: Readable.toWeb(incoming), duplex: 'half' })
    });
    const response = await worker.fetch(request, env);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    outgoing.writeHead(500).end();
  }
});
server.listen(port, host, () => console.log(`Kanban disponível em http://${host}:${port}/`));

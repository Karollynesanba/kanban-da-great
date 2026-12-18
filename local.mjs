import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { handleOperational } from './operacional/api.mjs';
const { default: worker } = await import('./dist/server/index.js');
const vercel = JSON.parse(await readFile(new URL('./vercel.json', import.meta.url), 'utf8'));
const operationalHeaders = vercel.headers.find(entry => entry.source === '/operacional/:path*').headers;
const staticHeaders = Object.fromEntries(operationalHeaders.map(({ key, value }) => [key, value]));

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
    const url = new URL(`http://${host}:${port}${incoming.url}`);
    const pathname = url.pathname;
    const isOperational = ['/', '/index.html', '/operacional', '/operacional/'].includes(pathname);
    const script = /^\/operacional\/(?:app|data|config|supabase|stage-state)\.js$/.test(pathname);
    const exportTemplate = pathname === '/operacional/export-template.html';
    if (incoming.method === 'GET' && (isOperational || script || exportTemplate)) {
      const localPath = isOperational ? './public/operacional/index.html' : './public' + pathname;
      const content = await readFile(new URL(localPath, import.meta.url)).catch(() => null);
      if (!content) return outgoing.writeHead(404).end();
      const type = script ? 'text/javascript' : 'text/html';
      outgoing.writeHead(200, { ...staticHeaders, 'Content-Type': type + '; charset=utf-8' }).end(content);
      return;
    }
    const request = new Request(url, {
      method: incoming.method,
      headers: incoming.headers,
      ...(incoming.method === 'GET' || incoming.method === 'HEAD'
        ? {}
        : { body: Readable.toWeb(incoming), duplex: 'half' })
    });
    const response = pathname === '/api/operacional'
      ? await handleOperational(request)
      : await worker.fetch(request, env);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    outgoing.writeHead(500).end();
  }
});
server.listen(port, host, () => console.log(`Kanban disponível em http://${host}:${port}/`));

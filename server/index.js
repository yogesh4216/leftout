/** Runs LeftOut on your own computer: the page from public/ and the reading in api/read.js. No packages needed. */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Readable } from 'node:stream';
import * as api from '../api/read.js';
import { readerName } from './model.js';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

async function readApi(req, res) {
  const handler = api[req.method];
  if (!handler) return res.writeHead(405).end();
  const headers = new Headers({
    'content-length': req.headers['content-length'] || '0',
    'x-forwarded-for': req.socket.remoteAddress || '',
  });
  const body = req.method === 'POST' ? Readable.toWeb(req) : undefined;
  const answer = await handler(
    new Request('http://localhost/api/read', { method: req.method, headers, body, duplex: 'half' }),
  );
  res.writeHead(answer.status, { 'Content-Type': 'application/json' }).end(await answer.text());
}

async function readFile(req, res, path) {
  const file = normalize(join(PUBLIC, decodeURIComponent(path === '/' ? '/index.html' : path)));
  const inside = file.startsWith(PUBLIC.endsWith(sep) ? PUBLIC : PUBLIC + sep);
  const found = inside && (await stat(file).catch(() => null))?.isFile();
  if (!found) return res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(res);
}

export const server = createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname === '/api/read') await readApi(req, res);
    else await readFile(req, res, pathname);
  } catch (error) {
    console.error(error.message);
    if (!res.headersSent) res.writeHead(400);
    res.end();
  }
});

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, () => {
    console.log(`LeftOut is running at http://localhost:${port}`);
    console.log(
      readerName()
        ? `New text is read by ${readerName()}.`
        : 'No AI key found, so only the three saved examples work. See .env.example.',
    );
  });
}

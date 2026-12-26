import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const root = new URL('./public', import.meta.url).pathname;
const types = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript' };
createServer(async (req, res) => {
  const path = req.url === '/' ? '/index.html' : req.url.split('?')[0];
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'text/plain' });
    res.end(body);
  } catch { res.writeHead(404); res.end('coal'); }
}).listen(process.env.PORT || 8080, () => console.log('sleigh up'));

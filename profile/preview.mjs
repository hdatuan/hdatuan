import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { at } from './io.mjs';

const port = Number(process.env.PORT ?? 4173);
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://127.0.0.1');
  try {
    let contents, type;
    if (pathname === '/') {
      const [shell, readme] = await Promise.all([
        readFile(at('profile/preview.html'), 'utf8'), readFile(at('README.md'), 'utf8')
      ]);
      contents = shell.replace('<!-- PROFILE -->', () => readme);
      type = 'text/html; charset=utf-8';
    } else if (/^\/profile\/cards\/[a-z0-9-]+\.svg$/.test(pathname)) {
      contents = await readFile(at('.' + pathname));
      type = 'image/svg+xml';
    } else {
      res.writeHead(404).end(); return;
    }
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(contents);
  } catch (error) {
    res.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
});
server.listen(port, '127.0.0.1', () => console.log(`Profile preview at http://127.0.0.1:${server.address().port}/`));

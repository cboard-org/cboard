/*
 * serve-build.js
 *
 * Serves build/ for the Playwright tests, with the SPA fallback the app's
 * routes need: a path that isn't a file gets index.html.
 *
 * Usage:
 *   npm run build
 *   node scripts/serve-build.js   # http://127.0.0.1:4173, or PORT
 */
const fs = require('fs');
const http = require('http');
const path = require('path');

const root = path.join(__dirname, '..', 'build');
const host = '127.0.0.1';
const port = Number(process.env.PORT) || 4173;

const types = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.ogv': 'video/ogg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

if (!fs.existsSync(path.join(root, 'index.html'))) {
  console.error('build/index.html not found. Run `npm run build` first.');
  process.exit(1);
}

function send(res, file) {
  res.writeHead(200, {
    'Content-Type':
      types[path.extname(file).toLowerCase()] || 'application/octet-stream'
  });
  fs.createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res);
}

http
  .createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch (e) {
      res.writeHead(400).end();
      return;
    }
    // fs throws on a null byte, which would crash the server.
    if (pathname.includes('\0')) {
      res.writeHead(400).end();
      return;
    }
    const file = path.join(root, pathname);
    if (!file.startsWith(root + path.sep)) {
      send(res, path.join(root, 'index.html'));
      return;
    }
    fs.stat(file, (err, stats) => {
      send(res, !err && stats.isFile() ? file : path.join(root, 'index.html'));
    });
  })
  .listen(port, host, () => {
    console.log(`Serving build/ at http://${host}:${port}`);
  });

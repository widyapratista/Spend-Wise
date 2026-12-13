'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/styles.css', ['styles.css', 'text/css']],
  ['/model.js', ['model.js', 'text/javascript']],
  ['/finance.js', ['finance.js', 'text/javascript']],
  ['/app.js', ['app.js', 'text/javascript']]
]);
const port = Number(process.env.SPENDWISE_PORT || 4177);
http.createServer((req, res) => {
  const entry = files.get(req.url.split('?')[0]);
  if (!entry || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404).end(); return; }
  const [name, type] = entry;
  fs.readFile(path.join(root, name), (error, content) => {
    if (error) { res.writeHead(500).end('File aplikasi tidak tersedia.'); return; }
    res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : content);
  });
}).listen(port, '127.0.0.1', () => console.log('SpendWise http://127.0.0.1:' + port));

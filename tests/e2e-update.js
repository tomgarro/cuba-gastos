// Actualización silenciosa (kit de Tom): cuando sale una versión nueva, Cuba se recarga sola sin tocar nada,
// nunca con una hoja abierta, y muestra «Actualizada · vX». Se sirve como GitHub Pages (caché de 10 minutos).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const assert = require('assert');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
let nueva = null;   // versión "publicada" en el servidor
const srv = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  let body = fs.readFileSync(f);
  if (nueva && /index\.html$|app\.json$/.test(f)) {
    const v = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).version;
    body = Buffer.from(body.toString('utf8').split('"' + v + '"').join('"' + nueva + '"'));
  }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600', etag: '"' + (nueva || 'v0') + path.basename(f) + '"' });
  res.end(body);
});
(async () => {
  await new Promise(r => srv.listen(0, r));
  const base = 'http://localhost:' + srv.address().port + '/';
  const b = await chromium.launch(); const ctx = await b.newContext(); const p = await ctx.newPage();
  await p.route(/fonts\.(googleapis|gstatic)|workers\.dev/, r => r.abort());
  await p.goto(base); await p.waitForSelector('text=Soy Cuba');
  const v0 = await p.evaluate(() => TomUpdate.version);
  assert.ok(/^\d+\.\d+\.\d+$/.test(v0), 'versión en la página: ' + v0);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).version, v0, 'app.json y la página dicen la misma versión');
  await p.evaluate(() => navigator.serviceWorker.ready);

  // Sale una versión nueva, pero hay algo a medio cargar: no se recarga
  nueva = '9.9.9';
  await p.evaluate(() => { window.__sigo = 1; window.__real = window.cubaPuedeRecargar; window.cubaPuedeRecargar = () => false; return TomUpdate.check(); });
  await p.waitForTimeout(6500);
  assert.strictEqual(await p.evaluate(() => window.__sigo), 1, 'se recargó con algo a medio cargar');

  // Se cierra lo que estaba abierto: se actualiza sola
  await p.evaluate(() => { window.cubaPuedeRecargar = window.__real; });
  await p.waitForFunction(() => window.TomUpdate && TomUpdate.version === '9.9.9', null, { timeout: 15000 });
  await p.waitForSelector('[role=status]:has-text("Actualizada · v9.9.9")', { timeout: 5000 });
  await p.waitForSelector('text=Soy Cuba');
  await b.close(); srv.close();
  console.log('E2E UPDATE OK (espera si hay algo abierto, se recarga sola, «Actualizada · v9.9.9», caché de GitHub Pages)');
})().catch(e => { console.error(e); process.exit(1); });

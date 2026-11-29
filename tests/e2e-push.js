// De punta a punta: activar notificaciones en un «celular» → Apps Script real guarda la suscripción → prueba → baja.
// El navegador de prueba no tiene servidor de push: Notification, PushManager y el service worker se simulan.
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const { boot } = require('./fake-sheet.js');

const EXEC = 'https://script.google.com/macros/s/TEST/exec';
const cfg = Buffer.from(JSON.stringify({ u: EXEC, t: 'TOK' })).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
const URL_APP = require('url').pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href;
const openAll = async p => { for (let i = 0; i < 12; i++) { const more = await p.evaluate(() => { const h = document.querySelector('.fold:not(.open)>h3'); if (h) h.click(); return !!h; }); if (!more) break; } };

(async () => {
  const sheet = boot(), errs = [], worker = [];
  sheet.ctx.UrlFetchApp = { fetch: (u, o) => { const body = JSON.parse(o.payload); worker.push({ u, body }); return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ resultados: body.subs.map(x => ({ endpoint: x.endpoint, status: 201 })) }) }; } };
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await ctx.route('https://script.google.com/**', async route => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: sheet.ctx.doPost({ postData: { contents: req.postData() } }).getContent() });
  });
  await ctx.addInitScript(() => {
    const st = { perm: 'default', sub: null, key: null };
    window.__push = st;
    window.Notification = { get permission() { return st.perm; }, requestPermission: () => { st.perm = 'granted'; return Promise.resolve('granted'); } };
    window.PushManager = function () {};
    const pm = {
      getSubscription: () => Promise.resolve(st.sub),
      subscribe: (o) => { st.key = Array.from(o.applicationServerKey); st.sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/celu-de-prueba', unsubscribe: () => { st.sub = null; return Promise.resolve(true); },
        toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/celu-de-prueba', expirationTime: null, keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } }) }; return Promise.resolve(st.sub); }
    };
    const reg = { pushManager: pm };
    Object.defineProperty(navigator, 'serviceWorker', { value: { register: () => Promise.resolve(reg), getRegistration: () => Promise.resolve(reg), ready: Promise.resolve(reg) } });
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  const txt = async () => (await p.locator('#app').innerText()).replace(/\n/g, ' ');
  const sec = async () => (await p.locator('.card', { hasText: 'Cuba te avisa en este celular' }).innerText()).replace(/\n/g, ' ');
  try {
    await p.goto(URL_APP + '#cfg=' + cfg); await p.waitForSelector('text=Soy Cuba');
    await p.click('[data-act=ob][data-v="1"]'); await p.fill('[data-i="0"]', 'Tomi'); await p.fill('[data-i="1"]', 'Pau');
    await p.click('[data-act=ob][data-v="2"]'); await p.click('[data-act=obfinish][data-i="0"]');
    await p.waitForSelector('text=Todavía no hay gastos');
    const [idTomi] = sheet.grids.Personas.slice(1).map(r => r[0]);
    await p.click('.nav [data-v=ajustes]'); await openAll(p); await p.waitForTimeout(300);
    assert.ok(/Conectar notificaciones \(Cloudflare\)/.test(await sec()), 'sin Cloudflare conectado explica qué falta: ' + await sec());
    // se conecta Cloudflare en la Sheet
    sheet.log.props.CUBA_PUSH_URL = 'https://cuba-push.test.workers.dev'; sheet.log.props.CUBA_PUSH_TOKEN = 'PT'; sheet.log.props.CUBA_PUSH_PUBLICA = 'BAECAwQ';
    await p.click('[data-act=pushrev]'); await p.waitForSelector('[data-act=pushon]');
    await p.click('[data-act=pushon]');
    await p.waitForFunction(() => /Cuba te avisa en este celular 🐕/.test(document.querySelector('#toast').textContent), null, { timeout: 8000 });
    assert.deepStrictEqual(await p.evaluate(() => window.__push.key), [4, 1, 2, 3, 4], 'se suscribe con la clave pública del Worker');
    const subs = JSON.parse(sheet.log.props.CUBA_PUSH_SUBS);
    assert.strictEqual(subs[idTomi].length, 1); assert.ok(/celu-de-prueba$/.test(subs[idTomi][0].endpoint), 'la Sheet guarda la suscripción de quien la activó');
    assert.ok(/Activadas ✓/.test(await sec()));
    await p.waitForTimeout(300);
    assert.ok(worker.some(w => w.u === 'https://cuba-push.test.workers.dev/send' && /Así te llegan/.test(w.body.body)), 'manda una prueba al activar');
    worker.length = 0;
    await p.click('[data-act=pushprobar]');
    await p.waitForFunction(() => /Mandé una prueba/.test(document.querySelector('#toast').textContent), null, { timeout: 8000 });
    assert.strictEqual(worker.length, 1);
    // un gasto de Pau le avisa a Tomi
    sheet.call('addMovimientos', { movimientos: [{ id: 'g1', tipo: 'gasto', fecha: '2026-11-29', descripcion: 'Super', monto_centavos: 1000, moneda: 'ARS', pagador_id: sheet.grids.Personas[2][0], reparto_modo: 'igual', reparto: [[idTomi, 500], [sheet.grids.Personas[2][0], 500]], categoria: 'super', nota: '', origen: 'manual', creado_por: sheet.grids.Personas[2][0] }] });
    assert.ok(worker.some(w => /Pau anotó Super/.test(w.body.body) && !/10/.test(w.body.body)), 'aviso al otro, sin monto');
    await p.click('[data-act=pushoff]'); await p.waitForTimeout(400);
    assert.strictEqual(JSON.parse(sheet.log.props.CUBA_PUSH_SUBS)[idTomi].length, 0, 'desactivar la borra de la Sheet');
    assert.ok(await p.locator('[data-act=pushon]').count() === 1);
    assert.deepStrictEqual(errs, []);
    console.log('E2E PUSH OK');
  } catch (e) { console.error('E2E PUSH FAIL:', e); process.exitCode = 1; }
  await browser.close();
})();

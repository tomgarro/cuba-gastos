// Recurrentes conciliados (v0.29): lo que ya anotó cualquiera saca el aviso, «Anotar» se fija antes y Cuba frena
// los duplicados. De punta a punta con el Code.gs real. Nombres y montos inventados.
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const C = require('../src/core.js');
const { boot } = require('./fake-sheet.js');
const sinPend = p => p.waitForFunction(() => { const e = document.getElementById('pend'); return !e || e.style.display === 'none'; }, null, { timeout: 8000 });

const EXEC = 'https://script.google.com/macros/s/TEST/exec';
const cfg = Buffer.from(JSON.stringify({ u: EXEC, t: 'TOK' })).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
const URL_APP = require('url').pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href;
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const masDias = (s, n) => new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

(async () => {
  const sheet = boot();
  const col = n => sheet.TABS.Movimientos.indexOf(n);
  const errs = [];
  const browser = await chromium.launch();
  async function phone(name) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await ctx.route('https://script.google.com/**', async route => {
      const out = sheet.ctx.doPost({ postData: { contents: route.request().postData() } }).getContent();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: out });
    });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(name + ' pageerror: ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|net::|Failed to load resource/.test(m.text())) errs.push(name + ' console: ' + m.text()); });
    return { p, txt: async () => (await p.locator('#app').innerText()).replace(/\n/g, ' ') };
  }
  const toast = (p, re) => p.waitForFunction(r => new RegExp(r).test((document.querySelector('#toast') || {}).innerText || ''), re.source, { timeout: 5000 });

  const A = await phone('A');
  await A.p.goto(URL_APP + '#cfg=' + cfg);
  await A.p.waitForSelector('text=Soy Cuba');
  await A.p.click('[data-act=ob][data-v="1"]');
  await A.p.fill('[data-i="0"]', 'Tomi'); await A.p.fill('[data-i="1"]', 'Pau');
  await A.p.click('[data-act=ob][data-v="2"]'); await A.p.click('[data-act=obfinish][data-i="0"]');
  await A.p.waitForSelector('text=Todavía no hay gastos');
  const [idTomi, idPau] = sheet.grids.Personas.slice(1).map(r => r[0]);

  // Alquiler, expensas y luz vencen hoy. Pau ya cargó el alquiler a mano (con el mes) y un «Pago Edenor» suelto.
  const hoy = iso(new Date()), dia = +hoy.slice(8, 10), mesAlq = C.MESES_N[C.mesPeriodo('alquiler', hoy)].toUpperCase();
  const rec = (id, d, cat, cents) => ({ id, descripcion: d, monto_estimado_centavos: cents, moneda: 'ARS', dia_mes: dia, categoria: cat, pagador_id: idTomi, proximo_vencimiento: hoy, activo: true });
  sheet.call('saveRecurrente', { recurrente: rec('rAlq', 'Alquiler', 'alquiler', 77000000) });
  sheet.call('saveRecurrente', { recurrente: rec('rExp', 'Expensas', 'expensas', 12300000) });
  sheet.call('saveRecurrente', { recurrente: rec('rLuz', 'Luz', 'luz', 3000000) });
  const mov = (id, d, cat, cents, fecha) => ({ id, tipo: 'gasto', fecha, descripcion: d, monto_centavos: cents, moneda: 'ARS', pagador_id: idPau, reparto_modo: 'igual', reparto: [[idTomi, cents / 2], [idPau, cents / 2]], categoria: cat, nota: '', origen: 'manual', creado_por: idPau });
  sheet.call('addMovimientos', { movimientos: [mov('mAlq', 'ALQUILER | ' + mesAlq, 'alquiler', 78000000, masDias(hoy, -2)), mov('mLuz', 'Pago Edenor', 'luz', 3100000, masDias(hoy, -3))] });

  // El aviso diario del Apps Script ya no avisa el alquiler (está anotado) pero sí expensas y luz.
  const enviados = [];
  sheet.ctx.MailApp = { sendEmail: (to, subj, body) => enviados.push(body) }; sheet.log.props.CUBA_MAILS = 'a@x.test';
  const av = sheet.ctx.avisarVencimientos(hoy);
  assert.strictEqual(av.avisos, 2, 'expensas y luz, no el alquiler');
  assert.ok(!/Alquiler/.test(enviados[0]) && /Expensas/.test(enviados[0]), enviados[0]);

  // La app: el alquiler no aparece en «Por pagar» y su vencimiento se corre solo en la Sheet, con el monto real.
  await A.p.reload(); await A.p.waitForSelector('text=Por pagar');
  const porPagar = async () => A.p.evaluate(() => { const h = [...document.querySelectorAll('h3')].filter(x => /Por pagar/i.test(x.innerText))[0]; return h ? h.closest('.card').innerText : ''; });
  let t = await porPagar();
  assert.ok(/Expensas/.test(t) && /Luz/.test(t) && !/Alquiler/.test(t), 'por pagar: ' + t);
  await sinPend(A.p); await A.p.waitForTimeout(300); await sinPend(A.p);
  const alq = sheet.grids.Recurrentes.filter(r => r[0] === 'rAlq')[0];
  assert.ok(alq[7] > hoy, 'el próximo vencimiento del alquiler pasa al mes que viene: ' + alq[7]);
  assert.strictEqual(alq[2], 78000000, 'lo que pagó Pau es la referencia del próximo');

  // «Anotar» las expensas: propone «EXPENSAS | MES» con el mes adelantado y lo saca de la lista.
  const nMov = sheet.grids.Movimientos.length;
  await A.p.click('[data-act=recpay][data-id=rExp]');
  assert.strictEqual(await A.p.locator('#fdesc').inputValue(), 'EXPENSAS | ' + mesAlq);
  await A.p.click('[data-act=save]'); await toast(A.p, /Anotado/);
  await A.p.waitForFunction(() => { const h = [...document.querySelectorAll('h3')].filter(x => /Por pagar/i.test(x.innerText))[0]; return h && !/Expensas/.test(h.closest('.card').innerText); });
  await sinPend(A.p);
  assert.strictEqual(sheet.grids.Movimientos.length, nMov + 1);

  // «Anotar» la luz: Cuba olfatea el «Pago Edenor» de Pau, pregunta y no anota nada.
  await A.p.click('[data-act=recpay][data-id=rLuz]');
  await A.p.waitForSelector('text=¿Ya está pago?');
  assert.ok(/Pago Edenor/.test(await A.p.locator('#sheet, .sheet').first().innerText()) || /Pago Edenor/.test(await A.p.content()));
  await A.p.click('[data-act=recyapago]'); await toast(A.p, /ya estaba pago/);
  await A.p.waitForFunction(() => !/Por pagar/.test(document.querySelector('#app').innerText));
  await sinPend(A.p);
  assert.strictEqual(sheet.grids.Movimientos.length, nMov + 1, 'no se anotó nada nuevo');
  assert.ok(sheet.grids.Recurrentes.filter(r => r[0] === 'rLuz')[0][7] > hoy);

  // Duplicado: cargar el alquiler a mano otra vez frena con el aviso; «Anotar igual» lo deja pasar.
  await A.p.click('.fab'); await A.p.fill('#fdesc', 'alquiler'); await A.p.fill('[data-in=amount]', '780.000');
  await A.p.click('[data-act=save]');
  await A.p.waitForSelector('text=Ojo, esto ya está anotado');
  assert.ok(/lo anotó Pau/.test(await A.p.content()));
  assert.strictEqual((await A.p.locator('[data-act=save]').innerText()).trim(), 'Anotar igual');
  assert.strictEqual(sheet.grids.Movimientos.length, nMov + 1, 'todavía no guardó');
  await A.p.click('[data-act=save]'); await toast(A.p, /Anotado/); await sinPend(A.p);
  assert.strictEqual(sheet.grids.Movimientos.length, nMov + 2, 'con «Anotar igual» se guarda');
  const ult = sheet.grids.Movimientos[sheet.grids.Movimientos.length - 1];
  assert.strictEqual(ult[col('descripcion')], 'ALQUILER | ' + mesAlq, 'mes adelantado bien puesto');

  const bad = errs.filter(Boolean); assert.deepStrictEqual(bad, [], bad.join('\n'));
  console.log('E2E CONCILIAR OK (alquiler ya pago sin aviso, expensas anotadas, luz reconocida, duplicado frenado)');
  await browser.close();
})().catch(e => { console.error('E2E CONCILIAR FAIL: ' + (e.stack || e)); process.exit(1); });

// Escritorio (≥1024 px): barra lateral, Inicio en columnas, Gastos como tabla con detalle al costado, Ajustes por secciones y atajos.
// En el celu (390 px) todo sigue como antes.
const { chromium } = require('playwright');
const assert = require('assert');
const SHOTS = process.env.SHOTS;   // carpeta opcional para guardar capturas
(async () => {
  const b = await chromium.launch();
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const y = +today.slice(0, 4), mo = +today.slice(5, 7);
  const ago = (n, d) => { const t = y * 12 + mo - 1 - n; return Math.floor(t / 12) + '-' + ('0' + (t % 12 + 1)).slice(-2) + '-' + d; };
  const ledger = {}, cats = ['super', 'luz', 'salidas', 'casa', 'mascota', 'otros'];
  const put = e => { const k = e.date.slice(0, 7); (ledger[k] = ledger[k] || {})[e.id] = e; };
  for (let i = 0; i < 40; i++) {
    const date = i < 8 ? today : ago(1 + (i % 5), ('0' + (2 + (i % 25))).slice(-2)), c = 100000 + i * 1000, who = i % 3 ? 'm1' : 'm2';
    put({ id: 'x' + i, type: 'expense', desc: 'Gasto de prueba ' + i, cents: c, cur: 'ARS', date, paidBy: who, sp: [['m1', c / 2], ['m2', c / 2]], cat: cats[i % cats.length], by: who, at: '2026-01-01' });
  }
  put({ id: 'primero', type: 'expense', desc: 'El primero de todos', cents: 50000, cur: 'ARS', date: ago(5, '01'), paidBy: 'm1', sp: [['m1', 25000], ['m2', 25000]], cat: 'otros', by: 'm1', at: '2026-01-01' });
  put({ id: 'pay1', type: 'payment', desc: 'Pago', cents: 2000000, cur: 'ARS', date: today, paidBy: 'm2', sp: [['m1', 2000000]], cat: 'pago', note: 'Alquiler', by: 'm2', at: '2026-01-01', src: 'manual' });
  const open = async (w, h) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
    p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await p.addInitScript(([l]) => {
      localStorage.setItem('cuba:v1', JSON.stringify({ group: { name: 'Casa', cur: 'ARS', members: [{ id: 'm1', name: 'Tomi', color: '#c47a35' }, { id: 'm2', name: 'Pau', color: '#4f7c6d' }] }, ledger: l, closings: [] }));
      localStorage.setItem('cuba:me', 'm1');
    }, [ledger]);
    await p.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href);
    await p.waitForSelector('.hero');
    return p;
  };
  const shot = (p, n) => SHOTS ? p.screenshot({ path: SHOTS + '/' + n + '.png' }) : null;
  const noOverflow = async (p, where) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sin scroll horizontal en ' + where);
  try {
    const p = await open(1440, 900);
    // barra lateral en vez de la barra de abajo y el botón flotante
    assert.ok(await p.locator('.sbar').isVisible(), 'barra lateral visible');
    assert.ok(!(await p.locator('.nav').isVisible()) && !(await p.locator('.fab').isVisible()), 'sin barra de abajo ni botón flotante');
    assert.ok(/¡Hola, Tomi!/.test(await p.locator('.dk-head h1').innerText()));
    // Inicio en tres columnas, Cuba grande y una sola
    const [a, bb, c] = await Promise.all(['.dk-home > .a', '.dk-home > .b', '.dk-home > .c'].map(s => p.locator(s).boundingBox()));
    assert.ok(a.x < bb.x && bb.x < c.x && Math.abs(a.y - c.y) < 2, 'tres columnas lado a lado');
    assert.ok((await p.locator('.hero .cuba').boundingBox()).height >= 150, 'Cuba grande');
    assert.strictEqual(await p.locator('.cuba').count(), 1, 'en Inicio, una sola Cuba');
    await noOverflow(p, 'Inicio'); await shot(p, '1-inicio');
    // atajos: N abre «Nuevo gasto» centrado, Esc cierra; 2 va a Gastos
    await p.keyboard.press('n');
    await p.waitForSelector('#fdesc');
    const sh = await p.locator('#sheet').boundingBox();
    assert.ok(Math.abs(sh.x + sh.width / 2 - 720) < 4 && sh.y > 20, 'la ventana sale centrada, no pegada abajo');
    await shot(p, '2-nuevo'); await p.keyboard.press('Escape');
    assert.ok(!(await p.locator('#scrim.show').count()), 'Esc la cierra');
    await p.keyboard.press('2');
    await p.waitForSelector('.tbl');
    // Gastos: filtros a la izquierda, tabla a la derecha
    await p.click('[data-act=perPreset][data-v=todo]');
    const filas = await p.locator('.tbl tbody tr[data-act=detail]').count();
    assert.strictEqual(filas, 42, 'todas las filas en la tabla: ' + filas);
    assert.ok(/42 movimientos/.test(await p.locator('#fsum').innerText()), 'resumen del filtro al costado');
    assert.ok(/Pau le pagó a Tomi/.test(await p.locator('.tbl tr.pay').innerText()), 'los pagos se distinguen');
    // detalle en panel a la derecha, la tabla sigue a la vista y se puede pasar de una fila a otra
    await p.locator('.tbl tr[data-id=x3]').click();
    await p.waitForSelector('#scrim.side.show');
    const dr = await p.locator('#sheet').boundingBox();
    assert.ok(dr.x + dr.width >= 1439 && dr.height >= 890, 'panel pegado a la derecha, de alto completo');
    const main = await p.locator('.dk-main').boundingBox();
    assert.ok(main.x + main.width <= dr.x + 2, 'la tabla se corre y no queda tapada');
    assert.ok(await p.locator('.tbl tr.pick[data-id=x3]').count(), 'fila elegida marcada');
    await shot(p, '3-gastos-detalle');
    await p.locator('.tbl tr[data-id=x5]').click();
    assert.ok(/Gasto de prueba 5/.test(await p.locator('#sheet h2').innerText()), 'otro clic cambia el detalle sin cerrar');
    await p.keyboard.press('Escape');
    assert.ok(!(await p.locator('.tbl tr.pick').count()) && !(await p.evaluate(() => document.body.classList.contains('drawer'))), 'Esc cierra el panel');
    // buscar con «/»
    await p.keyboard.press('/');
    assert.strictEqual(await p.evaluate(() => document.activeElement.dataset.in), 'search', '/ enfoca la búsqueda');
    await p.keyboard.type('prueba 1');
    const tras = await p.locator('.tbl tbody tr[data-act=detail]').count();
    assert.ok(tras === 11, 'filtra la tabla al escribir: ' + tras);
    assert.ok(/11 movimientos/.test(await p.locator('#fsum').innerText()), 'y el resumen acompaña');
    await p.fill('[data-in=search]', '');
    await p.locator('body').click({ position: { x: 1300, y: 20 } });
    await noOverflow(p, 'Gastos');
    await p.locator('.tblw').evaluate(e => e.scrollTop = e.scrollHeight); await shot(p, '4-gastos-final');
    // Cierre en dos columnas
    await p.keyboard.press('3');
    await p.waitForSelector('.dk-cols');
    const [l, r] = await Promise.all(['.dk-cols > div:first-child', '.dk-cols > div:last-child'].map(s => p.locator(s).boundingBox()));
    assert.ok(l.x < r.x && Math.abs(l.y - r.y) < 2, 'Cierre en dos columnas');
    await shot(p, '5-cierre');
    // Ajustes: secciones a la izquierda, una abierta a la derecha
    await p.click('.sbar .me');
    await p.waitForSelector('.ajnav');
    assert.strictEqual(await p.locator('.ajx .fold.dsel').count(), 1, 'una sección a la vista');
    await p.locator('.ajnav button', { hasText: /Splitwise/ }).click();
    assert.ok(await p.locator('#paste').isVisible(), 'elegir una sección la muestra');
    assert.strictEqual(await p.locator('.ajx .fold:visible').count(), 1, 'y oculta las demás');
    await shot(p, '6-ajustes');
    assert.deepStrictEqual(p.errs, [], 'sin errores de JS');
    // 1100 px: Inicio en dos columnas (movimientos a la derecha)
    const m = await open(1100, 800);
    const [a2, c2] = await Promise.all(['.dk-home > .a', '.dk-home > .c'].map(s => m.locator(s).boundingBox()));
    assert.ok(a2.x < c2.x, 'a 1100 px: dos columnas');
    await noOverflow(m, 'Inicio a 1100 px'); await shot(m, '7-inicio-1100');
    // modo oscuro
    const d = await open(1440, 900); await d.emulateMedia({ colorScheme: 'dark' }); await shot(d, '8-inicio-oscuro');
    // celu: igual que siempre
    const cel = await open(390, 844);
    assert.ok(await cel.locator('.nav').isVisible() && await cel.locator('.fab').isVisible() && !(await cel.locator('.sbar').isVisible()), 'en el celu, barra de abajo y botón +');
    await cel.click('.nav [data-v=gastos]');
    assert.ok(await cel.locator('#list .item').count() > 0 && !(await cel.locator('.tbl').count()), 'en el celu, lista (no tabla)');
    await cel.keyboard.press('n');
    assert.ok(!(await cel.locator('#scrim.show').count()), 'en el celu no hay atajos');
    // al achicar la ventana pasa a la versión de celu sin recargar
    await p.setViewportSize({ width: 800, height: 900 });
    await p.waitForFunction(() => !document.body.classList.contains('desk'));
    assert.ok(await p.locator('.nav').isVisible(), 'achicando la ventana vuelve la barra de abajo');
    assert.deepStrictEqual([].concat(m.errs, d.errs, cel.errs, p.errs), [], 'sin errores de JS');
    console.log('E2E ESCRITORIO OK (barra lateral, columnas, tabla con detalle al costado, secciones, atajos; celu intacto)');
  } catch (e) { console.error('E2E ESCRITORIO FAIL:', e); process.exitCode = 1; }
  await b.close();
})();

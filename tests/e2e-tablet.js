// Tablet (600–1023 px, Android y PWA): barra de pestañas al costado y ventanas centradas.
// Acostada (≥840 px): Inicio en dos columnas, Gastos con filtros al costado y detalle como panel a la derecha.
// Girarla no pierde lo que estabas cargando. En el celu y en la compu, todo igual.
const { chromium } = require('playwright');
const assert = require('assert');
const SHOTS = process.env.SHOTS;
(async () => {
  const b = await chromium.launch();
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const y = +today.slice(0, 4), mo = +today.slice(5, 7);
  const ago = (n, d) => { const t = y * 12 + mo - 1 - n; return Math.floor(t / 12) + '-' + ('0' + (t % 12 + 1)).slice(-2) + '-' + d; };
  const ledger = {}, cats = ['super', 'luz', 'salidas', 'casa', 'mascota', 'otros'];
  const put = e => { const k = e.date.slice(0, 7); (ledger[k] = ledger[k] || {})[e.id] = e; };
  for (let i = 0; i < 24; i++) {
    const date = i < 8 ? today : ago(1 + (i % 3), ('0' + (2 + (i % 25))).slice(-2)), c = 100000 + i * 1000, who = i % 3 ? 'm1' : 'm2';
    put({ id: 'x' + i, type: 'expense', desc: 'Gasto de prueba ' + i, cents: c, cur: 'ARS', date, paidBy: who, sp: [['m1', c / 2], ['m2', c / 2]], cat: cats[i % cats.length], by: who, at: '2026-01-01' });
  }
  put({ id: 'pay1', type: 'payment', desc: 'Pago', cents: 200000, cur: 'ARS', date: today, paidBy: 'm2', sp: [['m1', 200000]], cat: 'pago', by: 'm2', at: '2026-01-01', src: 'manual' });
  const open = async (w, h, oscuro) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, colorScheme: 'light' })).newPage();
    if (oscuro !== undefined) await p.addInitScript(o => { window.MothershipApps = { dark: () => o }; }, oscuro);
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
  const shot = (p, n) => SHOTS ? p.screenshot({ path: SHOTS + '/tab-' + n + '.png' }) : null;
  const noOverflow = async (p, where) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sin scroll horizontal en ' + where);
  const cls = p => p.evaluate(() => document.body.className);
  try {
    // ---- Asus K010 parada (601 × 962) ----
    const p = await open(601, 962);
    assert.ok(/\btab\b/.test(await cls(p)) && !/desk|tabw/.test(await cls(p)), 'tablet parada: modo tablet angosto');
    const rail = await p.locator('.nav').boundingBox();
    assert.ok(rail.x === 0 && rail.width <= 100 && rail.height >= 960, 'pestañas en una barra al costado, de alto completo');
    const tabs = await p.locator('.nav button').evaluateAll(bs => bs.map(x => x.getBoundingClientRect().x));
    assert.ok(tabs.every(x => x === tabs[0]), 'una debajo de la otra');
    assert.ok((await p.locator('.hero').boundingBox()).x >= rail.width, 'el contenido no queda tapado por la barra');
    assert.ok(await p.locator('.fab').isVisible() && await p.locator('.actions').isVisible(), 'botón + y accesos de Inicio');
    await noOverflow(p, 'Inicio parada'); await shot(p, '1-inicio-parada');
    // «Nuevo gasto» como ventana centrada; girar la tablet no pierde lo escrito
    await p.click('.fab'); await p.waitForSelector('#fdesc');
    let sh = await p.locator('#sheet').boundingBox();
    assert.ok(Math.abs(sh.x + sh.width / 2 - 300.5) < 3 && sh.y > 10 && sh.y + sh.height < 962 - 10, 'ventana centrada, no pegada abajo: ' + JSON.stringify(sh));
    await p.fill('#fdesc', 'Verdulería del barrio'); await shot(p, '2-nuevo-parada');
    await p.locator('#fdesc').blur(); const escrito = await p.inputValue('#fdesc');
    await p.setViewportSize({ width: 962, height: 601 });
    await p.waitForFunction(() => document.body.classList.contains('tabw'));
    assert.ok(await p.locator('#scrim.show').count() && (await p.inputValue('#fdesc')) === escrito && /verdul/i.test(escrito), 'al girar, la ventana sigue abierta con lo escrito');
    sh = await p.locator('#sheet').boundingBox();
    assert.ok(sh.y <= 20 && sh.y + sh.height <= 601, 'acostada: la ventana arriba y entera');
    await shot(p, '3-nuevo-acostada');
    await p.click('#sheet [data-act=close]');
    // ---- acostada (962 × 601): Inicio en dos columnas ----
    await p.click('.nav [data-v=inicio]');
    const [a, c] = await Promise.all(['.dk-home > .a', '.dk-home > .c'].map(s => p.locator(s).boundingBox()));
    assert.ok(a.x < c.x && Math.abs(a.y - c.y) < 2, 'acostada: Inicio en dos columnas');
    assert.ok(await p.locator('.dk-home .actions').isVisible(), 'los botones de anotar van junto a Cuba');
    assert.strictEqual(await p.locator('.sbar:visible').count(), 0, 'sin la barra lateral de la compu');
    await noOverflow(p, 'Inicio acostada'); await shot(p, '4-inicio-acostada');
    // 🥚 al girar la tablet
    await p.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    await p.waitForFunction(() => document.getElementById('app').classList.contains('tilt'), null, { timeout: 2000 });
    // Gastos: filtros al costado, lista (no tabla) y detalle como panel a la derecha
    await p.click('.nav [data-v=gastos]');
    await p.waitForSelector('.dk-gastos .fpan');
    await p.click('[data-act=perPreset][data-v=todo]');
    assert.ok(!(await p.locator('.tbl').count()) && (await p.locator('#list .item').count()) === 25, 'lista con todos los movimientos, sin tabla');
    await noOverflow(p, 'Gastos acostada'); await shot(p, '5-gastos-acostada');
    await p.locator('#list .item[data-id=x3]').click();
    await p.waitForSelector('#scrim.side.show');
    const dr = await p.locator('#sheet').boundingBox(), li = await p.locator('#list').boundingBox();
    assert.ok(dr.x + dr.width >= 961 && dr.height >= 600 && dr.width <= 401, 'panel a la derecha, de alto completo');
    assert.ok(li.x + li.width <= dr.x + 1, 'la lista se corre y no queda tapada');
    assert.ok(await p.locator('#list .item.pick[data-id=x3]').count(), 'movimiento elegido marcado');
    await p.waitForTimeout(300); await shot(p, '6-gastos-detalle');
    await p.locator('#list .item[data-id=x5]').click();
    assert.ok(/Gasto de prueba 5/.test(await p.locator('#sheet h2').innerText()), 'tocar otro cambia el detalle');
    // girar con el panel abierto: pasa a ventana centrada
    await p.setViewportSize({ width: 601, height: 962 });
    await p.waitForFunction(() => !document.body.classList.contains('tabw'));
    assert.ok(await p.locator('#scrim.show').count() && !(await p.locator('#scrim.side').count()) && !(await p.evaluate(() => document.body.classList.contains('drawer'))), 'parada: el detalle sigue, como ventana');
    assert.ok(/Gasto de prueba 5/.test(await p.locator('#sheet h2').innerText()));
    await shot(p, '7-detalle-parada');
    await p.click('#sheet [data-act=close]');
    assert.ok(await p.locator('[data-act=perOpen]').isVisible(), 'parada: el período vuelve a ser desplegable');
    // ---- acostada: Cierre en dos columnas, Ajustes por secciones; atajos del teclado de la tablet ----
    await p.setViewportSize({ width: 962, height: 601 });
    await p.waitForFunction(() => document.body.classList.contains('tabw'));
    await p.keyboard.press('3');
    await p.waitForSelector('.dk-cols');
    const [l, r] = await Promise.all(['.dk-cols > div:first-child', '.dk-cols > div:last-child'].map(s => p.locator(s).boundingBox()));
    assert.ok(l.x < r.x, 'Cierre en dos columnas'); await shot(p, '8-cierre');
    await p.click('.nav [data-v=ajustes]');
    await p.waitForSelector('.ajnav');
    await p.locator('.ajnav button', { hasText: /Splitwise/ }).click();
    assert.ok(await p.locator('#paste').isVisible() && (await p.locator('.ajx .fold:visible').count()) === 1, 'Ajustes: una sección a la vista');
    await noOverflow(p, 'Ajustes'); await shot(p, '9-ajustes');
    // ---- tablet de 10" parada (800 × 1280) ----
    const t = await open(800, 1280);
    assert.ok(/\btab\b/.test(await cls(t)) && !/tabw/.test(await cls(t)), '800 parada: tablet angosta');
    await noOverflow(t, '800 parada'); await shot(t, '10-800-parada');
    // ---- 1280 × 800 táctil: versión de compu sin carteles de atajos ----
    const d = await open(1280, 800);
    assert.ok(/desk/.test(await cls(d)) && !/\btab\b/.test(await cls(d)), '1280: versión de compu');
    const tactil = await d.evaluate(() => matchMedia('(hover: none)').matches);
    if (tactil) assert.ok(!(await d.locator('.sbar kbd').first().isVisible()), 'pantalla táctil: sin carteles de atajos');
    await shot(d, '11-1280-tactil');
    // ---- app de la tablet (Mothership Apps): oscuro aunque Android 5 diga claro ----
    const bg = q => q.evaluate(() => getComputedStyle(document.body).backgroundColor);
    assert.strictEqual(await bg(p), 'rgb(247, 241, 232)', 'sin la app de la tablet: claro, como el sistema');
    const mo = await open(962, 601, true);
    assert.ok(await mo.evaluate(() => document.documentElement.classList.contains('oscuro')) && (await bg(mo)) === 'rgb(20, 19, 22)', 'Mothership Apps pide oscuro: fondo oscuro');
    assert.ok(/tabw/.test(await cls(mo)), 'y sigue la versión acostada');
    await shot(mo, '12-mothership-oscuro');
    const mc = await open(962, 601, false);
    assert.strictEqual(await bg(mc), 'rgb(247, 241, 232)', 'Mothership Apps pide claro: claro');
    // ---- celu: igual que siempre ----
    const cel = await open(390, 844);
    assert.ok(!/tab|desk/.test(await cls(cel)), 'celu: ni tablet ni compu');
    const nav = await cel.locator('.nav').boundingBox();
    assert.ok(nav.y > 700 && nav.width >= 389, 'celu: barra de abajo');
    await cel.click('.fab'); await cel.waitForSelector('#fdesc');
    const cs = await cel.locator('#sheet').boundingBox();
    assert.ok(Math.abs(cs.y + cs.height - 844) < 2, 'celu: la ventana sale desde abajo');
    // manifiesto: la app instalada puede girar (en el celu la traba el código)
    const man = JSON.parse(require('fs').readFileSync(require('path').resolve(__dirname, '..', 'manifest.webmanifest'), 'utf8'));
    assert.notStrictEqual(man.orientation, 'portrait', 'el manifiesto no traba la tablet en vertical');
    assert.deepStrictEqual([].concat(p.errs, t.errs, d.errs, cel.errs, mo.errs, mc.errs), [], 'sin errores de JS');
    console.log('E2E TABLET OK (barra al costado, ventanas centradas, dos columnas y panel acostada, girar sin perder lo escrito; celu y compu intactos, oscuro en la app de la tablet)');
  } catch (e) { console.error('E2E TABLET FAIL:', e); process.exitCode = 1; }
  await b.close();
})();

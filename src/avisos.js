(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else root.CubaAvisos = factory(root.CubaCore);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  // Todo calculado en el celular con lo que ya está en la Sheet: no se manda nada afuera.
  // Series = gastos de servicios que se repiten (luz, agua, alquiler, streaming…), agrupados por nombre sin el mes.
  var SERIE_CATS = { alquiler: 1, expensas: 1, luz: 1, agua: 1, gas: 1, internet: 1, streaming: 1, seguro: 1, impuestos: 1 };
  var UMBRAL = { streaming: 5, internet: 5, seguro: 5 };   // lo que sube de a poco avisa antes; el resto desde 10 %
  var mk = function (d) { return String(d).slice(0, 7); };
  var dayOf = function (d) { return +String(d).slice(8, 10); };
  var monthIdx = function (m) { return +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1; };
  var daysBetween = function (a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); };

  function claveSerie(e) {
    var base = String(e.desc || '').split('|')[0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9+ ]/g, ' ').replace(/\s+/g, ' ').trim();
    return (e.cat || 'otros') + ':' + base + ':' + (e.cur || 'ARS');
  }
  function series(entries) {
    var out = {};
    (entries || []).forEach(function (e) {
      if (e.del || e.type === 'payment' || !SERIE_CATS[e.cat] || e.ev) return;
      var k = claveSerie(e), s = out[k] || (out[k] = { key: k, label: String(e.desc).split('|')[0].trim(), cat: e.cat, cur: e.cur || 'ARS', items: [] });
      s.items.push({ date: e.date, cents: e.cents });
    });
    Object.keys(out).forEach(function (k) {
      // un valor por mes (el último cargado): si se anotó dos veces en el mes manda la más nueva
      var byM = {}; out[k].items.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).forEach(function (it) { byM[mk(it.date)] = it; });
      out[k].items = Object.keys(byM).sort().map(function (m) { return byM[m]; });
    });
    return out;
  }

  // «La luz subió 23 %»: el último valor contra el anterior (mes inmediato o el anterior al anterior), si es reciente.
  function aumentos(entries, today) {
    var res = [], S = series(entries);
    Object.keys(S).forEach(function (k) {
      var s = S[k], n = s.items.length; if (n < 2) return;
      var last = s.items[n - 1], prev = s.items[n - 2];
      if (daysBetween(last.date, today) > 45 || monthIdx(mk(last.date)) - monthIdx(mk(prev.date)) > 2 || prev.cents <= 0) return;
      var pct = Math.round((last.cents - prev.cents) * 100 / prev.cents);
      if (pct >= (UMBRAL[s.cat] || 10)) res.push({ key: k + '@' + mk(last.date), cat: s.cat, label: s.label, pct: pct, prev: prev.cents, last: last.cents, cur: s.cur });
    });
    return res.sort(function (a, b) { return b.pct - a.pct; });
  }

  // «No cargaste el agua»: se cargó en al menos 2 de los últimos 3 meses, este todavía no y ya pasó el día de siempre (+5).
  function faltantes(entries, recs, today) {
    var res = [], S = series(entries), cur = mk(today), ci = monthIdx(cur);
    var cubiertas = {}; (recs || []).forEach(function (r) { if (r.active) cubiertas[r.cat] = 1; });   // los recurrentes ya avisan solos en «Por pagar»
    Object.keys(S).forEach(function (k) {
      var s = S[k]; if (cubiertas[s.cat]) return;
      var meses = {}, dias = [];
      s.items.forEach(function (it) { var d = ci - monthIdx(mk(it.date)); if (d >= 1 && d <= 3) { meses[d] = 1; dias.push(dayOf(it.date)); } });
      if (Object.keys(meses).length < 2) return;
      if (s.items.some(function (it) { return mk(it.date) === cur; })) return;
      dias.sort(function (a, b) { return a - b; });
      var tipico = dias[Math.floor(dias.length / 2)], desde = Math.max(8, tipico + 5);
      if (dayOf(today) >= desde) res.push({ key: k + '@' + cur, cat: s.cat, label: s.label, day: tipico });
    });
    return res;
  }

  // Suscripciones: recurrentes de streaming + lo que se viene cargando de streaming. Anual = 12 meses del valor actual.
  function suscripciones(recs, entries, today) {
    var out = {}, S = series(entries);
    (recs || []).forEach(function (r) { if (r.active && r.cat === 'streaming') out['r:' + String(r.desc).toLowerCase()] = { label: r.desc, cents: r.cents, cur: r.cur }; });
    Object.keys(S).forEach(function (k) {
      var s = S[k]; if (s.cat !== 'streaming') return;
      var last = s.items[s.items.length - 1]; if (daysBetween(last.date, today) > 75) return;
      var dup = Object.keys(out).some(function (o) { return out[o].label.toLowerCase().indexOf(s.label.toLowerCase()) >= 0 || s.label.toLowerCase().indexOf(out[o].label.toLowerCase()) >= 0; });
      if (!dup) out[k] = { label: s.label, cents: last.cents, cur: s.cur };
    });
    var list = Object.keys(out).map(function (k) { return out[k]; }).sort(function (a, b) { return b.cents - a.cents; });
    var tot = {}; list.forEach(function (x) { tot[x.cur] = (tot[x.cur] || 0) + x.cents; });
    return { list: list, mensual: tot, anual: Object.keys(tot).reduce(function (m, c) { m[c] = tot[c] * 12; return m; }, {}) };
  }

  // «¿Me alcanza?»: tu sueldo, tu parte de lo compartido que ya va del mes y lo que vence antes de fin de mes (tu parte, estimada).
  function meAlcanza(o) {
    var ids = o.ids, me = o.me, today = o.today, cur = mk(today);
    var sal = C.salaryAt(o.sueldos, me, today); if (!sal || !(sal.cents > 0)) return null;
    var w = C.salaryWeights(o.sueldos, ids, today), share = function (cents) {
      if (w.weights) { var tot = ids.reduce(function (s, i) { return s + w.weights[i]; }, 0); return Math.round(cents * w.weights[me] / tot); }
      return Math.round(cents / ids.length);
    };
    var gastado = 0;
    (o.entries || []).forEach(function (e) {
      if (e.del || e.type === 'payment' || e.ev || (e.cur || 'ARS') !== sal.cur || mk(e.date) !== cur) return;
      e.sp.forEach(function (x) { if (x[0] === me) gastado += x[1]; });
    });
    var fin = cur + '-' + ('0' + new Date(Date.UTC(+cur.slice(0, 4), +cur.slice(5, 7), 0)).getUTCDate()).slice(-2), porPagar = 0, items = [];
    (o.recs || []).forEach(function (r) {
      if (!r.active || r.cur !== sal.cur || !r.next || r.next > fin) return;
      var mine = share(r.cents); porPagar += mine; items.push({ desc: r.desc, cents: mine, next: r.next });
    });
    return { cur: sal.cur, sueldo: sal.cents, gastado: gastado, porPagar: porPagar, items: items, queda: sal.cents - gastado - porPagar };
  }

  // Alquiler (u otro recurrente) con ajuste cada N meses por índice: cuando llega la fecha se carga el % y se recalcula el monto, a pesos enteros.
  function ajusteToca(rec, today) { return !!(rec && rec.active && rec.adj > 0 && rec.adjNext && rec.adjNext <= today); }
  function aplicarAjuste(rec, pct, addMonth) {
    var p = Number(pct);
    if (!isFinite(p) || p <= -50 || p > 300) return null;
    var cents = Math.round(rec.cents * (1 + p / 100) / 100) * 100;
    if (!(cents > 0)) return null;
    var dd = +String(rec.adjNext).slice(8, 10), nx = rec.adjNext; for (var i = 0; i < rec.adj; i++) nx = addMonth(nx, dd);
    return Object.assign({}, rec, { cents: cents, adjNext: nx });
  }

  // ---------- conciliación de recurrentes (v0.29) ----------
  // Qué vencimiento paga cada gasto, lo haya anotado quien sea y como sea (formulario, voz, «Anotar», resumen).
  // Así un alquiler ya cargado saca el aviso solo y Cuba frena si alguien lo quiere anotar otra vez.
  var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
  var keyOf = function (i) { return Math.floor(i / 12) + '-' + pad2(i % 12 + 1); };
  var addDays = function (iso, n) { return new Date(Date.parse(String(iso).slice(0, 10) + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); };
  function addMonthR(iso, day) {
    var y = +String(iso).slice(0, 4), m = +String(iso).slice(5, 7) + 1; if (m > 12) { m = 1; y++; }
    var last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return y + '-' + pad2(m) + '-' + pad2(Math.min(day || +String(iso).slice(8, 10), last));
  }
  function firstDueR(fromIso, day) {
    var y = +fromIso.slice(0, 4), m = +fromIso.slice(5, 7), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    var cand = y + '-' + pad2(m) + '-' + pad2(Math.min(day, last));
    return cand >= fromIso ? cand : addMonthR(cand, day);
  }
  function baseNombre(desc) {
    return String(desc || '').split('|')[0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9+ ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function mismoNombre(a, b) { return !!a && !!b && (a === b || a.indexOf(b + ' ') === 0 || b.indexOf(a + ' ') === 0); }
  // «ALQUILER | NOVIEMBRE & DICIEMBRE» → [10, 11]. Sin «|» no hay etiqueta.
  function etiquetaMeses(desc) {
    var p = String(desc || '').split('|'); if (p.length < 2) return [];
    var out = [];
    p.slice(1).join(' ').split(/[\s&,]+/).forEach(function (w) { var m = C.mesDe(w); if (m >= 0 && out.indexOf(m) < 0) out.push(m); });
    return out;
  }
  // ¿Este gasto es de este recurrente? Por nombre («Alquiler» ↔ «ALQUILER | DICIEMBRE»), o por categoría si el gasto
  // tiene mes y no hay otro recurrente activo de esa categoría (un «Depósito» de alquiler sin mes no cuenta).
  function esDelRec(rec, e, recs) {
    if (!rec || !e || e.del || e.ev || e.type === 'payment') return false;
    if (mismoNombre(baseNombre(e.desc), baseNombre(rec.desc))) return true;
    if (!rec.cat || rec.cat === 'otros' || e.cat !== rec.cat || !etiquetaMeses(e.desc).length) return false;
    return (recs || [rec]).filter(function (r) { return r.active && r.cat === rec.cat; }).length <= 1;
  }
  // Meses (AAAA-MM) de los vencimientos que paga un gasto. Alquiler y expensas: manda el mes escrito (se pagan por
  // adelantado). El resto, por fecha: lo pagado hasta 17 días después de un vencimiento es de ese vencimiento.
  function mesesQuePaga(rec, e) {
    var et = C.ADELANTADO[rec.cat] ? etiquetaMeses(e.desc) : [];
    if (et.length) {
      var base = monthIdx(mk(e.date)), y = +String(e.date).slice(0, 4);
      return et.map(function (m) {
        var best = null; [-1, 0, 1].forEach(function (k) { var i = (y + k) * 12 + m; if (best === null || Math.abs(i - base) < Math.abs(best - base)) best = i; });
        return keyOf(rec.day >= 20 ? best - 1 : best);   // si vence desde el 20, el mes escrito es el que sigue al vencimiento
      });
    }
    return [mk(firstDueR(addDays(e.date, -17), rec.day))];
  }
  // → { next: primer vencimiento sin pagar, pagos: [{ venc, e }] } desde rec.next. No guarda nada.
  function conciliar(rec, entries, recs) {
    var out = { next: rec && rec.next, pagos: [] };
    if (!rec || !rec.active || !rec.next || !(rec.day > 0)) return out;
    var desde = addDays(rec.next, -70), porMes = {};
    (entries || []).forEach(function (e) {
      if (!e || !e.date || e.date < desde || !esDelRec(rec, e, recs)) return;
      mesesQuePaga(rec, e).forEach(function (m) { (porMes[m] = porMes[m] || []).push(e); });
    });
    var n = rec.next;
    for (var i = 0; i < 24 && porMes[mk(n)]; i++) { out.pagos.push({ venc: n, e: porMes[mk(n)][0] }); n = addMonthR(n, rec.day); }
    out.next = n;
    return out;
  }
  // Para el botón «Anotar»: un gasto parecido cerca del vencimiento que no sea el pago del mes anterior. Puede ser null.
  function probable(rec, entries) {
    if (!rec || !rec.next) return null;
    var prev = keyOf(monthIdx(mk(rec.next)) - 1);
    return (entries || []).filter(function (e) {
      if (!e || e.del || e.ev || e.type === 'payment' || !e.date) return false;
      if (!mismoNombre(baseNombre(e.desc), baseNombre(rec.desc)) && e.cat !== rec.cat) return false;
      var d = daysBetween(rec.next, e.date);
      return d >= -35 && d <= 25 && mesesQuePaga(rec, e).indexOf(prev) < 0;
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; })[0] || null;
  }
  // ¿Ya está anotado? El mismo servicio del mismo mes («ALQUILER | DICIEMBRE» dos veces) o el mismo vencimiento de un recurrente.
  // Solo servicios: «COTO | NOVIEMBRE» dos veces en el mes es lo normal.
  function duplicado(nuevo, entries, recs) {
    if (!nuevo || nuevo.type === 'payment' || !nuevo.date) return null;
    var vivos = (entries || []).filter(function (e) { return e && !e.del && !e.ev && e.type !== 'payment' && e.id !== nuevo.id && e.id !== nuevo.replaces && e.date && Math.abs(daysBetween(e.date, nuevo.date)) <= 75; });
    var d = String(nuevo.desc || '').trim().toUpperCase();
    if (d.indexOf('|') > 0 && SERIE_CATS[nuevo.cat]) { var igual = vivos.filter(function (e) { return String(e.desc || '').trim().toUpperCase() === d; })[0]; if (igual) return { e: igual }; }
    var rs = (recs || []).filter(function (r) { return r.active && r.day > 0 && esDelRec(r, nuevo, recs); });
    for (var i = 0; i < rs.length; i++) {
      var meses = mesesQuePaga(rs[i], nuevo);
      var otro = vivos.filter(function (e) { return esDelRec(rs[i], e, recs) && mesesQuePaga(rs[i], e).some(function (x) { return meses.indexOf(x) >= 0; }); })[0];
      if (otro) return { e: otro, rec: rs[i] };
    }
    return null;
  }
  // Descripción con el mes que paga un vencimiento: «Alquiler» que vence el 5/12 → «ALQUILER | DICIEMBRE».
  function descParaVenc(rec) {
    if (!rec || !C.ADELANTADO[rec.cat] || !rec.next) return rec ? rec.desc : '';
    var i = monthIdx(mk(rec.next)) + (rec.day >= 20 ? 1 : 0);
    return String(rec.desc).split('|')[0].trim().toUpperCase() + ' | ' + C.MESES_N[i % 12].toUpperCase();
  }

  return { series: series, aumentos: aumentos, faltantes: faltantes, suscripciones: suscripciones, meAlcanza: meAlcanza, ajusteToca: ajusteToca, aplicarAjuste: aplicarAjuste,
    conciliar: conciliar, probable: probable, duplicado: duplicado, esDelRec: esDelRec, mesesQuePaga: mesesQuePaga, descParaVenc: descParaVenc };
});

// Pruebas del Worker de notificaciones (push-worker/cuba-push.mjs) con WebCrypto de Node, sin red.
const assert = require('assert');
let n = 0; const pend = [];
function t(name, fn) { pend.push(Promise.resolve().then(fn).then(() => { n++; console.log('ok  ' + name); }, e => { console.error('FAIL ' + name + '\n  ' + (e.stack || e.message)); process.exitCode = 1; })); }
const subtle = crypto.subtle;

(async () => {
  // El Worker solo exporta su handler (Cloudflare no quiere otras exportaciones): para probar las funciones se suman acá.
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'push-worker', 'cuba-push.mjs'), 'utf8');
  const W = await import('data:text/javascript,' + encodeURIComponent(src + '\nexport { b64u, unb64u, cifrar, vapid, publicaDe, enviar };'));
  const { b64u, unb64u, cifrar, vapid, publicaDe, enviar } = W;
  const ecdhJwk = (d, pub) => { const p = unb64u(pub); return { kty: 'EC', crv: 'P-256', d, x: b64u(p.slice(1, 33)), y: b64u(p.slice(33)) }; };

  t('cifrado igual al ejemplo del RFC 8291 (sección 5)', async () => {
    const asPub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
    const asKeys = { privateKey: await subtle.importKey('jwk', ecdhJwk('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', asPub), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']),
      publicKey: await subtle.importKey('raw', unb64u(asPub), { name: 'ECDH', namedCurve: 'P-256' }, true, []) };
    const sub = { endpoint: 'https://push.example.net/x', keys: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' } };
    const body = await cifrar(sub, 'When I grow up, I want to be a watermelon', { asKeys, salt: unb64u('DGv6ra1nlYgDCS1FRnbzlw') });
    assert.strictEqual(b64u(body), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  });

  // Un «celular» de mentira: claves como las del navegador, para descifrar lo que manda el Worker.
  async function celular() {
    const k = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const auth = crypto.getRandomValues(new Uint8Array(16)), pub = new Uint8Array(await subtle.exportKey('raw', k.publicKey));
    const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: b64u(pub), auth: b64u(auth) } };
    const hk = async (salt, ikm, info, len) => new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8));
    const enc = new TextEncoder();
    sub.leer = async (body) => {
      const salt = body.slice(0, 16), idlen = body[20], asPub = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
      const ecdh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: await subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, k.privateKey, 256));
      const info = new Uint8Array([...enc.encode('WebPush: info\0'), ...pub, ...asPub]);
      const ikm = await hk(auth, ecdh, info, 32), cek = await hk(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hk(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
      const pt = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), ct));
      assert.strictEqual(pt[pt.length - 1], 2, 'delimitador de último registro');
      return JSON.parse(new TextDecoder().decode(pt.slice(0, -1)));
    };
    return sub;
  }
  async function env() {
    const k = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), j = await subtle.exportKey('jwk', k.privateKey);
    return { VAPID_JWK: JSON.stringify({ kty: 'EC', crv: 'P-256', d: j.d, x: j.x, y: j.y }), PUSH_TOKEN: 'tok-de-prueba', _pub: k.publicKey };
  }

  t('VAPID: firma ES256 válida, aud = origen del servidor de push, vence en ≤24 h', async () => {
    const e = await env(), jwk = JSON.parse(e.VAPID_JWK);
    const h = await vapid(jwk, 'https://web.push.apple.com/QGuQ/abc', null, Date.UTC(2026, 10, 29));
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h); assert.ok(m, h);
    const claims = JSON.parse(Buffer.from(unb64u(m[2])).toString());
    assert.strictEqual(claims.aud, 'https://web.push.apple.com'); assert.ok(/^https:\/\//.test(claims.sub));
    assert.ok(claims.exp - Date.UTC(2026, 10, 29) / 1000 <= 86400);
    assert.strictEqual(m[4], publicaDe(jwk)); assert.strictEqual(unb64u(m[4]).length, 65);
    assert.ok(await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, e._pub, unb64u(m[3]), new TextEncoder().encode(m[1] + '.' + m[2])), 'firma');
  });

  t('enviar: cada celular recibe el aviso cifrado y lo puede leer; las bajas vuelven como 410', async () => {
    const e = await env(), a = await celular(), b = await celular(); b.endpoint = 'https://web.push.apple.com/vieja';
    const vistos = [];
    const fake = async (url, o) => { vistos.push({ url, o }); return { status: url.includes('vieja') ? 410 : 201 }; };
    const r = await enviar(e, { subs: [a, b, { endpoint: 'http://inseguro', keys: a.keys }], title: '🐕 Cuba', body: 'Vence la VISA el vie 4 dic', url: 'https://tomgarro.github.io/cuba-gastos/', urgency: 'high' }, fake);
    assert.deepStrictEqual(r.map(x => x.status), [201, 410, 400]);
    assert.strictEqual(vistos.length, 2, 'lo inseguro ni se intenta');
    const va = vistos.find(v => v.url === a.endpoint), h = va.o.headers;
    assert.strictEqual(h['Content-Encoding'], 'aes128gcm'); assert.strictEqual(h.Urgency, 'high'); assert.ok(/^vapid t=/.test(h.Authorization));
    const msg = await a.leer(va.o.body);
    assert.deepStrictEqual([msg.title, msg.body], ['🐕 Cuba', 'Vence la VISA el vie 4 dic']);
    assert.ok(va.o.body.length < 4096, 'entra en un mensaje push');
  });

  t('rutas: sin token no manda; /claves solo mientras no hay claves; /publica', async () => {
    const e = await env(), W0 = W.default;
    const r1 = await W0.fetch(new Request('https://w.dev/send', { method: 'POST', body: '{}', headers: { authorization: 'Bearer otro' } }), e);
    assert.strictEqual(r1.status, 401);
    assert.strictEqual((await W0.fetch(new Request('https://w.dev/claves'), e)).status, 409, 'con claves cargadas no muestra otras');
    const nuevo = await W0.fetch(new Request('https://w.dev/claves'), {}); assert.strictEqual(nuevo.status, 200);
    const html = await nuevo.text(); const jwk = JSON.parse(/VAPID_JWK<\/h2><textarea[^>]*>([^<]+)/.exec(html)[1].replace(/&quot;/g, '"'));
    assert.ok(jwk.d && jwk.x && jwk.y, 'la clave generada sirve');
    const pub = await (await W0.fetch(new Request('https://w.dev/publica'), e)).json();
    assert.strictEqual(pub.publica, publicaDe(JSON.parse(e.VAPID_JWK)));
    assert.strictEqual((await W0.fetch(new Request('https://w.dev/send', { method: 'POST', body: '{}' }), {})).status, 503);
  });

  t('service worker: muestra el aviso con el ícono de Cuba y al tocarlo abre la app', async () => {
    const fs = require('fs'), vm = require('vm'), on = {}, shown = [], opened = [];
    const self = { addEventListener: (k, f) => { on[k] = f; }, registration: { scope: 'https://tomgarro.github.io/cuba-gastos/', showNotification: (t, o) => { shown.push({ t, o }); return Promise.resolve(); } },
      clients: { matchAll: () => Promise.resolve([]), openWindow: u => { opened.push(u); return Promise.resolve(); }, claim: () => Promise.resolve() }, skipWaiting: () => {} };
    vm.runInNewContext(fs.readFileSync(require('path').join(__dirname, '..', 'sw.js'), 'utf8'), { self, caches: {}, location: { origin: 'https://tomgarro.github.io' }, URL, Response, fetch: () => {} });
    let w; on.push({ data: { json: () => ({ title: '🐕 Cuba', body: 'Vence la VISA', url: 'https://tomgarro.github.io/cuba-gastos/' }) }, waitUntil: x => { w = x; } }); await w;
    assert.strictEqual(shown[0].t, '🐕 Cuba'); assert.strictEqual(shown[0].o.body, 'Vence la VISA'); assert.strictEqual(shown[0].o.icon, 'icons/icon-192.png'); assert.strictEqual(shown[0].o.badge, 'icons/badge-96.png', 'ícono chico: silueta de Cuba (Android usa solo la transparencia)');
    on.push({ data: null, waitUntil: x => { w = x; } }); await w; assert.strictEqual(shown[1].t, 'Cuba', 'aunque llegue vacío, muestra algo');
    on.notificationclick({ notification: { close() {}, data: { url: 'https://tomgarro.github.io/cuba-gastos/' } }, waitUntil: x => { w = x; } }); await w;
    assert.deepStrictEqual(opened, ['https://tomgarro.github.io/cuba-gastos/']);
  });

  await Promise.all(pend);
  console.log(n + ' pruebas del Worker de notificaciones');
})();

// Cuba · envío de notificaciones push (Web Push + VAPID). Corre en un Cloudflare Worker, sin dependencias.
//
// Por qué existe: para mandar un aviso a una PWA hay que firmarlo (VAPID) y cifrarlo (RFC 8291) antes de
// entregarlo al servidor de push de Google o Apple. Apps Script no tiene esa criptografía; un Worker sí (WebCrypto).
//
// Secretos del Worker (Settings → Variables and Secrets, tipo «Secret»). Nunca van al repo ni a la Sheet:
//   VAPID_JWK   la clave privada (JSON) que muestra /claves la primera vez
//   PUSH_TOKEN  la contraseña que Apps Script usa para pedir envíos
//
// Rutas:
//   GET  /         estado
//   GET  /claves   genera claves nuevas para copiar (solo mientras no estén cargadas)
//   GET  /publica  clave pública VAPID (la usa el celular para suscribirse)
//   POST /send     { subs: [...], title, body, url, tag, urgency }  con  Authorization: Bearer PUSH_TOKEN

const enc = new TextEncoder();
const SUB_DEFAULT = 'https://tomgarro.github.io/cuba-gastos/';

const b64u = (buf) => {
  const b = new Uint8Array(buf); let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64u = (s) => {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4)), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const concat = (...xs) => {
  const out = new Uint8Array(xs.reduce((n, x) => n + x.length, 0)); let o = 0;
  for (const x of xs) { out.set(x, o); o += x.length; }
  return out;
};

async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}

/** RFC 8291 (aes128gcm): cifra `payload` para una suscripción. `test` permite fijar sal y clave efímera (vectores del RFC). */
async function cifrar(sub, payload, test) {
  const uaPublic = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  if (uaPublic.length !== 65 || auth.length !== 16) throw new Error('suscripción inválida');
  const as = test && test.asKeys ? test.asKeys : await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const ikm = await hkdf(auth, ecdh, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = test && test.salt ? test.salt : crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const data = typeof payload === 'string' ? enc.encode(payload) : payload;
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(data, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);   // 4096
  return concat(salt, rs, new Uint8Array([65]), asPublic, ct);
}

/** Clave pública VAPID (65 bytes, sin comprimir) a partir de la privada en JWK. */
const publicaDe = (jwk) => b64u(concat(new Uint8Array([4]), unb64u(jwk.x), unb64u(jwk.y)));

/** Cabecera Authorization de VAPID (RFC 8292) para el origen del servidor de push. */
async function vapid(jwk, endpoint, sub, ahora) {
  const aud = new URL(endpoint).origin, exp = Math.floor((ahora || Date.now()) / 1000) + 12 * 3600;
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp, sub: sub || SUB_DEFAULT })));
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: jwk.d, x: jwk.x, y: jwk.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + body));
  return 'vapid t=' + head + '.' + body + '.' + b64u(sig) + ', k=' + publicaDe(jwk);
}

const okEndpoint = (e) => { try { const u = new URL(e); return u.protocol === 'https:' && e.length < 1000; } catch (x) { return false; } };

/** Manda un aviso a cada suscripción. Devuelve el código de cada una (201 = entregado; 404/410 = ya no existe). */
async function enviar(env, msg, fetchFn) {
  const jwk = JSON.parse(env.VAPID_JWK), f = fetchFn || fetch;
  const payload = JSON.stringify({ title: String(msg.title || 'Cuba').slice(0, 80), body: String(msg.body || '').slice(0, 600), url: String(msg.url || SUB_DEFAULT).slice(0, 300), tag: String(msg.tag || '').slice(0, 60) });
  const subs = (msg.subs || []).slice(0, 20);
  return Promise.all(subs.map(async (s) => {
    if (!s || !okEndpoint(s.endpoint) || !s.keys) return { endpoint: s && s.endpoint, status: 400 };
    try {
      const r = await f(s.endpoint, { method: 'POST', body: await cifrar(s, payload), headers: {
        Authorization: await vapid(jwk, s.endpoint, env.VAPID_SUB), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
        TTL: '86400', Urgency: msg.urgency === 'high' ? 'high' : 'normal' } });
      return { endpoint: s.endpoint, status: r.status };
    } catch (e) { return { endpoint: s.endpoint, status: 0, error: String(e && e.message || e).slice(0, 120) }; }
  }));
}

const json = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
const iguales = (a, b) => { a = String(a || ''); b = String(b || ''); if (!a || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

async function claves() {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const j = await crypto.subtle.exportKey('jwk', k.privateKey);
  const jwk = JSON.stringify({ kty: 'EC', crv: 'P-256', d: j.d, x: j.x, y: j.y }), token = b64u(crypto.getRandomValues(new Uint8Array(32)));
  const caja = (n, v) => '<h2>' + n + '</h2><textarea readonly onclick="this.select()">' + v + '</textarea>';
  return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Cuba · claves</title>' +
    '<style>body{font:16px system-ui;max-width:640px;margin:24px auto;padding:0 16px}textarea{width:100%;height:80px;font:13px monospace}</style>' +
    '<h1>🐕 Claves de Cuba</h1><p>Copiá cada valor en <b>Settings → Variables and Secrets → Add</b>, tipo <b>Secret</b>, con este nombre exacto. ' +
    'No los mandes por chat ni los guardes en otro lado. Si recargás esta página salen otras: usá las de una sola vez.</p>' +
    caja('VAPID_JWK', jwk) + caja('PUSH_TOKEN', token) + '<p>El PUSH_TOKEN lo vas a pegar también en la Sheet (🐕 Cuba → Conectar notificaciones).</p>',
  { headers: { 'content-type': 'text/html;charset=utf-8', 'cache-control': 'no-store' } });
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url), listo = !!(env.VAPID_JWK && env.PUSH_TOKEN);
    if (req.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' } });
    if (req.method === 'GET' && u.pathname === '/') return json({ ok: true, cuba: 'push', configurado: listo });
    if (req.method === 'GET' && u.pathname === '/claves') return env.VAPID_JWK ? json({ ok: false, error: 'Ya hay claves cargadas. Para cambiarlas, borrá VAPID_JWK y PUSH_TOKEN del Worker.' }, 409) : claves();
    if (req.method === 'GET' && u.pathname === '/publica') {
      if (!env.VAPID_JWK) return json({ ok: false, error: 'Falta VAPID_JWK' }, 503);
      return json({ ok: true, publica: publicaDe(JSON.parse(env.VAPID_JWK)) });
    }
    if (req.method === 'POST' && u.pathname === '/send') {
      if (!listo) return json({ ok: false, error: 'Faltan los secretos del Worker' }, 503);
      if (!iguales((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''), env.PUSH_TOKEN)) return json({ ok: false, error: 'no_autorizado' }, 401);
      let msg; try { msg = await req.json(); } catch (e) { return json({ ok: false, error: 'json' }, 400); }
      return json({ ok: true, resultados: await enviar(env, msg) });
    }
    return json({ ok: false, error: 'ruta' }, 404);
  }
};

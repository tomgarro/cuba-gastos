/* Tom Kit · push + error reports, in the app (v1.0).
   Load this file with defer and, before it, set:
     window.TOM_PUSH = { worker: 'https://tom-push.YOUR-USER.workers.dev', app: 'cuba' };
   (This file never contains a closing script tag, so it can also be inlined in single-file apps.)

   TomPush.enable('tom')   → asks permission (call it from a button tap) and subscribes this device as "tom".
   TomPush.disable()       → unsubscribes.
   TomPush.state()         → 'on' | 'off' | 'denied' | 'unsupported' | 'install-first' (iPhone: add to Home Screen first)
   Errors: uncaught errors and rejected promises are sent to tom-push /error (max 5 per page load),
   which pushes them to Tom's phone once per distinct error. Set TOM_PUSH.errors = false to turn it off. */
(function () {
  'use strict';
  var cfg = window.TOM_PUSH || {};
  var version = (document.querySelector('meta[name="app-version"]') || {}).content || '';
  function post(path, body, beacon) {
    if (!cfg.worker || !cfg.app) return Promise.resolve(null);
    var url = cfg.worker.replace(/\/$/, '') + path, data = JSON.stringify(Object.assign({ app: cfg.app }, body));
    if (beacon && navigator.sendBeacon) { try { navigator.sendBeacon(url, new Blob([data], { type: 'text/plain' })); return Promise.resolve(true); } catch (e) {} }
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: data, keepalive: true })
      .then(function (r) { return r.json(); }).catch(function () { return null; });
  }
  function b64ToBytes(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    var bin = atob(s + '='.repeat((4 - s.length % 4) % 4)), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  var ios = /iP(hone|ad|od)/.test(navigator.userAgent);
  var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  function supported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }

  var api = window.TomPush = {
    state: function () {
      if (ios && !standalone) return Promise.resolve('install-first');
      if (!supported()) return Promise.resolve('unsupported');
      if (Notification.permission === 'denied') return Promise.resolve('denied');
      return navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription(); })
        .then(function (s) { return s ? 'on' : 'off'; });
    },
    enable: function (person) {
      if (!supported()) return Promise.reject(new Error(ios && !standalone ? 'install-first' : 'unsupported'));
      return Notification.requestPermission().then(function (p) {
        if (p !== 'granted') throw new Error('denied');
        return fetch(cfg.worker.replace(/\/$/, '') + '/vapid').then(function (r) { return r.json(); });
      }).then(function (j) {
        return navigator.serviceWorker.ready.then(function (reg) {
          return reg.pushManager.getSubscription().then(function (old) {
            return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(j.key) });
          });
        });
      }).then(function (sub) {
        return post('/subscribe', { person: person || 'all', subscription: sub.toJSON() });
      });
    },
    disable: function () {
      return navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription(); }).then(function (s) {
        if (!s) return null;
        return post('/unsubscribe', { endpoint: s.endpoint }).then(function () { return s.unsubscribe(); });
      });
    }
  };

  if (cfg.errors !== false) {
    var sent = 0, seen = {};
    var report = function (message, where) {
      message = String(message || '').slice(0, 200);
      if (!message || seen[message] || sent >= 5) return;
      seen[message] = 1; sent++;
      post('/error', { version: version, message: message, where: String(where || '').slice(0, 120) }, true);
    };
    window.addEventListener('error', function (e) {
      if (!e.message) return;                      // failed <img>/<script> loads: not code errors
      report(e.message, (e.filename || '').split('/').pop() + ':' + (e.lineno || ''));
    });
    window.addEventListener('unhandledrejection', function (e) {
      var r = e.reason; report(r && (r.message || r), 'promise');
    });
    api.report = report;
  }
})();

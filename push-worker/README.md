# Worker de notificaciones (Cloudflare)

Cuba avisa con las notificaciones de la propia app (Web Push). Cada aviso tiene que salir **firmado** (VAPID) y **cifrado** (RFC 8291) hacia el servidor de push de Google (Android) o Apple (iPhone). Apps Script no sabe hacer esa criptografía; este Worker sí. Es un solo archivo, sin dependencias, y el plan gratis de Cloudflare sobra.

```
Apps Script (disparador diario o un gasto nuevo)
   │  POST /send  con el PUSH_TOKEN
   ▼
Worker «cuba-push» en Cloudflare  ── firma + cifra ──►  servidor de push  ──►  notificación en el celu
```

## Instalarlo (una sola vez)

1. Creá una cuenta gratis en Cloudflare (dash.cloudflare.com).
2. **Workers & Pages → Create → Create Worker.** Nombre: `cuba-push`. **Deploy.**
3. **Edit code**: borrá todo, pegá el contenido de `cuba-push.mjs` y tocá **Deploy**.
4. Abrí `https://cuba-push.TU-USUARIO.workers.dev/claves`. Muestra dos valores nuevos: `VAPID_JWK` y `PUSH_TOKEN`.
5. En el Worker: **Settings → Variables and Secrets → Add**, tipo **Secret**, uno por cada valor, con ese nombre exacto. No los mandes por chat ni los guardes en otro lado.
6. En la Sheet: **🐕 Cuba → Conectar notificaciones (Cloudflare)**. Pegá la dirección del Worker y el `PUSH_TOKEN`.
7. En cada celular: **Cuba → Ajustes → Notificaciones → Activar**. En iPhone, con Cuba agregada a la pantalla de inicio y abierta desde ahí.

Con las claves cargadas, `/claves` ya no muestra nada.

## Rutas

| Ruta | Qué hace |
|---|---|
| `GET /` | Estado (`configurado: true` cuando tiene los dos secretos). |
| `GET /claves` | Genera claves nuevas para copiar, solo mientras no estén cargadas. |
| `GET /publica` | Clave pública VAPID. Apps Script la guarda y el celular la usa para suscribirse. |
| `POST /send` | `{ subs, title, body, url, urgency }` con `Authorization: Bearer PUSH_TOKEN`. Devuelve el estado de cada celular (201 entregado; 404/410 ya no existe y Apps Script lo borra). |

## Cambiar las claves

Borrá los dos secretos del Worker, volvé al paso 4 y corré de nuevo **Conectar notificaciones**: las suscripciones viejas se borran y cada celular vuelve a tocar **Activar**.

## Pruebas

`tests/push.test.js` cifra con el ejemplo del RFC 8291 y da el mismo resultado byte por byte, verifica la firma VAPID, descifra lo que recibiría un celular y prueba las rutas. Corre con `npm test`.

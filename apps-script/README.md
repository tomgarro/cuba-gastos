# Backend (Google Apps Script)

`Code.gs` es todo el backend: se pega tal cual en el editor de Apps Script ligado a la Google Sheet. Lo prueba `tests/backend.test.js` (el mismo archivo, sobre una Sheet simulada) y `tests/e2e-sheets.js` (dos celulares contra ese backend).

## Publicarlo (una sola vez)

1. En la Sheet: **Extensiones → Apps Script**. Borrá lo que haya, pegá el contenido de `Code.gs` y guardá.
2. **Implementar → Nueva implementación → Aplicación web.** *Ejecutar como:* **yo**. *Quién tiene acceso:* **Cualquier persona**. Autorizá los permisos que pide. (El acceso real lo controla el token; la otra persona no necesita acceso al script.)
3. Volvé a la Sheet y recargá la página: aparece el menú **🐕 Cuba → Link para emparejar celulares**. La primera vez pide pegar la URL de la app web (en Implementar → Administrar implementaciones → Copiar); se guarda sola. Apps Script no la puede averiguar: la que da es la de prueba y no sirve.
4. Abrí ese link **una vez en cada celular** (mandalo por un chat privado: lleva la clave). La app guarda la conexión y borra el link de la barra de direcciones.

Para desconectar celulares: **🐕 Cuba → Cambiar token** (los celulares tienen que abrir el link nuevo). Si cambiás `Code.gs`, hay que **Implementar → Administrar implementaciones → editar → Nueva versión**.

## Qué hace cumplir (no solo la app)

- Montos en centavos enteros, moneda `ARS`/`USD`, el reparto suma exacto al monto y nombra a personas que existen.
- `Movimientos` solo crece: lo único que se modifica de una fila es `anulado`. Editar = nuevo movimiento con `reemplaza_id` + el viejo anulado, en el mismo pedido; si el viejo ya cambió desde otro celular responde `conflicto`.
- Reintentar un pedido no duplica (idempotente por `id`). Un pedido inválido no escribe nada.
- Personas: se crean y se renombran, nunca se borran.
- `LockService` en cada pedido. El esquema de la Sheet se verifica antes de escribir.

## Protocolo

`POST` a la URL `/exec`, `Content-Type: text/plain` (así el navegador no hace preflight CORS), cuerpo JSON `{ token, action, ... }`. Respuesta `{ ok: true, ... }` o `{ ok: false, error, message }`.

| action | datos | hace |
|---|---|---|
| `ping` | | verifica token y esquema |
| `read` | | personas, sueldos, recurrentes, movimientos, lotes, categorías y config |
| `savePersonas` | `personas: [{id, nombre, color?, alias?, estado?}]` | alta o actualización |
| `saveSueldo` | `sueldo: {id, persona_id, desde, monto_centavos, moneda, nota?, creado_por?}` | agrega un sueldo (solo se agregan; vigente = mayor `desde` ≤ fecha) |
| `saveRecurrente` | `recurrente: {id, descripcion, monto_estimado_centavos, moneda, dia_mes, categoria, pagador_id, proximo_vencimiento, activo}` | alta o edición en el lugar (en edición alcanza con mandar `id` y lo que cambia) |
| `addMovimientos` | `movimientos: [...]`, `lote?` | agrega (máx. 500) |
| `anularMovimientos` | `ids: [...]` | marca `anulado` |
| `undoLote` | `lote_id` | anula todo el lote y lo marca `deshecho` |

El token vive solo en *Propiedades del script* (`CUBA_TOKEN`). Nunca en la Sheet ni en el repo. Lo mismo para la clave de Gemini, el token de Mercado Pago y el de las notificaciones.

## Avisos de vencimientos (v0.6)

Menú **🐕 Cuba → Activar avisos de vencimientos**: pide los mails, crea un disparador diario (9 h, Buenos Aires) y manda un mail de prueba. Avisa una vez por etapa de cada vencimiento (faltan ≤3 días / vence hoy / vencido). Al celu no van montos; el mail sí lleva el monto aproximado. Si ningún canal sale, reintenta al día siguiente. Los mails viven en Propiedades del script (`CUBA_MAILS`), nunca en el repo.

## Notificaciones en el celu (v0.27)

Son las notificaciones de la propia app (Web Push), sin apps aparte. Las firma y cifra un Worker de Cloudflare (`push-worker/`, guía paso a paso en `push-worker/README.md`).

- **🐕 Cuba → Conectar notificaciones (Cloudflare)**: pide la dirección del Worker y el `PUSH_TOKEN`, verifica que respondan y guarda `CUBA_PUSH_URL`, `CUBA_PUSH_TOKEN` y `CUBA_PUSH_PUBLICA` en Propiedades. Borra lo que quedaba de ntfy.
- En cada celular: **Ajustes → Notificaciones → Activar**. La suscripción se guarda en `CUBA_PUSH_SUBS` (máx. 4 celulares por persona) y la app la renueva una vez por día. Si el servidor de push dice que un celular ya no existe (404/410), se borra solo.
- **🐕 Cuba → Probar avisos** manda una prueba a cada persona y dice a quién le falta activarlas.

| Acción | Qué hace |
|---|---|
| `pushConfig` | Devuelve la clave pública VAPID (o vacío si no se conectó Cloudflare). |
| `pushSuscribir` | Guarda la suscripción de un celular para una persona. |
| `pushBaja` | Borra una suscripción. |
| `pushProbar` | Manda un aviso de prueba a los celulares de una persona. |

Además, cada vez que alguien anota un gasto o pago (hasta 3 por pedido; no importaciones ni ediciones) el otro recibe «Tomi anotó Super» en su celu, sin monto. Si el aviso falla, el gasto se guarda igual.

## Categorías con Gemini (v0.8)

Menú **🐕 Cuba → Guardar clave de Gemini**: la clave se escribe en un cuadro y queda solo en *Propiedades del script* (`GEMINI_API_KEY`; modelo opcional en `GEMINI_MODEL`, por defecto `gemini-3.5-flash-lite`). Viaja en un encabezado, nunca en la URL ni en la Sheet.

| Acción | Qué hace |
|---|---|
| `categorizar` | Hasta 150 descripciones: primero la memoria `Comercios`, después Gemini solo para lo desconocido (una consulta por comercio). Le llegan descripción y monto; nunca nombres ni sueldos. No toma el candado. |
| `etiquetar` | Agrega filas a `Etiquetas` (idempotente por id). Una etiqueta manual aprendida actualiza `Comercios`. |
| `aprender` | Guarda una regla de comercio cuando la persona corrige la categoría al anotar un gasto. |

## Resumen mensual por mail (v0.10)

- **🐕 Cuba → Mandarme un resumen de ejemplo**: te manda solo a vos el resumen del mes en curso (o del anterior si todavía no hay gastos), para ver cómo queda.
- **🐕 Cuba → Activar resumen mensual**: crea un disparador el día 1 de cada mes (9 h, Buenos Aires) que manda el resumen del mes que terminó a los mails de los avisos (`CUBA_MAILS`).
- Lleva total y cantidad de gastos por moneda, barras por categoría, comparación con el mes anterior y un tip sacado de los números. **No lleva sueldos ni saldos** (esos viven en el cierre de la app).
- El remitente es la cuenta dueña del script, con el nombre «Cuba 🐕». Apps Script no permite un no-reply real salvo en Google Workspace. La imagen de Cuba se carga desde GitHub Pages (`assets/cuba/mail_feliz.png`).


## Resúmenes de tarjeta (v0.11)

| Acción | Qué hace |
|---|---|
| `aprenderResumen` | Guarda en `ReglasResumen` si un comercio es compartido o personal (y aprende su categoría si es compartido). |
| `registrarResumen` | Anota en `Resumenes` que se subió un resumen (idempotente). |

**Pagar los dólares con dólares (v0.26).** Si el resumen tiene consumos en USD, la app muestra cuánto comprar y pagar en dólares y cuánto pagar en pesos (el total menos la percepción `DB.RG 5617`), y lo deja en Inicio hasta «Ya lo pagué». Los montos quedan solo en ese celular; en `Resumenes` se guarda `paga_usd = si`. El disparador diario le manda una notificación a quien lo subió (o un mail) un recordatorio a ≤3 días del vencimiento y otro el mismo día, sin montos. Estado en la propiedad `CUBA_AVISOS_USD`. Si el resumen anterior se pagó en dólares y no aparece la devolución `CR.RG 5617`, avisa para reclamarla.

El PDF se lee en el celular (no sale de ahí); a Gemini solo va descripción y monto de lo que Cuba no reconoce. Si el resumen no se sube cuando el banco suele haberlo publicado, el disparador diario le avisa con una notificación a quien lo sube (si no le llega, por mail).

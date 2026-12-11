# Arquitectura

```
Celular (PWA en GitHub Pages)
   │  POST JSON (texto plano, sin preflight CORS)
   ▼
Google Apps Script  ──►  Google Sheet (única base de datos)
   │   │                    pestañas: ver ESQUEMA_SHEET.md
   │   ├──► Gemini Flash-Lite   (clave en Script Properties)
   │   ├──► tom-push (Worker compartido de Cloudflare) ──► servidor de push de Google/Apple ──► notificación en el celu
   │   └──► MailApp             (avisos de respaldo y resumen mensual)
   └──► Drive                   (PDF de cierres, comprobantes)
```

## Decisiones y por qué

- **Sheet como base:** la pareja puede ver y editar datos desde ahí. Costo: no valida datos por sí sola. Se mitiga con validación de datos, rangos protegidos y una pestaña de movimientos que solo se agrega.
- **Apps Script como backend:** vive dentro de la Sheet, guarda la clave de Gemini lejos del frontend y manda mails y avisos sin servidor aparte.
- **Límites de Sheets API:** 60 lecturas y 60 escrituras por minuto por usuario por proyecto. Sobra para una pareja; igual se escribe en lotes y se reintenta con espera creciente.
- **Concurrencia:** `LockService` en Apps Script para que dos cargas simultáneas no se pisen.

## Autenticación (riesgo abierto)

Un Web App de Apps Script publicado como «cualquiera con el link» es público. Propuesta: **token por dispositivo** guardado en Script Properties y en el almacenamiento local del celular (emparejado una vez). Si el token se filtra, se rota. Alternativa más fuerte si hiciera falta: función intermedia con login de Google.

## Personas y alias

- Cada persona tiene ID fijo, nombre visible, lista de alias, color y estado (activa/archivada). Los movimientos apuntan al ID, nunca al nombre.
- Importar pasa por una pantalla de mapeo: cada nombre del CSV se asigna a una persona existente o nueva. Sugerencias por normalización (sin tildes ni mayúsculas) y parecido; nunca se fusiona sola. Los alias confirmados se guardan.
- **Fusionar:** reasigna quién pagó y a quién le toca en todos los movimientos, junta partes repetidas y archiva la sobrante. Antes de aplicar muestra saldos antes y después.
- **Quitar:** archivar si hay movimientos; eliminar solo si no hay ninguno.

## Reparto proporcional a sueldos

- Los sueldos se cargan con fecha de vigencia (aumentos, ajustes por inflación).
- El porcentaje de cada persona = su sueldo vigente a la fecha del gasto ÷ suma de los sueldos vigentes. El resto de centavos se asigna por mayor resto, así el reparto suma exacto.
- Un gasto nuevo no reescribe los viejos: cada movimiento guarda su reparto calculado.
- Excepciones (igual, porcentaje elegido, montos): se marcan explícitamente en el gasto, con motivo opcional.

## Categorización

1. Memoria de comercios (patrón → categoría): instantánea y gratis.
2. Gemini Flash-Lite para lo desconocido, con salida estructurada: categoría de la lista, comercio normalizado y confianza.
3. Cola de dudosos: lo de baja confianza espera confirmación; cada corrección actualiza la memoria.

Privacidad: la plataforma gratuita de Gemini puede usar los datos para mejorar sus productos; la paga no. Por eso plan pago y envío mínimo (descripción y monto).

## Notificaciones

- **Web Push de la PWA (desde v0.27):** canal principal. Reemplaza a ntfy (v0.6–v0.26). En Android funciona desde Chrome. En iPhone solo con la app agregada a la pantalla de inicio, iOS 16.4 o superior, y con el permiso pedido tras un toque.
- **Por qué un Worker de Cloudflare:** cada aviso se firma (VAPID, ES256) y se cifra (RFC 8291) antes de entregarlo al servidor de push. Apps Script no tiene esa criptografía; un Worker sí (WebCrypto), gratis y sin dependencias. Se descartó Firebase: suma una librería a la app y más configuración.
- **Qué Worker (desde el 2026-12-10):** tom-push, el Worker compartido de todas las apps de Tom (`mothership/kit/push/`). Reemplazó a cuba-push sin tocar el código: Apps Script le sigue mandando `{subs:[…]}` con el token de Cuba, y tom-push responde igual. Se conecta desde la Sheet con «Conectar notificaciones (Cloudflare)». Al cambiar la clave pública, Apps Script borra las suscripciones viejas y cada celular reactiva una vez. El mapa de todas las apps y Workers está en `mothership/kit/ARCHITECTURE.md`.
- **Dónde vive cada cosa:** la clave privada VAPID y los tokens son secretos de tom-push. Apps Script guarda en Propiedades la URL del Worker, el token de Cuba y las suscripciones de cada celular (`CUBA_PUSH_*`). Nada de esto va a la Sheet ni al repo.

```mermaid
sequenceDiagram
  participant C as Cuba (celu)
  participant A as Apps Script
  participant T as tom-push
  participant P as Google / Apple
  participant O as Celu de la otra persona
  C->>A: pushConfig
  A-->>C: clave pública
  C->>A: pushSuscribir (persona + suscripción)
  Note over A: guarda hasta 4 celulares por persona en Propiedades
  C->>A: carga un gasto
  A->>T: /send {subs de la otra persona, título, texto} + token de Cuba
  T->>P: un aviso cifrado por celular
  P->>O: «Tomi anotó Super»
  T-->>A: resultado por celular
  Note over A: borra los que respondieron 404/410
```
- **Respaldo:** si a una persona no le llega el push, los avisos de resúmenes y de dólares salen por mail.

## Mercado Pago (futuro)

Dos caminos: consultar sus reportes cada cierto tiempo desde Apps Script, o recibir avisos instantáneos (webhooks). Apps Script no permite leer los encabezados de una petición entrante, lo que complica validar la firma de los webhooks: para ese camino conviene una función aparte. Pendiente confirmar que la API de reportes sirva con una cuenta personal.

## Cola de envíos (v0.13)

Todo lo que se anota (gastos, borrados, sueldos, recurrentes, categorías, deshacer, resúmenes) se aplica al instante en el celular y se manda a la Sheet por una cola (`Outbox`) guardada en `localStorage` (`cuba:outbox`). Sale en orden; si no hay señal o el backend está ocupado reintenta solo (cada 6 s y al volver la conexión); si el backend rechaza un pedido avisa y vuelve a leer la Sheet. Los pedidos son idempotentes (mismo id = no se duplica). Mientras hay envíos pendientes no se relee la Sheet (para no pisar lo recién anotado). La lectura usa `rev` (contador de cambios + largo de pestañas): si no cambió nada responde `unchanged` sin bajar la Sheet; cada 10 min se hace una lectura completa.

## Avisos y proyecciones (v0.15)
`src/avisos.js` (puro, con tests) calcula en el celular, sin mandar nada afuera: aumentos («la luz subió 23 %»), faltantes («no cargaste el agua»), suscripciones con costo anual, «¿me alcanza?» (tu sueldo menos tu parte de lo compartido y de lo que vence) y el ajuste por índice de recurrentes. También concilia los recurrentes con lo anotado (`conciliar`, `duplicado`, `probable`): el vencimiento ya pago se corre solo, «Anotar» se fija antes de cargar y un servicio repetido del mismo mes pide confirmación. `vencimientoReal_` en `Code.gs` replica la misma regla para los avisos (hay prueba de paridad). Cada persona ve solo su sueldo. La calculadora de reparto usa los sueldos vigentes y no anota nada.

## Compartir comprobantes (v0.16)
- **Android y escritorio (app instalada):** «Compartir → Cuba». El manifiesto declara `share_target` (POST multipart); el service worker guarda lo recibido en el caché `cuba-share`, redirige a `?share=1` y la app lo lee una sola vez y lo borra.
- **iPhone:** iOS no tiene Web Share Target. Se usa **+ → 📎 Leer un comprobante** (elige la captura o foto de la galería).
- **Texto y PDF** se leen en el celular (`src/compartir.js`), sin mandar nada afuera.
- **Imágenes:** solo con un OK explícito cada vez («Sí, leerla»). Se achican a 1280 px y se mandan al backend (`leerComprobante`), que le pide a Gemini únicamente comercio, monto, moneda y fecha. La imagen se descarta al responder: no se guarda en la Sheet, el repo ni el caché. Lo leído abre el formulario de gasto para revisar; nunca se guarda solo.

## Preguntarle a Cuba (v0.17)
- **Inicio → 💬 Preguntale a Cuba** abre una hoja con Cuba animada: *escucha* (`escucha_a/b`), *olfatea* (`olfatea_a/b`) y *responde* (`responde_a/b`) o *no encuentra* (`no_encuentra`). Cada pose usa su sprite si existe y, si falta, uno de repuesto (`tranquilo`, `feliz`, `alerta`), así que funciona hoy y mejora solo cuando se sumen los `.webp` a `assets/cuba/`.
- `src/preguntas.js` (puro, con tests) entiende la pregunta en el celular (total por categoría y período, lo último de una categoría, quién le debe a quién, en qué se gasta más) y la contesta con las cuentas locales: sin eventos, sin anulados y sin mezclar monedas.
- Si no la entiende, el backend (`entenderPregunta`) le pide a Gemini que la traduzca a una consulta `{tipo, categoria, mes}`. A Gemini va **solo el texto de la pregunta**, con nombres y alias reemplazados por «PERSONA» y sin números largos; nunca ve movimientos ni montos. Lo que vuelve se valida de nuevo en la app. Solo lee: no mueve el contador de cambios ni frena las cargas.

## Personal (v0.19)
- Decisión: la privacidad frente a la otra persona se logra con **cifrado en el cliente**, no con permisos (la Sheet es una sola y el token es compartido). Clave de 256 bits por persona, generada en el celular, guardada solo en `localStorage` y respaldada con un código de recuperación (base32, 13 grupos, con dígito de control).
- La Sheet guarda eventos cifrados en la pestaña `Personal`; el modo local no sincroniza. Si se pierde la clave, los datos de la Sheet no se pueden recuperar: es a propósito.
- `src/personal.js` (cifrado, carga rápida, cuotas exactas, estadísticas, duplicados, rarezas, `.ics`) tiene `tests/personal.test.js`; el flujo completo con dos celulares está en `tests/e2e-personal.js`.
- Lo que Gemini ve no cambia: nada de Personal se manda afuera.

## Ideas con Gemini (v0.20)

`src/ia.js` (CubaIA) hace lo local: separar gastos dictados, suscripciones, ¿es caro?, cuota de una compra, agregados del mes y reparto de un ticket. Gemini solo entra por tres acciones del Apps Script: `leerTicket` (foto → ítems), `entenderGastos` (frase → gastos) e `iaTexto` (carta, explica, regalos, compra, caro). A `iaTexto` solo viajan números agregados y conceptos: nunca nombres, sueldos ni movimientos sueltos de Personal.

## Compra con amigos (retirada en v0.23)

Se sacó de la app: estaba bien armada pero mal pensada para el uso real. No había nada en el backend: vivía en Personal, cifrada en el celu. Los eventos viejos (`d` deuda, `r` cobro, `h` alias) quedan dormidos en la Sheet y la app los ignora; los gastos «solo mi parte» que ya se habían guardado siguen como gastos comunes de Personal. El «Ticket por ítems» del gasto compartido sigue igual.

## Mercado Pago (v0.22 → v0.23)

La API de pagos (`/v1/payments/search`) no ve la billetera común, así que desde v0.23 Apps Script solo hace dos GET de lectura: `/v1/account/release_report/list` («Dinero en cuenta») y `/v1/account/settlement_report/list` («Liquidaciones»), más la descarga de los CSV ya generados (los que programás en Mercado Pago → Reportes). La acción `mpReportes` exige el código de enlace; el token vive solo en las Propiedades del script. La app lee los CSV, anota los gastos en Personal (cifrado) y deja «para revisar» los retiros y las transferencias. Desde v0.24 también **pide el reporte** cuando no hay uno reciente: los reportes que armás en la web de Mercado Pago no aparecen en la API, así que Apps Script hace `POST /v1/account/release_report` (período desde la última sincronización) y, si la cuenta no tiene configuración de reportes, `POST /v1/account/release_report/config` con las columnas que lee la app. Esa es la **única escritura permitida**: `mpPost_` rechaza cualquier otra ruta y `secretos.test.js` lo verifica. Nunca mueve plata, ni crea pagos, transferencias o retiros. Si el reporte tarda, la app lo vuelve a mirar sola (hasta 3 veces) y no se pide otro durante 10 minutos.

## Mercado Pago por CSV (v0.23)

La API solo ve lo que pasa por una integración (ventas, QR de cobro), no la billetera común: por eso el camino principal es importar el reporte CSV de Mercado Pago desde Personal. El lector (`leerCSVMP`, en `personal.js`) detecta el separador, la fila de títulos y las columnas por nombre (español o inglés), acepta importes con coma o punto y arma el id con el número de operación. Mismo número = mismo movimiento (`mp<id>`), así que se pueden subir reportes que se pisan sin duplicar; si no hay número de operación, el id sale de fecha, monto y descripción. Antes de importar se muestra una vista previa; la importación se puede deshacer (anula esos gastos, el historial queda). Lo que entra (ingresos) se ignora; las transferencias enviadas quedan «para revisar». La conexión por API sigue disponible para quien ya la conectó.

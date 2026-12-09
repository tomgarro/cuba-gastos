# Roadmap

Orden por dependencia. Marcar a medida que se completa.

## Fase 0 · Base (en curso)
- [x] Prototipo: gastos, pagos, saldos, cierre, importar y exportar Splitwise, mascota
- [x] PWA instalable (manifest, service worker, íconos)
- [x] Repo en GitHub y publicación en GitHub Pages
- [x] Google Sheet con el esquema de `ESQUEMA_SHEET.md`
- [x] Apps Script: leer y escribir movimientos, token, bloqueo de concurrencia (`apps-script/Code.gs`; falta publicarlo, ver su README)
- [x] Adaptador de almacenamiento «Sheets» en la app (datos compartidos entre celulares; solo online)

## Fase 1 · Personas, importaciones y justicia
- [x] Personas con ID fijo, alias, archivar, fusionar con vista previa
- [x] Importar Splitwise con pantalla de mapeo de nombres
- [x] Importaciones por lote: deshacer y cambiar moneda del lote
- [x] Sueldos con fecha y reparto proporcional por defecto (igual, porcentaje o excepción marcada)
- [x] Notificaciones al subir un gasto (ntfy en v0.6; notificaciones de la app vía Cloudflare desde v0.27)

## Fase 2 · Inteligencia
- [x] Categorización: memoria de comercios, Gemini Flash-Lite, cola de dudosos
- [x] Presupuestos por categoría con semáforo (en Personal, v0.19; falta el tope de los gastos compartidos)
- [x] Gastos recurrentes y vencimientos («Por pagar» en Inicio, monto que se actualiza y aviso de suba)
- [x] Calendario `.ics` de vencimientos (botón en Recurrentes, v0.19)
- [x] Detector de anomalías y duplicados (en Personal, v0.19; falta aplicarlo a lo compartido)
- [ ] Notificaciones web (Android y iPhone con la app instalada)

## Fase 3 · Todo lo demás
- [ ] Compartir comprobantes a Cuba (Android) y subir capturas
- [x] Importar resúmenes de tarjeta (PDF o texto): solo lo compartido, con reglas que Cuba aprende y aviso si falta subir uno
- [ ] Resumen semanal y mail mensual con tips basados en hábitos propios
- [x] Metas de ahorro personales con aportes (v0.19); falta la versión compartida con aporte proporcional
- [ ] Cierre con doble confirmación y PDF mensual a Drive
- [x] Gastos privados por persona: pestaña Personal cifrada (v0.19); falta «gasto sorpresa» compartido
- [ ] Modo asado o viaje: grupos temporales, link de pago, cotización al día del gasto
- [ ] Guardar recibos de sueldo y datos en Drive
- [x] Animaciones de Cuba con los assets de `ASSETS_CUBA.md` (poses por pantalla y aventuras en Inicio, v0.18)

## Fase 4 · Integraciones
- [ ] Mercado Pago
- [ ] Bancos: solo importación de resúmenes

- v0.6: avisos de vencimientos por mail + notificación nativa (ntfy).
- v0.6.2: importación de Splitwise con mapeo de nombres, moneda del lote y Deshacer desde Ajustes.

- v0.19: pestaña Personal. Cada uno lleva su economía propia, cifrada con AES-GCM en el celular (la clave nunca sale; código de recuperación de 13 grupos). A la Sheet llegan bloques ilegibles en la pestaña `Personal`. Incluye carga rápida (voz, «ayer», «u$s», cuotas), topes con semáforo, «¿me alcanza?» con el sueldo vigente, metas, duplicados y rarezas, pasar a compartido, CSV y los consumos no compartidos de un resumen de tarjeta.
- Pendiente por depender de datos o permisos tuyos: Mercado Pago (reportes/credenciales), PDF del cierre a Drive con doble confirmación y recibos de sueldo en Drive (piden permisos de Drive en el Apps Script), notificaciones web (las cubre ntfy), resumen semanal.

## v0.20 · Ideas con Gemini (hecho)

- Voz libre con varios gastos en una frase («café 3 mil, taxi 4500»): primero lo entiende la app sola; si no puede, Gemini (sin nombres). Hoja de confirmación; en Personal entra directo.
- Ticket por ítems (🧾): cada ítem va a «los dos», «yo» (a Personal) o «el otro» (gasto 100 % suyo). Sirve también dentro de un evento (modo asado/viaje). Con 2 personas es esto; los grupos y el link de pago no aplican.
- Detective de suscripciones en Recurrentes, ¿es caro? (contra tu historial + opinión de Cuba), antes de comprar (Personal), carta del mes y «¿qué pasó?» (Cierre), regalos con presupuesto y recordatorio .ics.
- Descartada a pedido: «Cuba negocia».
- Necesita republicar `Code.gs` (acciones `leerTicket`, `entenderGastos`, `iaTexto`). Con el Apps Script viejo la app avisa y sigue a mano.

## v0.21 · Compra con amigos (hecho)

- En Personal: escanear el ticket (o cargarlo a mano), marcar quién comparte cada ítem (yo, Odi, amigos con nombre libre) y guardar. Personal registra solo **tu parte**; lo demás queda en «Me deben», sin tocar los gastos compartidos con Odi.
- Odi aparece como una persona más pero viene marcada «Ya pagó» (te paga en el momento): no queda deuda. Los amigos se recuerdan para la próxima.
- Mensaje de WhatsApp por persona (con tu alias de Mercado Pago, que se recuerda) y uno para el grupo; recordatorios y «Me pagó» total o parcial.

## v0.22 · Mercado Pago (hecho)

- Solo lectura, vía API. El Access Token vive únicamente en las Propiedades del script (menú 🐕 Cuba → Conectar Mercado Pago); la app solo guarda un «código de enlace» que no sirve fuera de tu Apps Script y que Odi no tiene.
- Al abrir Personal (cada 2 h como máximo) o con «Traer ahora»: los cobros de amigos se marcan solos como «me pagó» (por nombre y monto), si solo coincide el monto se pregunta; tus pagos entran a Personal sin duplicar lo ya cargado; las transferencias se revisan una por una.
- Lo que se trae se guarda cifrado en Personal; la Sheet no ve nada legible. Tests: `secretos.test.js` verifica que no haya claves en el repo ni en la app y que Mercado Pago solo se llame con GET.
- Pendiente de comprobar con tu cuenta real: qué devuelve la API para una cuenta personal (la API está pensada para vendedores). La primera sincronización muestra cuántos movimientos trajo.

## v0.22.1
- Mercado Pago: la sincronización informa cuántos cobros/pagos vio la API y muestra el saldo si la cuenta lo permite.
- Avisos: el menú «Probar avisos» manda una prueba a cada celu y muestra el resultado del último aviso real (`AVISO_ULTIMO`).

## v0.23.0
- Se retira «Compra con amigos» (no queda nada que limpiar en el backend; ver ARQUITECTURA).
- Mercado Pago: importación del reporte CSV con vista previa, sin duplicar entre reportes que se pisan y con «Deshacer». + detalle sorpresa 🥚
- Mercado Pago automático: Cuba baja sola el reporte diario programado (lista + descarga, solo lectura) y lo importa; el CSV a mano queda de respaldo.

## v0.23.1
- Mercado Pago: «Traer ahora» no encontraba el reporte programado porque se miraba solo la lista de «Liquidaciones» (`settlement_report`); el reporte de «Dinero en cuenta» (`release_report`) tiene su lista aparte. Ahora se miran las dos y los mensajes distinguen «no hay reportes», «hay pero ninguno reciente» y «no pude bajarlos».
- Tests: `e2e-mp.js` reescrito para el flujo actual (estaba pegado a «Compra con amigos», retirada en v0.23); se saca el bloque viejo de `personal.test.js`.

## v0.23.2
- Mercado Pago: la respuesta de la app muestra los códigos que devolvió Mercado Pago y el menú 🐕 Cuba → «Probar Mercado Pago (qué ve Cuba)» lista lo que ve cada familia de reportes, para diagnosticar cuando no aparece el reporte programado.

## v0.23.3
- Mercado Pago: cuando no trae nada, el mensaje dice la versión de la app y la del Apps Script (si el script es viejo lo avisa), para distinguir «falta publicar el Code.gs» de «Mercado Pago no lista el reporte».

## v0.23.4
- Mercado Pago: la lista de reportes se acepta también dentro de un objeto (results, data…) y el diagnóstico dice cuántos reportes vio cada familia (`release:200(0)`) o la forma de la respuesta si no es una lista.

## v0.24.0
- Mercado Pago: Cuba pide el reporte «Dinero en cuenta» por API cuando no hay uno de las últimas 6 horas (los programados desde la web no se ven por la API). Espera unos segundos, lo baja y lo importa; si tarda, avisa y lo vuelve a mirar sola.
- Regla nueva de seguridad: lo único que Cuba escribe en Mercado Pago es pedir un reporte (y su configuración mínima si falta), con lista cerrada de rutas en `mpPost_`. `secretos.test.js` y `backend.test.js` lo prueban.
- Menú «Probar Mercado Pago» muestra también la configuración de reportes y cuándo se pidió el último.

## v0.25.1
- Aviso de resumen de tarjeta a tiempo: ya no sale a los 2 días del cierre sino cuando el banco suele haberlo publicado. Cuba aprende cuántos días tarda cada tarjeta (lo más rápido que se subió en los últimos 4 resúmenes, de 1 a 10 días; sin historia, 3).
- Si falta, insiste cada 2 días hasta que se sube (máximo 6 avisos) y el último avisa el vencimiento estimado. Inicio lo reclama con el mismo criterio y Ajustes dice «sale ~29 nov». El estado vive en la propiedad `CUBA_AVISOS_RESUMEN`; el aviso que ya mandó la versión anterior cuenta. Hay que republicar el `Code.gs`.

## v0.25.0
- Pestaña **Calculadora** (monto → cuánto le toca a cada uno según el último sueldo cargado de cada uno); sale de Ajustes.
- Pagos con concepto y vinculados a un gasto (`salda_id`), botón **Saldar este gasto** en el detalle del gasto y marca «✓ saldado» / «falta $X» en la lista. Hay que republicar el `Code.gs` (columna nueva en `Movimientos`, se completa sola).

## v0.24.1
- Personal oculto con un interruptor (`FEATURES.personal` en `src/app.html`); código y backend intactos. Detalle y cómo reactivarlo en `docs/FEATURES.md`.

## v0.26.0
- **Pagá los dólares con dólares.** Al subir un resumen con consumos en USD, Cuba arma los pasos con los montos exactos: cuántos USD comprar y pagar, y cuánto pagar en pesos (total menos la percepción del 30 %). Queda en Inicio hasta «Ya lo pagué». Recordatorio por ntfy a ≤3 días del vencimiento y el mismo día (sin montos). Si el mes anterior se pagó en dólares y el banco no devolvió la percepción, lo avisa.
- Arreglo: un consumo con «USD» pegado a la referencia (`in1UZHjTBUSD`) se leía como pesos y la cotización salía 2,5 veces más alta. Ahora se lee en dólares.
- Arreglo: con varias bases de IVA/IIBB, el recargo se sumaba dos veces (46 % en vez de 23 %) y algunos consumos quedaban sin él. Ahora va por consumo.
- Hay que republicar el `Code.gs` (suma la columna `paga_usd` a `Resumenes` sola).

## v0.27.0
- **Notificaciones de la app, sin ntfy.** Cuba avisa con notificaciones propias (Web Push), en Android y en iPhone con la app en la pantalla de inicio. Ajustes → Notificaciones: activar, probar y desactivar en cada celular.
- Las firma y cifra un Worker de Cloudflare (`push-worker/cuba-push.mjs`, sin dependencias; guía en `push-worker/README.md`). Apps Script guarda las suscripciones en Propiedades, borra solas las que ya no existen y cae al mail si no llega.
- Menú nuevo en la Sheet: «Conectar notificaciones (Cloudflare)». Se sacó todo lo de ntfy. Hay que republicar el `Code.gs`.

## v0.27.2
- El ícono chico de las notificaciones (barra de estado de Android) es la cara de Cuba en vez de un cuadrado: `icons/badge-96.png`, blanca sobre transparente, porque Android usa solo la transparencia.

## v0.28.0
- **Versión de escritorio.** Desde 1024 px de ancho Cuba deja de ser una columna de celular: barra lateral con las pestañas y los botones de anotar, Inicio en columnas (Cuba y saldos · el mes · movimientos fijos al costado), Gastos como tabla con los filtros y el resumen del filtro a la izquierda, detalle de cada movimiento en un panel a la derecha (se pasa de una fila a otra sin cerrar), Cierre en dos columnas y Ajustes con las secciones en una lista. Las ventanas (nuevo gasto, pagos, preguntas) salen centradas.
- Atajos en la compu: **N** anotar gasto, **P** agregar pago, **/** buscar, **1–4** pestañas, **Esc** cerrar.
- En el celu no cambia nada; al achicar la ventana pasa sola a la versión de celu.
- `Code.gs`: solo cambia el número de versión que informa; republicarlo es opcional.
- Arreglo de pruebas: `e2e-sheets` usaba una fecha fija de noviembre y fallaba desde que cambió el mes.

## v0.29.0
- **Cuba concilia los recurrentes.** Si el alquiler (o cualquier recurrente) ya está anotado, lo haya cargado quien sea y como sea (formulario, voz, resumen, «Anotar»), el vencimiento se corre solo y no aparece en «Por pagar». El aviso diario (notificación y mail) hace la misma cuenta antes de salir.
- **Alquiler y expensas van por adelantado.** Lo pagado desde el 20 es del mes que viene y lo de principios de mes, del mes en curso («ALQUILER | DICIEMBRE» aunque se pague el 28/11 o el 4/12). Luz, agua y el resto siguen a mes vencido.
- **«Anotar» se fija antes.** Si ya está cargado, saca el aviso y no anota nada; si encuentra algo parecido (ej. «Pago Edenor»), pregunta «¿Ya está pago?».
- **Freno a duplicados.** Un servicio del mismo mes que ya está (ej. un segundo «ALQUILER | DICIEMBRE») muestra quién y cuándo lo anotó y pide «Anotar igual». El súper repetido en el mes no se frena.
- `Code.gs`: republicarlo para que el aviso diario no avise lo ya pagado.

## v0.30.0
- **Versión para tablet (Android y PWA).** De 600 a 1023 px de ancho (tablet parada o acostada, y celu acostado) las pestañas pasan a una barra al costado y las ventanas (nuevo gasto, pagos, detalle) salen centradas en vez de pegadas abajo; acostada, arriba, lejos del teclado.
- **Tablet acostada (≥840 px):** Inicio en dos columnas (Cuba, botones y saldos · movimientos fijos al costado), Gastos con los filtros a la izquierda y el detalle de cada movimiento como panel a la derecha, Cierre en dos columnas y Ajustes por secciones. La tabla sigue siendo solo de la compu.
- **Girar no pierde nada:** el gasto a medio cargar queda abierto; el detalle al costado pasa a ventana si ya no entra.
- La app instalada ya no se traba en vertical en la tablet (`orientation: any` en el manifiesto); en el celu sigue vertical porque la traba el código. En tablets con teclado (Asus Transformer) andan los atajos N, P, / y 1–4.
- Compu o tablet grande con pantalla táctil: sin carteles de atajos y filas más fáciles de tocar.
- `Code.gs`: solo cambia el número de versión que informa; republicarlo es opcional.

## v0.30.1
- **Tablet con Mothership Apps:** si la app de la tablet avisa que se prefiere oscuro (`MothershipApps.dark()`), Cuba usa el tema oscuro aunque Android 5 no lo informe. En el celu, la compu y Firefox sigue mandando el tema del sistema.
- `Code.gs`: solo cambia el número de versión que informa; republicarlo es opcional.

## v0.30.2
- **Tablet con Mothership Apps:** Cuba no instala su service worker adentro de la app de la tablet. En Android 5 sus pedidos no pasan por la app, así que se quedaba con una versión vieja guardada (sin oscuro ni versión acostada) y sin los emojis nuevos. En el celu, la compu y Firefox sigue igual.
- `Code.gs`: solo cambia el número de versión que informa; republicarlo es opcional.

# Detalles sorpresa 🥚

Para leer cuando quieras. Cada uno: cómo se activa y cómo se apaga.

## v0.2 · Cuba olfatea novedades

- **Se activa:** con la app abierta, cuando llega un gasto cargado por la otra persona, Cuba mueve la cola mucho más rápido unos 3 segundos.
- **Se apaga:** borrar la regla `.perk .cuba svg` del CSS en `src/app.html` (y el bloque `a.classList.add('perk')` en `Store.refresh`). Respeta «reducir movimiento» del sistema.

## v0.4 · Cuba festeja los vencimientos al día

- **Se activa:** al anotar el último recurrente que estaba por vencer (se vacía «Por pagar»), Cuba mueve la cola a toda velocidad unos 3 segundos.
- **Se apaga:** borrar el bloque `pa.classList.add('perk')` en `A.save` (src/app.html). Reutiliza la misma regla de CSS que el detalle de v0.2 y respeta «reducir movimiento».


## v0.7 · Cuba pide un hueso

- **Se activa:** acariciar a Cuba (tocarla) 10 veces seguidas, con menos de 3 segundos entre toque y toque: llueven huesos y aparece un aviso.
- **Se apaga:** borrar la línea `if (PET.n === 10 && !calm) {…}` al final del bloque «acariciar a Cuba» en `src/app.html`. No aparece con «reducir movimiento».

## v0.11 · Cuba olfatea el resumen

- **Se activa:** al cargar un resumen de tarjeta con 25 consumos o más, el aviso de confirmación suma «Cuba olfateó N consumos y trajo solo lo compartido 🦴».
- **Se apaga:** borrar el `(R.items.length >= 25 ? … : '')` del `toast` al final de `A.rsgo` en `src/app.html`.

## v0.14 · Despedida de viaje

- **Se activa:** al saldar la última deuda de un viaje o evento («Pagado ✓» hasta quedar a mano), un avión cruza la pantalla y el aviso dice «¡Cuentas del viaje claras!».
- **Se apaga:** borrar el bloque `if (!quedan && …) {…}` en `A.evpay` y la regla `.plane` del CSS (`src/app.html`). No aparece con «reducir movimiento».

## v0.17 · ¿Quién es la mejor perra?

- **Se activa:** en «Preguntale a Cuba», preguntar «¿quién es la mejor perra?» (o «buena perra», «buena nena»…): contesta «¡Yo! 🐾» y salen corazones.
- **Se apaga:** borrar la línea `if (/\b(buena|la mejor|linda)…/.test(…)) { fin(…, true); return; }` en `Ask.go` (`src/app.html`). Sin corazones con «reducir movimiento».

## v0.18 · La valija y la parrilla

- **Se activa:** en «Preguntale a Cuba», preguntar por «vacaciones» o «valija» (aparece con la valija lista) o por «asado» o «parrilla» (aparece cuidando la parrilla), siempre que no sea una pregunta de cuentas. Salen corazones y no se le pregunta nada a Gemini.
- **Se apaga:** borrar la línea `if (/\b(vacaciones|asado|parrilla|valija)\b/.test(…)) {…}` en `Ask.go` (`src/app.html`). Sin corazones con «reducir movimiento».


## v0.20 · El hueso del asado

- **Se activa:** guardar un ticket por ítems (🧾 en «Nuevo gasto») que tenga algo de parrilla (asado, chorizo, vacío, costilla…). La app mueve la cola y avisa que Cuba se queda con el hueso. No se le pregunta nada extra a Gemini.
- **Se apaga:** borrar la variable `asado` y su uso en `A.tksave` (`src/app.html`). Sin movimiento con «reducir movimiento».

## v0.23 · El olfato de Cuba

- **Se activa:** importar un reporte de Mercado Pago que incluya un pago a una veterinaria, pet shop o alimento balanceado. Cuba «olfatea» algo suyo, el aviso lo cuenta y el celu vibra apenas.
- **Se apaga:** borrar la variable `guau` y su uso en `A.mpimp` (`src/app.html`).

## v0.24 · Cuba trae el reporte
- **Se activa:** cuando Cuba le pidió el reporte a Mercado Pago y, al volver a mirar, el reporte llegó con gastos nuevos: el aviso dice que Cuba lo trajo en el hocico y el celu vibra apenas.
- **Se apaga:** en `mpSync` (src/app.html) borrar la variable `trajo` y dejar solo el `toast('Mercado Pago: ' + M.msg)`. Respeta que no haya vibración si el dispositivo no la soporta.

## v0.25 · Cuenta vieja, cola contenta
- **Se activa:** saldar del todo un gasto que tiene más de 60 días (con un pago vinculado a él): Cuba mueve la cola un rato. Sin aviso extra; sin movimiento con «reducir movimiento».
- **Se apaga:** borrar la variable `viejoSaldado` y su uso en `A.save` (`src/app.html`).

## v0.28 · El primer olfato
- **Se activa:** en la compu (versión de escritorio), en Gastos con «Todo» el historial y sin búsqueda ni categoría, bajar hasta el final de la tabla: después del primer movimiento que anotaron, Cuba deja la nota «🐾 Hasta acá llega mi olfato…». Aparece solo si hay 30 movimientos o más a la vista.
- **Se apaga:** en `tblHtml` (`src/app.html`) dejar `var fin = '';` en lugar de la línea que arma la fila `class="fin"`.

## v0.30 · Cuba ladea la cabeza
- **Se activa:** en la tablet (o el celu acostado), con Inicio a la vista, girar la pantalla: Cuba ladea la cabeza como cuando escucha algo raro, un segundo y vuelve.
- **Se apaga:** borrar el bloque `window.addEventListener('orientationchange', …)   // 🥚` al final de `src/app.html` y las reglas `@keyframes tilt` y `.tilt .hero .cuba` del CSS. No aparece con «reducir movimiento».

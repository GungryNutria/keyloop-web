# 052 · Anular y cobrar de nuevo. Especificación para frontend

SPEC: `kb/projects/keyloop/specs/2026-12-29-052-anular-y-cobrar-de-nuevo.md` (T2). Índice: `../mockups.html`.
Los frames son la app de hoy (`origin/main`) con la API simulada de e2e y lo nuevo armado en memoria (`../_Piezas052.jsx`, `../_servir.mjs`): `src/` no se toca. Personas inventadas.
Sufijos: `-1366` escritorio, `-ipad` iPad horizontal (1180 × 820, diseño de escritorio), `-360` celular.

Ejemplo de todos los frames: el **ticket 98** se cobró el lun 28 dic, 11:10, por **$500.00** (5 meses de $100.00 del TAG 10000001). El cobro nuevo sale por $200.00 (se devuelven $300.00) o por $700.00 (faltan $200.00). Hoy: 29 dic.

| Criterio | Frames |
|---|---|
| AC-7: botón junto a «Solicitar anulación» / «Anular ticket», según rol | 01, 02 |
| AC-6 / AC-7: motivo obligatorio, sin solicitud | 03, 04 |
| AC-2: 500 → 200 devuelve 300 · 500 → 700 cobra 200 | 05, 06, 13, 14 |
| AC-3: original en línea o con tarjeta: diferencia solo en efectivo o transferencia | 04, 07, 08 |
| AC-1: si falla el cobro no se anula nada (caja cerrada con sobrante) | 09 |
| Anulación pendiente → 409 `SOLICITUD_PENDIENTE` | 10 (y texto en §6) |
| Plazo para anular vencido | 11 |
| AC-4: doble clic / dos cajas → 409 `TICKET_YA_SUSTITUIDO` | 12 |
| AC-7: ticket resultante y el anulado | 13, 14, 15 |
| AC-2 / AC-7: sección nueva del corte y del reporte, total por usuario | 16, 17 |

## 1. En el ticket (01, 02)
Columna derecha de `Confirmacion.tsx`, debajo de lo de anular de hoy:

| Rol | Botones (en este orden) |
|---|---|
| cajero, supervisor | «Solicitar anulación» (como hoy) · **«Anular y cobrar de nuevo»** |
| administrador | «Anular ticket» (como hoy) · **«Anular y cobrar de nuevo»** |

- Botón `outlined`, mismo ancho y alto que el de arriba (44 px debajo de `md`). Debajo, en `body2` `text.secondary` y ligado con `aria-describedby`: «Para corregirlo ya: se anula al confirmar el cobro nuevo, sin autorización.»
- Sale si el ticket está **vigente y dentro del plazo de anular** (48 h desde la emisión, `plazoAnular`), para los 3 roles (permiso `ticket.anularYCobrar`). Fuera de plazo no sale; queda la nota de hoy «Ya no se puede anular» (11).
- Con una **anulación pendiente** (10) se ve pero no hace nada: `aria-disabled="true"` (nunca `disabled`, para que el porqué se lea con el foco), colores de deshabilitado, y el texto de abajo cambia a «No se puede mientras haya una anulación pendiente de este ticket.» No la cancela sola.
- Al abrir su formulario se va el botón «Solicitar anulación» (como hoy al abrir ese formulario); al abrir el de «Solicitar anulación» se va este.
- **Entrega en $0.00** (spec 042, `entrega` y total 0): el botón dice «Anular y entregar de nuevo» y el formulario «Seguir a la entrega»; no menciona dinero. La regla de personal especial del cajero es la de hoy (`loHaceOtro` de `TicketAnulado.tsx`): si el cajero no puede entregar ese TAG, el botón no sale para él.

## 2. Formulario del motivo (03, 04)
Mismo patrón que `SolicitarAnulacion` (sección en la columna derecha con sombra, no un `Dialog`): `aria-label="Anular y cobrar de nuevo el ticket 98"`, Escape cierra, foco inicial en el motivo.
1. `h2`: «Anular y cobrar de nuevo el ticket 98».
2. Lista corta:
   - «El ticket 98 se anula **al confirmar el cobro nuevo**. Si no lo confirmas, sigue vigente.»
   - «Los **$500.00** que pagó cuentan a favor: si el nuevo sale por menos, devuelves la diferencia; si sale por más, cobras lo que falte.»
   - Solo si se pagó en línea (04): «Se pagó en línea: lo que sobre no se regresa por Openpay; se devuelve en efectivo o por transferencia.» Con tarjeta: «Se pagó con tarjeta: lo que sobre se devuelve en efectivo o por transferencia.»
3. `Campo` «Motivo (obligatorio)», multilínea, placeholder «Por qué se anula».
4. Nota amarilla (`cobranza.avisar`, como la de solicitar): «**No pide autorización.** Queda en el corte del día con tu nombre y el motivo.»
5. Botones: «Volver» (`outlined`) · «Seguir al cobro» (`contained`, deshabilitado sin motivo con texto).
- **No se pregunta la devolución aquí** ni sale «Al anularlo:» con los TAGs: todo lo pagado queda a favor y la diferencia se resuelve en el cobro.
- «Seguir al cobro» **no llama a la API**: navega a `/titular/:id/cobrar` con `state: { anula: t.id, motivo }` (va en el historial: recargar lo conserva, como `sustituye`). Con `reanudar` igual que «Cobrar de nuevo» si el ticket reactivó algo (spec 036).

## 3. El cobro en modo «anular y cobrar» (05 a 08)
Es el cobro que sustituye de la 043 (`Sustituir.tsx`, `CuentaDelSaldo`, `ComoSeDevuelve`, `puntoDePartida`) con tres cambios. Abre con lo del ticket 98 ya puesto (sus TAGs y meses), para corregir solo lo que estaba mal.
- **Aviso arriba** en lugar de `AvisoDeSustituir` (mismo estilo, borde izquierdo `primary`):
  - **«Anula el ticket 98 · $500.00 a favor»**
  - «Se anula al confirmar este cobro. Si cancelas, el ticket 98 sigue vigente.»
  - En línea / tarjeta: la misma línea del §2 (07, 08).
  - «Motivo: …» («Motivo:» en `text.secondary`). Para cambiarlo se cancela y se vuelve al ticket.
- **Talón**: igual que la 043 (Total · «A favor, del ticket 98 −$500.00» · «A devolver $300.00» o «A cobrar $200.00»). Las tres cifras son de la API (`POST /cobro/vista-previa` con `anulaTicketId`).
- **Se devuelve** (`porDevolver > 0`, 05, 07, 08): en lugar del método, `ComoSeDevuelve` con **solo Efectivo y Transferencia**. Se propone el método del original si fue efectivo o transferencia (05); si fue **tarjeta o en línea no se propone nada** (07 muestra «Falta elegir cómo se devuelve.»; 08 ya elegido).
- **Falta** (`porCobrar > 0`, 06): el método de pago de siempre, sin «En línea».
- **Botón de confirmar**: el verbo dice que también se anula.

| Caso | Escritorio (talón) | Celular (barra) |
|---|---|---|
| se devuelve | «Anular y devolver $300.00» | «Anular y devolver» |
| falta | «Anular y cobrar» | igual |
| cubre justo ($0.00) | «Anular y confirmar» | igual |

- Cuerpo: el de hoy con `anulaTicketId` + `motivoAnulacion` (en lugar de `sustituyeTicketId`) y `devolucionMetodo` si se devuelve. Llave de idempotencia atada al cuerpo (gotcha de `AGENTS.md`). Doble clic: el candado de hoy (`crearCandado`).
- **Cancelar** vuelve al ticket 98, que sigue vigente; no se pregunta nada.

## 4. Ticket resultante y el anulado (13 a 15)
- **Ticket nuevo** (13, 14): sin cambios respecto a la 043: «Sustituye al ticket 98» (enlace), y bajo el total «Saldo del ticket 98 −$500.00» + «Devuelto en efectivo $300.00» o «Pagado en efectivo $200.00». Imprime solo, como cualquier cobro.
- **El anulado** (15): recuadro ANULADO con la primera línea nueva: «Anuló caja.norte **sin autorización**, al cobrar de nuevo · 29 dic 2026, 11:20» (en lugar de «Solicitó … · autorizó …»), «Motivo: …» y «Sustituido por el ticket 101». No hay «Se devolvieron …» (la diferencia está en el ticket nuevo) ni «Cobrar de nuevo». Dato: `anulacionSinAutorizacion: true` del `TicketDetalleDto` (o `anuladoAutorizoPor` nulo con estado anulado).
- PDF/impresión del anulado: misma línea «Anuló … sin autorización».

## 5. Corte y reporte (16, 17)
Panel nuevo **«Anulados y cobrados de nuevo sin autorización (n)»**, en `Corte.tsx` y en `ReporteCierre.tsx`, después de «Dinero que se quedó de tickets anulados». No sale si no hay filas. No va al Historial de solicitudes.
- Escritorio/iPad: tabla `TABLA` en `Desplazable`. Columnas: Hora y usuario («11:20», abajo «caja.norte» en 12 px) · Anulado («98 · $500.00», abajo «28 dic · en efectivo») · Nuevo («101 · $200.00») · Diferencia (mono, a la derecha: «−$300.00», abajo «devuelto en efectivo» en 12 px; o «+$200.00 · cobrado con tarjeta»). Debajo de cada operación, una fila a lo ancho «Motivo: …» (un `tbody` por operación). El panel vive en la columna angosta del corte: nada de columnas extra.
- Celular: lista, una operación por renglón: «Ticket 98 → 101» y la diferencia en negritas; abajo hora · usuario, «Anulado: …», «Nuevo: $200.00. Se devolvieron $300.00 en efectivo.», «Motivo: …».
- Subtabla **«Por usuario»**: Usuario · Veces · Devuelto · Cobrado, y fila **Total** (`TOTAL`). Devuelto y cobrado por separado (no un neto), para que se vea cuánto salió de la caja por usuario.
- Nota al pie: «**No se suma aquí.** Lo devuelto ya está en Reembolsos del día y lo cobrado en los ingresos; el efectivo ya cuenta en Efectivo esperado en caja.»
- Datos (propuesta para T1): `anuladosSinAutorizacion: { filas: [{ hora, usuario, motivo, anulado: { folio, dia, totalCentavos, metodo }, nuevo: { folio, totalCentavos }, diferenciaCentavos (+ cobrado, − devuelto), diferenciaMetodo }], porUsuario: [{ usuario, veces, devueltoCentavos, cobradoCentavos }] }` en `GET /cierres/dia` y en el reporte; la web no suma (solo la fila Total de la subtabla, o que la mande la API).

## 6. Errores (09 a 12)
En el cobro, en el recuadro de error del talón (y en la barra del celular). El título pasa de «Error» a **«No se anuló ni se cobró»** en este modo: el POST es atómico y si falla el ticket sigue vigente.

| Código | Texto |
|---|---|
| `DIA_CERRADO` (con sobrante, 09) | «La caja de hoy ya está cerrada: no se pueden devolver $300.00. El ticket 98 sigue vigente. Si el cobro nuevo no sale por menos, sí se puede.» |
| `SOLICITUD_PENDIENTE` (409) | «El ticket 98 tiene una anulación pendiente que pidió caja.sur. Primero se autoriza o se rechaza. El ticket 98 sigue vigente.» |
| plazo de anular vencido (422) | «Ya no se puede anular el ticket 98: el plazo terminó el mar 30 dic, 11:10. Sigue vigente.» |
| `TICKET_YA_SUSTITUIDO` (409, 12) | «El ticket 98 ya se anuló y se cobró de nuevo en el ticket 102 (lo hizo caja.sur). No se cobró otra vez.» + enlace «Ver el ticket 102» (`detalles` de la API: id y folio del ligado). |
| `TOTAL_CAMBIO` y demás | los de hoy |

En el ticket: pendiente (10) y fuera de plazo (11) se ven antes de entrar al cobro (§1).

## 7. Plazo de «Cobrar de nuevo» (flujo normal) 48 h → 24 h
No cambia ninguna pantalla: el texto sale de `plazoCobrarDeNuevo.hasta` de la API («Se puede cobrar de nuevo hasta el …»). Revisar que ningún texto de la web diga «48 horas» para cobrar de nuevo (el de anular, «Solo se puede en las 48 horas después del cobro», se queda).

## 8. Accesibilidad y tamaños
- Todos los controles nuevos ≥ 44 px debajo de `md` (los frames `-360` lo miden; ver el reporte de `_capturar.mjs`).
- Sin desborde horizontal a 360 (medido en todos los frames).
- `aria-disabled` + `aria-describedby` en el botón con anulación pendiente (gotcha de `AGENTS.md`: Playwright lo ve deshabilitado; probar con `click({ force: true })`).
- El aviso del cobro es `role="note"`; el error, `role="alert"` como hoy.
- Nombres nuevos sin chocar con e2e: «Anular y cobrar de nuevo» contiene «Anular»; los e2e que buscan `{ name: 'Anular ticket' }` o `/^Anular y devolver/` (formulario del administrador, 043) deben acotarse a su región o usar `exact` (§ gotcha de `getByRole`). En el talón, `/^Anular y devolver/` también coincide con el botón nuevo.
- La región del formulario («Anular y cobrar de nuevo el ticket 98») contiene «Ticket 98»: `getByRole('region', { name: 'Ticket 98' })` sin `exact` choca (pasó al capturar). Los e2e del ticket deben usar `exact: true`.
- Artefactos de la API simulada en los frames, no del diseño: la fecha del ticket 101 (28 nov), «Pagado hasta nov 2026» en el talón y los métodos de la privada demo (sin Transferencia en el cobro de 06).

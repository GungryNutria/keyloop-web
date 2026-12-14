# Pantalla 4 · Cobro de un residente en privada Por casa
Frames: `11` (casa morosa, 3 meses) · `12` (+ TAG nuevo) · `13` (casa sin pagos, P-6) · `14` (casa al corriente, solo plástico) · `15` (descuento, P-12) · `16` (360) · `17` (360, P-6).
Aplica cuando el titular es **residente** y la privada es Por casa. Los demás tipos cobran como hoy (P-2).

## Estructura (columna izquierda, de arriba abajo)
1. Ruta, `h1` "Cobro", subtítulo.
2. Nota del titular (si hay, sin cambios).
3. **Tarjeta "Cuota de la casa <clave>"** (reemplaza a las tarjetas por TAG de los residentes).
4. Tarjetas "TAG nuevo" (una por "Agregar TAG nuevo").
5. Extras / Descuento / Ajuste / Método (sin cambios de estructura).
6. Ayuda de teclado.
Derecha (≥ md): talón "Vista previa del cobro". En < md: `BarraDeAccion` fija con Total y Confirmar (como hoy).

## Textos exactos
- Subtítulo: `Un ticket es de un solo titular. Ya trae la cuota de su casa con los meses propuestos.`; casa al corriente (14): `Un ticket es de un solo titular. Su casa está al corriente: este ticket cobra solo lo que agregues.`
- Tarjeta cuota, encabezado: `Cuota de la casa ` + clave en mono (`UNO-A-102`) · chips `ESTADO ACTUAL › ESTADO NUEVO` · importe mono.
- Selector: `SelectorMeses` con `numero="la cuota de la casa"`, `conAnualidad={false}` → grupo `Meses de la cuota de la casa`, botones `Un mes menos de cuota` / `Un mes más de cuota`, atajos 1 · 3 · 6 · 12, `↑ ↓ meses`.
- Debajo de la tira: `dic 2026 a feb 2027 · Pagado hasta feb 2027` (formato de `SelectorMeses`).
- Botón `Quitar` (`aria-label="Quitar la cuota de la casa del ticket"`). Al quitarla, la tarjeta pasa al estado compacto (ver 14) con `Cobrar meses de cuota`.
- Subsección `TAGs cubiertos (N)` (h3 visual, 14 px bold) + `Se pagan con la cuota de la casa; no llevan meses propios.`
  - Fila: número (mono) · `vehículo · placas` · (si es de otro titular) `de <Nombre>` en `inkMuted` · etiqueta **Cubierto por la casa** · `Reponer` (solo TAGs del titular que cobra; D-5).
  - Sin TAGs: `Ningún TAG cubierto todavía. El TAG nuevo de este ticket será el primero.`
- P-6 (13, 17), nota `role="note"` con borde `ink` dentro de la tarjeta: `La casa todavía no tiene pagos: con un TAG nuevo se cobra al menos 1 mes de cuota.` Mientras haya un TAG nuevo en el ticket: `−` en 1 mes y `Quitar` quedan deshabilitados con `aria-describedby` a la nota. Si se quita el TAG nuevo, se habilitan y la nota desaparece.
- Casa al corriente (14), tarjeta compacta: chip estado · tira · `Al corriente: pagado hasta feb 2027. No se cobra cuota en este ticket.` · botón `Cobrar meses de cuota` (agrega 1 mes; el foco va al botón `+`).
- Tarjeta TAG nuevo: igual que hoy (número, vehículo, Quitar, Porta tag) **sin selector de meses**, importe = `nuevoTag`; al pie: etiqueta **Cubierto por la casa** + `Se cobra solo el plástico. Nace pagado hasta <mes> con su casa y entra en la siguiente carga.`
  - Casa morosa que no paga en este ticket: `Se cobra solo el plástico. Nace con el estado de su casa (MOROSO) y entra en la siguiente carga.`
  - Casa SUSPENDER que no paga (P-7): `Se cobra solo el plástico. Nace suspendido como su casa y no entra en la carga hasta que se pague la cuota.`
  - El `<mes>` es el pagado de la casa **después** de este ticket (vista previa).
- Extras: junto a `Agregar TAG nuevo`, `Solo el plástico: $250.00` (`inkMuted`, de `tarifa.nuevoTag`).
- Descuento: bajo la fila, `A la cuota de la casa solo se le aplica descuento del total.` (`inkMuted`, 14 px).
- Ayuda de teclado (reemplaza "Alt A anualidad…" cuando el ticket no tiene TAGs con mensualidad propia): `↑ ↓ cambian los meses de la cuota cuando la tarjeta tiene el foco.`
- Talón, renglón de la cuota: `N cuotas de la casa <clave>` (`1 cuota de la casa …`) · importe; segunda línea `Casa pagada hasta <mes> · <ESTADO> · N TAGs al corriente` (sin TAGs: sin la última parte).
- Talón, TAG nuevo: `TAG nuevo <número>` · importe; `Plástico · cubierto por la casa`.
- Diálogo de descuento (15): `Por TAG` deshabilitado si no hay TAGs elegibles (ya ocurre) y, en privada Por casa, ayuda bajo el grupo: `La cuota de la casa solo admite descuento del total. Por TAG es para TAGs que pagan su propia mensualidad.` (`id` en `aria-describedby` del botón Por TAG). En la práctica un residente en privada Por casa no tiene TAGs con mensualidad propia (los suyos están cubiertos y los sin cobro no se cobran), así que `Por TAG` siempre queda deshabilitado en su cobro.

## Estados
morosa/suspendida con propuesta · sin pagos (P-6) · al corriente (compacta) · cuota quitada · con TAG(s) nuevo(s) · calculando (talón "Calculando total") · 422 de la API en el talón (`role=alert`, mensaje de la API, como hoy; p. ej. `TAG_CUBIERTO_POR_CASA` no debería verse porque la web no manda mensualidad por TAG de cubiertos) · confirmando · error de red (Reintentar).

## Teclado
- La tarjeta de la cuota es `role="group"` con `tabIndex=0`; ↑/↓ suben y bajan meses (mismo handler que las tarjetas por TAG, tope 12, mínimo 1).
- Orden: tarjeta cuota → − → + → atajos → Quitar → Reponer (cada TAG propio) → tarjetas TAG nuevo → Extras … → Confirmar. Enter confirma (en el campo del número de TAG, como hoy). Esc cancela. Alt S abre descuento. Alt M método.
- Al quitar un TAG nuevo, el foco vuelve a `Agregar TAG nuevo` (como hoy).

## Accesibilidad
- Tarjeta: `aria-label="Cuota de la casa UNO-A-102"`. Lista de cubiertos: `ul` con `aria-labelledby` al título "TAGs cubiertos (N)".
- La etiqueta "Cubierto por la casa" es texto (no solo ícono); el ícono de casa es `aria-hidden`.
- `TiraDeMeses` con su `aria-label` de siempre. El anuncio de meses (`#anuncio-meses`, `aria-live`) dice `Cuota de la casa: 3 meses, $1,800.00`.
- Botones deshabilitados por P-6 con `aria-describedby` a la nota (no solo gris).
- 360: botones de 44 px, atajos en renglón propio, la etiqueta se acomoda arriba a la derecha del número; "Reponer" en renglón propio.

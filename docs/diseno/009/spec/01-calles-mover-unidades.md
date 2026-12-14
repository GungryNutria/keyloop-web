# SPEC 009 · T-2 · Configuración > Calles · Mover unidades (R-5, P1..P6)
Frames: `01` lista con Unidades · `02` Eliminar con unidades (atajo) · `03` panel vacío · `04` destino elegido · `05` desde Eliminar · `06` 409 · `07` éxito. Solo escritorio (Configuración usa `SoloEscritorio` bajo 600 px).
Código base: `src/rutas/configuracion/Calles.tsx` (origin/develop @ 54b2f3a). Mismo patrón que "Editar la calle X": el panel ocupa la columna derecha en lugar de "Nueva calle".

## Tabla "Calles"
- Columnas: `Nombre` · `Clave corta` · **`Unidades`** (nueva, alineada a la derecha, mono, `CalleDto.unidades`) · `Acciones`.
- Acciones por fila: **`Mover unidades`** (solo si `unidades > 0`; `aria-label="Mover las unidades de la calle <Nombre>"`) · `Editar` · `Eliminar`.
- Fila en movimiento: negritas + fondo `action.selected` y, en Acciones, `Moviendo unidades` (`inkMuted`), como "Editando".
- Pie (texto nuevo): `Solo se elimina una calle sin unidades; si tiene, primero muévelas a otra calle. La clave corta no cambia si la calle ya tiene unidades.`

## Panel lateral "Mover las unidades de la calle X" (`Panel destacado`, `aria-label` = título)
Textos exactos (X = origen, N = `unidades`, Y = destino; claves cortas en mono):
- Título: `Mover las unidades de la calle X`
- Intro: `Las N unidades de X pasan a otra calle. Conservan sus titulares, TAGs, pagos y tickets; solo cambia su clave.` (N=1: `La única unidad de X pasa a otra calle. Conserva sus titulares, TAGs, pagos y tickets; solo cambia su clave.`)
- `Campo select` etiqueta **Mover a**, placeholder `Elige la calle`, opciones = calles activas excepto X (nombre + clave corta: `Sur (SUR)`). Ayuda sin elegir: `Calles activas de esta privada, sin X.` Sin otras calles: select deshabilitado y ayuda `No hay otra calle. Agrega una en Nueva calle y vuelve aquí.`
- Vista previa (aparece al elegir; `aria-live="polite"`, caja `paper` con borde `hairline`):
  - `Las claves cambian de NOR-… a SUR-…`
  - `Por ejemplo, NOR-A-101 pasa a SUR-A-101. La búsqueda las encontrará por Y.` — solo si la web tiene una clave real de la calle; hoy no hay endpoint que liste las unidades de una calle, así que **sin esa línea** si no hay dato (no se inventa).
- Casilla: **`Eliminar la calle X después`**, con ayuda `Deja de aparecer aquí y al crear unidades.` Desmarcada por omisión; **marcada** si se llegó desde Eliminar.
- Aviso P6 (`role="note"`, borde `ink`, como la advertencia de `PanelConfirmar`):
  - título `Si vuelves a importar el Excel viejo, se deshace la mudanza.`
  - cuerpo `La importación ubica cada unidad por el nombre de su calle: las filas que todavía digan X regresarían a esa calle. Antes de importar de nuevo, cambia X por la calle nueva en el Excel.`
- Resumen (`id` para `aria-describedby`): sin destino `Elige la calle a la que pasan las N unidades.` · con destino `Se moverán N unidades de X a Y.` · con casilla `Se moverán N unidades de X a Y y se eliminará la calle X.`
- Botones: **Cancelar** `Esc` (outlined) · **Mover N unidades** `Enter` (contained; `Mover 1 unidad`). Deshabilitado sin destino. Durante el POST: spinner `aria-label="Moviendo"`.
- Petición: `POST /calles/{id}/transferir` con `{ calleDestinoId, darDeBaja }` (siempre manda `darDeBaja`, true/false).

## Atajo desde Eliminar (P2)
Si `unidades > 0`, Eliminar ya no intenta la baja (evita el 409 `CALLE_CON_UNIDADES`, que sigue existiendo en la API, B-1):
- `PanelConfirmar` título `Eliminar la calle X`, nota `La calle X tiene N unidades: no se puede eliminar así. Muévelas a otra calle y se elimina después.`, botones **Volver** · **Mover sus N unidades y eliminar** (sin tecla Enter visible: abre el panel, no borra).
- Al pulsarlo: se cierra la confirmación, se abre el panel con la casilla marcada y el foco en **Mover a**.
- Si `unidades` venía en 0 pero la API responde 409 `CALLE_CON_UNIDADES` (lista vieja): el texto de error actual + el mismo botón `Mover sus N unidades y eliminar` (N de `detalles.unidades`) y se refresca la lista.

## Errores
- **409 `UNIDADES_EN_CONFLICTO`** (P3 = todo o nada), caja `role="alert"` con borde `error`, dentro del panel arriba del resumen; recibe el foco (`tabIndex=-1`):
  - título (error, 700): `No se movió nada: K unidades chocan con claves que ya existen en Y.` (K=1: `No se movió nada: 1 unidad choca con una clave que ya existe en Y.`)
  - lista, una por `detalles.conflictos[]`: `<clave> pasaría a <claveDestino>, que ya existe.` (claves en mono). Más de 8: las 8 primeras + `y K−8 más.`
  - pie: `Elige otra calle, o corrige esas unidades y vuelve a intentarlo.`
  - Cambiar el destino o la casilla limpia el error.
- 400 `VALIDACION` (destino = origen; no debería ocurrir) y 404 (destino u origen ya no activo): `role="alert"` con el `mensaje` de la API, se refresca `['calles']`; en 404 del destino el select vuelve a `Elige la calle`.
- 403: mensaje de la API (solo el admin ve el botón).

## Éxito
- Se cierra el panel, se refresca `['calles']`.
- Toast (`useAviso`): sin baja `N unidades movidas a Y. Ahora sus claves empiezan con SUR-.` · con baja `N unidades movidas a Y. Calle X eliminada.`
- Foco: con baja → `#calle-nueva-nombre` (como Eliminar); sin baja → botón `Editar` de la fila X (que ya no tiene "Mover unidades").

## Teclado
- Abrir el panel → foco en **Mover a**. Tab: Mover a → casilla → Cancelar → Mover N unidades.
- Enter dentro del panel envía si hay destino (form `onSubmit`); Esc cancela y regresa el foco a "Mover unidades" de la fila (o a `Eliminar` si se llegó desde ahí).
- Abrir Mover cierra Editar y Eliminar (solo un panel a la vez, como hoy).
- Confirmación de Eliminar: foco inicial en **Volver** (patrón existente).

## Accesibilidad
- Botones de fila con `aria-label` que incluye la calle. Columna numérica con encabezado `Unidades` (no solo el número).
- Botón de envío con `aria-describedby="<resumen> <aviso P6>"`.
- La vista previa es `aria-live="polite"`; el 409 es `role="alert"` y además recibe el foco.
- Ningún estado depende solo del color: error con título textual; la fila en movimiento dice "Moviendo unidades".
- axe sin violaciones (AC-5).

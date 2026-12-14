# Pantalla 5 · Confirmación del ticket (Por casa)
Frames: `18` (1366) · `19` (360).

## Textos exactos
- Renglón de la cuota: `3 cuotas de la casa UNO-A-102 · dic 2026–feb 2027` (rango con `lib/renglones.rango`) · importe.
  Segunda línea: `Casa: pagado hasta nov 2026 → feb 2027 · ahora` + chip estado nuevo. Casa sin pagos: `Casa: sin pagos → dic 2026 · ahora` + chip.
- TAG nuevo: `TAG nuevo 10000999` · importe; `Plástico · cubierto por la casa`.
- Total y método: como hoy.
- Sección (reemplaza "Qué pasó con cada TAG" cuando hay cuota): título `TAGs al corriente con la casa (N)` (`subtitle2`, `h2`). Si la casa quedó MOROSO/SUSPENDER tras el cobro: `TAGs de la casa (N)`.
  - Por TAG: número (mono) · vehículo · `de <Nombre>` si es de otro titular · `nuevo` si nació en este ticket · chips `ANTES › AHORA` (si cambió) o solo `AHORA`.
  - Segunda línea: `Pagado hasta feb 2027 · sigue en la carga` / `· vuelve a la siguiente carga` (si estaba SUSPENDER) / `· entra en la siguiente carga` (nuevo) / `· sale en la siguiente carga` (si sigue SUSPENDER).
- Solo plástico (sin cuota): el TAG nuevo se lista con `Pagado hasta <mes de la casa> · entra en la siguiente carga` (o los textos de P-7).
- Solicitar anulación (texto del panel, sin frame nuevo): `Si se autoriza, la casa UNO-A-102 regresa a pagado hasta nov 2026 y sus TAGs con ella.` + `10000999 se cancelará.` por cada plástico. 409 `ANULAR_POSTERIOR_PRIMERO`: se muestra el `mensaje` de la API en `role=alert` (como cualquier error).

## Teclado y accesibilidad
Igual que hoy: foco inicial en Siguiente (Enter), Alt R reimprimir. La lista es `ul` con `aria-labelledby` al título. 360: acciones en la barra fija.

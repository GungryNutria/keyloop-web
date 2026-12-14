# Pantalla 2 · Configuración > Privadas > Nueva privada
Frames: `07` (formulario con Por casa) · `08` (resumen). Solo escritorio.

## Cambios
- Campo nuevo, ancho completo (`gridColumn: 1 / -1`), después de "Copiar la configuración de…": **Modalidad de cobro**, `RadioGroup` en dos columnas.
  - **Por TAG** (por omisión) — "Cada TAG paga su propia mensualidad."
  - **Por casa** — "Una cuota mensual por casa cubre los TAGs de sus residentes; un TAG nuevo se cobra solo por el plástico."
  - Ayuda (solo con Por casa elegido): "Con Por casa, captura la cuota mensual por casa en Precios antes de cobrar."
- El `POST /privadas` manda `modalidadCobro: 'por_tag' | 'por_unidad'` según la opción (hoy va fijo `'por_tag'`).
- Resumen (`PanelConfirmar` "Resumen antes de guardar"): la fila `Privada` termina en `· Por TAG` o `· Por casa`.
- Nota del resumen con Por casa: se agrega al final `Cobro por casa: revisa la cuota mensual por casa en Precios antes de cobrar.` Ejemplos:
  - copiando: `Se copia la configuración de Privada Los Encinos. Cobro por casa: revisa la cuota mensual por casa en Precios antes de cobrar.`
  - sin copiar: `Sin copiar configuración: el administrador debe configurar los precios antes de cobrar.` (igual que hoy; ya pide precios).
- Panel "Al copiar la configuración":
  - Se copia: `Precios (incluida la cuota mensual por casa), tasa de IVA, ciclos escolares, …` (resto igual).
  - No se copia: `Titulares, unidades, calles, TAGs, marbetes, tickets y folios. La modalidad de cobro tampoco: se elige aquí.`

## Estados
Por TAG por omisión · Por casa elegido (con ayuda) · resumen · guardando · error (`role=alert` en el resumen, como hoy). Cambiar la opción cierra el resumen (`cambia(...)` existente).

## Teclado y accesibilidad
- Orden de tabulación: Nombre → Organización → Folio → Zona → Copiar → Modalidad (↑/↓ entre opciones) → Cancelar → Ver resumen. Esc cancela (ya existe en el form).
- `role=radiogroup` con `aria-labelledby` a la etiqueta "Modalidad de cobro"; la ayuda va en `aria-describedby` del grupo.
- Solo el administrador ve esta pantalla (ya es así).

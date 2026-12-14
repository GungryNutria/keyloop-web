# Pantalla 6 · Ficha del titular y Ficha de unidad (Por casa)
Frames: `20` ficha 1366 · `21` ficha 360 · `22` unidad 1366 · `23` unidad 360.

## Ficha del titular (residente en privada Por casa)
- Sección nueva entre "Vehículos" y "TAGs", mismo estilo de sección (`SUPERFICIE`, `h2` 16 px): título `Cuota de la casa ` + clave mono; acción a la derecha `Ver la casa` (link a `/unidad/:id`).
- Cuerpo (4 datos en fila ≥ md; lista `dl` en 360):
  - `Estado` → chip de cobranza de la casa.
  - `Pagado hasta` → `nov 2026` + `TiraDeMeses` (en 360 la tira va arriba de la lista). Sin pagos: `Sin pagos`.
  - `Atraso` → `1 mes` / `N meses` / `Sin atraso`.
  - `Próxima carga` → `Sus TAGs entran en la carga` / `Sus TAGs salen de la carga`.
- Pie: `Cubre N TAGs: A de <Titular 1> y B de <Titular 2>. Al cobrar, la cuota se paga una vez para toda la casa.` Con un solo titular: `Cubre N TAGs de <Titular>.`
- Tabla de TAGs: columna "Pagado hasta" = mes de la casa + etiqueta **Cubierto por la casa** (sin tira, D-7). No se muestra "Adeudo anterior" en TAGs cubiertos (P-15). Estado, Atraso y Próxima carga son los del TAG (espejo de la casa). Acciones sin cambio.
- 360: tarjeta por TAG con la etiqueta bajo el número; "Pagado hasta nov 2026" como texto.
- TAG no cubierto del mismo titular (sin cobro, sacado no aplica: P-1 sí espeja los sacados): sin etiqueta, como hoy.
- Titular no residente en privada Por casa: ficha sin cambios.

## Ficha de unidad
- Bajo el encabezado (clave, domicilio), `Panel`-sección `Cuota de la casa` con los mismos 4 datos y el pie `Cubre N TAGs: … Se cobra desde la ficha de cualquiera de sus residentes.`
- En cada titular, cada TAG cubierto: número · chip estado · `Pagado hasta nov 2026` · etiqueta **Cubierto por la casa**. TAG `sin_cobro`: chip/marco `Sin cobro`, sin etiqueta. SACADO cubierto: marco SACADO + etiqueta.
- Casa sin TAGs cubiertos: `Pagado hasta` se muestra igual; pie `Todavía no cubre ningún TAG.`
- Privada Por TAG: la ficha de unidad queda como hoy (sin sección).

## Accesibilidad
- Sección con `aria-labelledby` a su `h2`. `dl` semántico. La etiqueta es texto. "Ver la casa" con `aria-label="Ver la casa UNO-A-102"`; 44 px en móvil.

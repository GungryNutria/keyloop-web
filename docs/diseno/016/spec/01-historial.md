# SPEC 016 · Pestaña "Historial" en la ficha del titular (handoff UX → frontend)

Frames: `../01-historial-1366.png`, `../02-historial-360.png`, `../03-vacio-error-1366.png` (índice en `../mockups.html`). Datos ficticios.

## Decisiones UX
- UX-D1 · **Dónde (rev. 2: pestañas dentro de la tarjeta de cabecera).** Hoy la ficha no tiene pestañas. Se agrega un `Tabs` "Ficha | Historial" como **última franja de la tarjeta de cabecera** (la que lleva nombre, Editar, Cobrar y el menú), no como bloque aparte entre la cabecera y el contenido. "Ficha" contiene todas las secciones actuales sin cambios. El estilo es el de `configuracion/Configuracion.tsx` (`textTransform: none`, 15 px).
  - **Motivo:** como fila propia, las pestañas sumaban unos 37 px de alto más 12 px de gap de la rejilla, y la última fila de TAGs quedaba en 778.75 px, debajo del pliegue de 768 px. Eso rompe AC-UX-98 y AC-UX-15 (`e2e/ficha-v2.spec.ts:232`). Metidas en la tarjeta, ocupan el lugar de su padding inferior: suman unos 21 px en vez de unos 49, y la última fila queda cerca de 751 px, con unos 16 px de margen. **AC-UX-98 no se relaja.**
  - **Contenedor de la cabecera** (solo cuando `supervisa`): pasa a `flexDirection: 'column'` con `pb: 0` y `gap: 0`. El contenido actual (la fila de nombre y botones) queda igual, como primer hijo; conserva el `display: flex` row/column que ya tiene y su `gap`. El padding superior y los laterales siguen en 16 px (`p: 4`).
  - **`Tabs`** va como segundo hijo de la tarjeta:
    - `mx: -4` y `px: 4` (la línea llega de borde a borde y la primera pestaña se alinea con el texto);
    - `mt: 0`, `borderTop: 1`, `borderColor: 'hairline'`, sin `borderBottom` (el indicador de 2 px se apoya en el borde inferior de la tarjeta);
    - `minHeight: 36`, `'& .MuiTab-root': { minHeight: { xs: 44, md: 36 }, py: 0 }`.
    
    No hace falta margen arriba, porque la fila de Unidad ya mide 44 px y deja aire.
  - **xs:** las pestañas van en la misma posición, con `variant="fullWidth"` y 44 px.
  - **Cajero:** la cabecera queda exactamente como hoy (`p: 4`, sin `Tabs`).
  - **Banda "Dado de baja":** no cambia; sigue arriba, fuera de la tarjeta.
  - **e2e de no regresión:** con supervisor, a 1366 × 768, la prueba existente de AC-UX-98 debe pasar sin tocarla (`ultima.y + ultima.height <= 768`).
- UX-D2 · **Visibilidad.** Las pestañas solo existen si `supervisa` (supervisor o administrador; es `bitacora.ver`). Para el cajero no se renderiza el `Tabs` y la ficha queda idéntica a la de hoy. El hook usa `enabled: supervisa && vista === 'historial'`, así que no se llama si no hace falta (AC-2).
- UX-D3 · **Estado en la URL.** `?vista=historial` (`useSearchParams`), y `tipo` y `pagina` también como query params. Al recargar o volver con el navegador se conserva lo que se estaba viendo. Sin el param se muestra "Ficha".
- UX-D4 · **Panel.** Se usa la misma superficie y el mismo h2 que las secciones de la ficha (`Seccion`, con id `sec-historial` y el título "Historial"). A la derecha del título va la nota `Registrado desde {fecha} · Hora de la privada`.
  - **{fecha}:** `primerRegistro` es un ISO completo, así que se convierte con `formatoFechaHora(primerRegistro, zona)` y se muestra solo la parte de la fecha, sin la hora (D-a aceptada). Se hace así porque `formatoFecha` no convierte a la zona de la privada.
  - Si `primerRegistro` es null, se omite la primera parte.
  - En el estado de error no se muestra la nota, porque no hay dato (D-b aceptada).
- UX-D5 · **Filtros con chips.** Son MUI `Chip` clickable: Todos, Titular, TAGs, Tickets y Documentos, que mandan `tipo` = todos|titular|tags|tickets|documentos. El chip seleccionado es `color="primary"` y `variant="filled"`, con `CheckIcon`; los demás son `variant="outlined"`. Llevan `flexWrap`, gap 8 px y altura 32 (44 en xs). Al cambiar de chip se manda `pagina=1` (AC-3).
- UX-D6 · **Fila.** Es una lista `ul/li` con divisor hairline; no se usa tabla porque la frase es larga y en xs se apila.
  - md+: grid `148px | 1fr | 220px` → fecha · [etiqueta de tipo + frase + "Motivo: …"] · [autor + "Autorizó: …"].
  - xs: una sola columna en este orden: fecha, etiqueta + frase, motivo, autor, autorizó. `overflowWrap: anywhere` en la frase y el motivo (AC-6).
  - La frase va en peso 600, tal como la manda la API. **No hay que parsearla** (los números en mono del mockup son solo ilustrativos; el texto plano está bien).
  - Motivo: `Motivo: {motivo}` en `text.secondary` 14 px, y solo si no es null.
  - Autor: `autor === 'residente'` → "App del residente"; si no, `usuario?.nombre`. Si hay `autorizo`, abajo va `Autorizó: {autorizo.nombre}` en `text.secondary`.
  - Etiqueta de tipo: un rectángulo neutro (borde `inputBorder`, radio 2, 12 px) con el texto Titular, TAG, Ticket o Documento. Así se distingue de un vistazo cuando el filtro es "Todos". No lleva color semántico.
  - `antes`/`despues` no se muestran (fuera de alcance).
- UX-D7 · **Fecha.** `formatoFechaHora(m.en, config.zonaHoraria)` (de `useConfiguracion`, igual que en `corte/Corte.tsx`) da algo como "14 dic 2026, 17:43", en mono y `text.secondary`. El orden es el de la API, de la más reciente a la más antigua; no se reordena en el cliente.
- UX-D8 · **Paginación.** `tamano=25`. En md+, el pie muestra `"{desde}–{hasta} de {cantidad} movimientos"` a la izquierda y el MUI `Pagination` (`count = ceil(cantidad/25)`) a la derecha. En xs, el pie muestra "Página n de N · {cantidad} movimientos" centrado y debajo los botones outlined "‹ Anterior" y "Siguiente ›", con `flex: 1` y 44 px. Si `cantidad <= 25`, el pie muestra solo el conteo. Al cambiar de página, el foco va al h2 "Historial" (`tabIndex=-1`).
- UX-D9 · **Estados.** Los chips siempre siguen visibles.
  - Cargando: `<Cargando filas={5} />` dentro del panel. Conviene `placeholderData: keepPreviousData` al paginar para que no salte el alto.
  - Vacío (`cantidad === 0`): bloque centrado `role="status"` con "Sin movimientos" en negrita y debajo "Este titular todavía no tiene movimientos." (con Todos) o "Este titular no tiene movimientos de {titular|TAGs|tickets|documentos}." (con un filtro).
  - Error: `<ErrorConReintento error onReintentar={refetch} />` dentro del panel (AC-5).

## Lógica pura sugerida (`titular/historial.ts` + `.test.ts`)
`quienLoHizo(m)`, `autorizoTexto(m)`, `etiquetaTipo(tipo)`, `textoVacio(tipo)`, `rango(pagina, tamano, cantidad)` y `paginas(cantidad, tamano)`. Las pruebas de Vitest de visibilidad por rol y de transformación salen de aquí (spec, Scope).

## Accesibilidad
- `Tabs` con `aria-label="Ficha del titular"`; el panel lleva `role="tabpanel"` y `aria-labelledby`.
- Chips en `role="group"` con `aria-label="Filtrar movimientos"` y `aria-pressed` en cada chip. El seleccionado no depende solo del color: lleva un ícono de check.
- Lista con `aria-label="Movimientos del titular"`; `Pagination` con `aria-label="Páginas del historial"`.
- Objetivos táctiles de 44 px en xs (chips, pestañas y botones de página). El contraste sale de los tokens existentes (no se agrega ningún color nuevo).
- La prueba e2e con axe a 1366 y a 360 debe pasar sin violaciones.

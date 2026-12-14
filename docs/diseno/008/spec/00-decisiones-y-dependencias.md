# SPEC 008 · T-4 · Decisiones de diseño y dependencias

Fuente visual: "Papel de seguridad" (`src/tema/tokens.ts`, `Panel`/`PanelConfirmar`, `Campo`, `CampoMonto`, `SelectorMeses`, `TiraDeMeses`, `EstadoCobranza`). Referencias: `docs/diseno/004..007`. Código leído en solo lectura desde `origin/develop` @ `54b2f3a`.
Datos de las maquetas: escenario ficticio (Privada Los Encinos, periodo en curso dic 2026, gracia 1, cuota $600.00, plástico $250.00).

## Decisiones (dueño: ux-lead)
- **D-1 "Nuevo TAG" no se renombra a "Plástico (TAG)".** El mismo precio (`tarifas.nuevo_tag`) lo pagan también proveedores, escolares y especiales (P-2); renombrarlo daría a entender que solo es de casas, y cambiaría textos que hoy validan los e2e de por_tag (B-4). En modo por casa la ayuda del campo lo aclara, y en Cobro, talón, Confirmación y PDF el renglón dice "TAG nuevo …" con la línea "Plástico · cubierto por la casa".
- **D-2 "Cuota mensual por casa" solo se ve en privadas Por casa**, primero en la lista. En Por TAG, Precios queda idéntico a hoy (el DTO la copia de la tarifa vigente, R-3).
- **D-3 Panel "Modalidad de cobro" arriba del panel Cobranza**, con su propio "Revisar cambio" y su propio `PanelConfirmar` (no se mezcla con día/gracia/aviso: son cambios con consecuencias distintas y la API los registra aparte en bitácora).
- **D-4 RadioGroup con descripción** (no ToggleButton) para la modalidad: son dos opciones excluyentes que necesitan explicación; el radio da semántica y flechas nativas.
- **D-5 TAGs cubiertos "solo informativos" = sin meses, sin importe y sin Quitar.** Se conserva "Reponer" en los TAGs del titular que cobra (P-5: la reposición se cobra como hoy). Los TAGs de otro titular de la casa se listan con "de <nombre>" y sin acciones.
- **D-6 Etiqueta "Cubierto por la casa" = marco neutro** (borde `inkMuted`, ícono de casa, como SIN ACTIVAR). No usa colores de cobranza: no es un estado, es de dónde viene el pago. El estado del TAG (OK/MOROSO/…) sigue con su chip de siempre.
- **D-7 La tira de meses vive en la cuota de la casa**, no en cada TAG cubierto (sería la misma tira repetida). En la tabla de TAGs, "Pagado hasta" muestra el mes + la etiqueta.
- **D-8 Sin anualidad en la cuota** (P-10): el `SelectorMeses` de la casa usa los atajos 1 · 3 · 6 · 12 (`conAnualidad=false`), tope 12. El aviso "Alt A anualidad para todos los TAGs" no se muestra en un ticket sin TAGs con mensualidad propia.
- **D-9 Casa al corriente**: la cuota no se cobra por omisión (no hay propuesta); la tarjeta se ve compacta con "Cobrar meses de cuota", que la agrega con 1 mes.
- **D-10 Configuración es solo escritorio** (`SoloEscritorio` bajo 600 px): Cobranza, Nueva privada y Precios no tienen móvil 360 nuevo.

## Dependencias con la API (reportar como desviación si no existen)
- **API-1 (bloquea la pantalla 01)**: el conteo de P-13 ("N casas tienen TAGs con pagos distintos") se necesita **antes** de guardar. `GET/PATCH /configuracion` no lo da hoy. Propuesta: un `GET /configuracion/modalidad/impacto` (o `POST /configuracion/impacto` con `{ modalidadCobro }`) → `{ casasDisparejas: number }`. Sin él, la web solo puede mostrar el texto genérico (ver 01, estado "sin conteo").
- **API-2**: Cobro necesita en la propuesta/vista previa la casa (`clave`, `pagadoHasta`, `estado`, `sinPagos`) y la lista de TAGs cubiertos con su titular (`BorradorDto.cuotaCasa?` existe; falta confirmar el shape de respuesta).
- **API-3**: Ficha del titular y `GET /unidades/{id}` deben exponer `pagadoHasta`, estado y atraso de la casa, y por TAG un booleano `cubiertoPorCasa`.
- **API-4**: Cambiar tipo necesita el `pagadoHasta`/estado de la casa de la **unidad elegida** para armar "Qué cambia" (P-15); si no viene, usar el texto sin fecha ("toman el pagado hasta de su casa").
- **API-5**: renglón `cuota_unidad` en `RenglonVistaDto` con `unidadClave`, `desdeMes`, `hastaMes`, `mesesCobrados`, `pagadoHastaAnterior` para `lib/renglones.ts`.

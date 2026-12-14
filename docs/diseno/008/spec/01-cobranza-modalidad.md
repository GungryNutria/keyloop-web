# Pantalla 1 · Configuración > Cobranza · Modalidad de cobro
Frames: `01` (Por TAG, sin cambio) · `02` (confirmar a Por casa, N=12) · `03` (N=0, cuota $0) · `04` (regreso a Por TAG) · `05` (solo lectura) · `06` (error). Solo escritorio 1366.

## Estructura
`Configuración · Cobranza` → nuevo `Panel titulo="Modalidad de cobro"` **arriba** del panel `Cobranza` (D-3), ancho máx. 640 como hoy. Su `PanelConfirmar` aparece debajo de él.

## Textos exactos (es-MX)
- Título del panel: **Modalidad de cobro**
- Opción 1: **Por TAG** — "Cada TAG paga su propia mensualidad."
- Opción 2: **Por casa** — "Cada casa paga una cuota mensual fija que cubre los TAGs de sus residentes. Un TAG nuevo de la casa se cobra solo por el plástico. Proveedores, escolares, personal especial y visitas siguen pagando por TAG."
- Ayuda: "Solo el administrador cambia la modalidad. La cuota mensual por casa se captura en Precios."
- Botón: **Revisar cambio** (deshabilitado si la opción elegida es la guardada).

### Confirmación a Por casa (02, 03, 06)
- Título: `Confirmar cambio: modalidad de cobro de Por TAG a Por casa`
- Fila (`filas`): etiqueta `Cuota` · valor `Cuota mensual por casa: $600.00 (en Precios)`. Si la cuota es $0: `Cuota mensual por casa: $0.00. Captúrala en Precios antes de cobrar.` en color `faltaDato` (#7A4F00), peso 600. No bloquea Guardar.
- Advertencia (`advertencia`, `role="note"`), N > 0:
  - título: `N casas tienen TAGs con pagos distintos; cada casa arrancará con el más reciente.` (con N=1: `1 casa tiene TAGs con pagos distintos; arrancará con el más reciente.`)
  - cuerpo: `Al guardar, cada casa queda pagada hasta el mes más reciente entre los TAGs de sus residentes y todos esos TAGs toman esa fecha: los que iban atrasados quedan al corriente con su casa. Desde ese momento la caja cobra la cuota de la casa y los TAGs de residentes ya no pagan mensualidad propia.`
- N = 0: título `Cada casa arranca pagada hasta el mes de sus TAGs.`; cuerpo igual sin la frase ": los que iban atrasados…".
- Sin conteo (API-1 no disponible o falla): título `Algunas casas pueden tener TAGs con pagos distintos; cada casa arrancará con el más reciente.`
- Cargando el conteo: el título dice `Contando las casas con TAGs disparejos…` y Guardar queda deshabilitado (≤ 1 s esperado).
- Nota: `Proveedores, escolares, personal especial y visitas siguen pagando por TAG. Los tickets ya emitidos no cambian. Solo cambia esta privada.`
- Botones: **Volver** · **Guardar** `Enter`.
- Aviso al guardar (toast `useAviso`): `Modalidad de cobro guardada: Por casa. Solo cambia esta privada.`

### Confirmación a Por TAG (04)
- Título: `Confirmar cambio: modalidad de cobro de Por casa a Por TAG`
- Advertencia: título `Cada TAG conserva lo pagado de su casa.`; cuerpo `Al guardar, cada TAG de residente queda pagado hasta el mismo mes que su casa y vuelve a pagar su propia mensualidad, con el precio de Residente · mensualidad. Los plásticos vendidos y los tickets ya emitidos no cambian.`
- Nota: `Solo cambia esta privada.` · Toast: `Modalidad de cobro guardada: Por TAG. Solo cambia esta privada.`

### Solo lectura (05) — usuario sin `config.administrar` que sí ve Cobranza
- `Esta privada cobra **Por TAG**: cada TAG paga su propia mensualidad.` o `Esta privada cobra **Por casa**: cada casa paga una cuota mensual que cubre los TAGs de sus residentes.`
- `Solo el administrador cambia la modalidad.` Sin radios ni botón.

### Error (06)
Error de la API dentro del `PanelConfirmar` (`error`, `role="alert"`), con el `mensaje` de la API (ej. 403: el que mande la API). El panel no se cierra.

## Estados
guardada = elegida (botón deshabilitado) · cambio pendiente (botón activo) · confirmando (conteo cargando / listo / sin conteo) · guardando (spinner "Guardando" en Guardar) · error · guardado (panel se cierra, toast, la opción guardada se actualiza con `invalidateQueries(['configuracion'])`). Cambiar de opción con el panel abierto lo cierra (`setRevisando(false)`, como hoy).

## Teclado
- Tab entra al grupo en la opción marcada; ↑/↓ (o ←/→) cambian de opción (radio nativo). Espacio marca.
- Revisar cambio → el foco va a **Volver** (patrón AC-UX-10: nunca a la acción que confirma). Enter en Guardar confirma; Esc no hace nada nuevo (igual que hoy en Configuración).
- Al guardar o Volver, el foco regresa a "Revisar cambio".

## Accesibilidad
- `RadioGroup` con `aria-labelledby` al título del panel; cada opción es `FormControlLabel` con la descripción como `aria-describedby` del radio.
- La opción elegida se marca con borde 2 px `primary` (no solo color: también el radio lleno).
- Guardar lleva `aria-describedby` a la advertencia (ya lo hace `PanelConfirmar`).
- Contraste: textos `ink`/`inkMuted` sobre `surface` (ya medidos en `contraste.test.ts`); `faltaDato` sobre `surface` ya medido.

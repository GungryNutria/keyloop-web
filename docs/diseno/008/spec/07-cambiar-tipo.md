# Pantalla 7 · Cambiar tipo en privada Por casa (P-15)
Frames: `24` a residente (casa MOROSO) · `25` a residente (casa sin pagos) · `26` residente → proveedor · `27` 360.
Solo cambian las líneas de "Qué cambia" (`efectosDelCambio`) cuando la privada es Por casa. Todo lo demás del diálogo queda igual.

## Destino Residente (n = TAGs vigentes; `Su TAG`/`Sus n TAGs`)
Antes de elegir unidad: `Al elegir la unidad verás cómo queda con la cuota de su casa.` (en lugar de las líneas).
Con unidad elegida:
1. Casa con pagos: `Sus 2 TAGs quedan cubiertos por la casa UNO-A-102 y toman su pagado hasta: nov 2026.`
   Casa sin pagos: `Sus 2 TAGs quedan cubiertos por la casa ROB-B-204, que todavía no tiene pagos.`
2. Si algún TAG tenía adeudo anterior o atraso propio: `No se cobra adeudo anterior por TAG: desde hoy se paga solo la cuota de la casa.`
3. Carga, según el estado de la casa (`Residente` = nombre del grupo):
   - OK/AVISAR: `La casa está al corriente: sus TAGs entran en la siguiente carga al panel. En la carga pasan al grupo de Residente.`
   - MOROSO: `La casa está en MOROSO: sus TAGs quedan igual y siguen en la siguiente carga al panel. En la carga pasan al grupo de Residente.`
   - SUSPENDER: `La casa está en SUSPENDER: sus TAGs salen de la siguiente carga al panel hasta que se pague la cuota de la casa. En la carga pasan al grupo de Residente.`
   - Sin pagos: `Quedan SIN PAGO y salen de la siguiente carga al panel hasta que se pague la cuota de la casa. En la carga pasan al grupo de Residente.`
4. Las líneas de tenencia/teléfono provisional, iguales que hoy.
Singular: `Su TAG queda cubierto…`, `toma su pagado hasta`, `su TAG queda igual y sigue…`.

## Residente → otro tipo (sale de la casa)
1. `Sus 2 TAGs dejan de estar cubiertos por la casa UNO-A-102 y conservan su pagado hasta: nov 2026.`
2. Según el destino: cobra → `Desde este mes cada TAG se cobra como Proveedor, con su propia mensualidad.` · no cobra → las líneas actuales ("dejan de cobrarse desde hoy…").
3. Si quedan otros residentes en la casa: `La cuota de la casa sigue cubriendo a los demás residentes de UNO-A-102.`
4. `En la carga al panel pasan al grupo de Proveedor.` · `Se quita el tipo de residente (Propietario).` (como hoy).

## Teclado y accesibilidad
Sin cambios: foco inicial en Tipo nuevo; "Qué cambia" es `section aria-live="polite"` (se anuncia al elegir la unidad). 360 a pantalla completa (`useDialogoCompleto`).

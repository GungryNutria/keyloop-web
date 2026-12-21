# Diseño SPEC 024 · Promos: 1 mes de regalo en la anualidad

Mockups del ux-lead (paso 1 del plan del T-0). SPEC: `kb/projects/keyloop/specs/2026-12-21-024-promos.md` (T-0 y Q1-Q8 del Chief).
Maquetas: `mockups.html` (índice) y `NN-pantalla-<ancho>.png|html`. Se generan con `python -I _generar.py` y `sh _capturar.sh`.
Datos ficticios: Demo Norte, mensualidad de residente $500.00. Hoy ficticio: lun 21 dic 2026.
Configuración a 1366 (con riel) y 768 (con ☰). Cobro a 1366×768, con la línea del pliegue.

## Decisiones UX
- **D-1. Pestaña Promos.** Va después de Precios: `/configuracion/promos`, con el subtítulo de siempre («Todo lo de esta pantalla es de esta privada…»). Solo la ve el administrador, como toda Configuración (Q3). Hay una tarjeta por tipo de promo, en una columna de 640 px; hoy solo existe «1 mes de regalo en la anualidad». Se agrega a propósito una 10.ª pestaña (en la 021 los avisos se metieron en Cobranza para no agregarla), porque el Chief pidió una sección de promos.
- **D-2. La tarjeta.**
  - Arriba a la derecha, el interruptor (`Interruptor`, spec 021) con su estado escrito: «Activa» o «Apagada».
  - Debajo, una frase que dice qué hace: se cubren 12 meses y se cobran 11.
  - Después, dos renglones con ícono que dicen dónde aplica: ✓ en caja, con efectivo, transferencia y tarjeta; ⊘ no en el pago en línea del portal. El «no» va en gris, no en rojo, porque no es un error.
  - En una privada por casa (`porCasa`), debajo de esa frase va la nota «Solo para TAGs que pagan su mensualidad; la cuota de la casa se cobra por meses.», que es la ayuda del campo que sale de `Precios.tsx` (frame 11).
  - Siguen las fechas «Desde (opcional)» y «Hasta (opcional)». Vacías, no ponen límite. Las ayudas «Vacío: sin fecha de…» solo salen con la fecha vacía. Las fechas se pueden editar aunque la promo esté apagada, para dejarla lista y encenderla después. Abajo se aclara que las dos fechas cuentan y que manda el día del cobro, en la hora de la privada.
  - Luego, la franja «Hoy» (D-3).
  - Al final, un ejemplo con la mensualidad de residente vigente ($5,500.00 en lugar de $6,000.00) y «Revisar cambio».
- **D-3. La franja «Hoy».** Dice qué hace la caja en este momento con lo guardado (`aplicaHoy` de la API), no con lo que se está editando. Si hay cambios sin guardar, lo aclara.
  - `GET /promos` devuelve `hoy` (la fecha en la zona de la privada) junto con `aplicaHoy`. La etiqueta «Hoy, lun 21 dic» y los estados «Empieza el …» y «Terminó el …» se calculan con ese `hoy`, nunca con el reloj del navegador (como `periodoEnCurso` en AGENTS.md).
  - «Aplica hoy»: verde, el par `cobranza.ok`, como «aplicado» en la 020-f2.
  - «Empieza el …»: contorno en el color primario; también dice cuándo termina.
  - «Terminó el …»: gris (Q8, el switch no se apaga solo). Dice qué hacer: apagarla o cambiar las fechas.
  - «Apagada»: contorno gris.
- **D-4. Validación.** Si «Hasta» es antes de «Desde», el error va bajo «Hasta» y «Revisar cambio» se deshabilita. La API lo rechaza también (CHECK `inicio <= fin`).
- **D-5. Revisar cambio → Confirmar.** Es el mismo patrón que Precios y que Avisos por WhatsApp: `PanelConfirmar` con antes y después por campo y el botón «Confirmar».
  - «Revisar cambio» siempre está visible y se deshabilita si no hay cambios, como en Precios: en esta pestaña no hay otro «Revisar cambio» con el que confundirlo.
  - La nota dice desde cuándo aplica: con «Desde» futuro, «Aplica a los cobros en caja desde el vie 1 ene 2027»; con «Desde» vacío o ya pasado, «… desde que confirmes». También dice que los tickets ya emitidos no cambian y que el pago en línea sigue cobrando 12 meses.
  - Al guardar sale el aviso breve «Promo guardada. Los tickets ya emitidos no cambian.».
- **D-6. Precios.** Se quita el campo «Anualidad · meses que se cobran de 12» y su validación. Porta tag y Tasa de IVA quedan en la misma fila. Se agrega una frase permanente con enlace a `/configuracion/promos`: «La anualidad cobra los 12 meses. El mes de regalo se activa en Promos.». En una privada por casa, la ayuda del campo que se quita pasa a la tarjeta de Promos (D-2).
- **D-7. El talón del cobro.** Justo debajo del renglón «Anualidad» y antes de «Pagado hasta» va la línea «Promo: 1 mes de regalo», con el ícono de regalo y en el color primario (no es un estado de cobranza). A la derecha dice «12 meses por 11», armado con `mesesCubiertos` y `mesesCobrados` del renglón (no fijo en el código).
  - No lleva un monto negativo: el importe del renglón ya es el de 11 meses (lo da la API) y un −$500.00 haría creer que se resta otra vez.
  - Sale una línea por cada renglón anual con `mesesRegalo > 0`; las mensualidades vencidas que van antes no la llevan.
  - Sin promo vigente, el talón queda como hoy: no se muestra nada.
  - Cambiar el método de pago en la caja no cambia el total.
  - La tarjeta del TAG (columna izquierda) no lleva aviso de la promo: solo el talón.
- **D-8. Regla 1366×768.** El talón (total, Confirmar y Cancelar) queda arriba del pliegue y es sticky. La promo suma 20 px por renglón anual, solo en el talón, y cabe hasta con unos 6 TAGs en anualidad. La columna izquierda ya pasaba del pliegue con 2 TAGs antes de esta spec (el Método queda abajo; Alt M lo cambia sin scroll).
- **D-9. La tira con meses vencidos + anualidad.** En el frame 10, la tira del TAG 0004 2210 muestra los 14 meses que cobra el ticket (nov 2026 a dic 2027). Hoy `TiraDeMeses` pinta 12 celdas y, con anualidad, solo raya la anualidad: mostrar también los vencidos es un cambio de la T-2.

## Dudas resueltas (architect, 2026-12-21; todas las ⭐)
- Lado derecho de la línea de la promo: «12 meses por 11», sin monto (D-7).
- Sin aviso de la promo en la tarjeta del TAG (D-7).
- La frase de Precios se queda, con enlace a `/configuracion/promos` (D-6).
- Las fechas se pueden editar con la promo apagada (D-2).
- Privada por casa: la tarjeta lleva la nota de los TAGs que pagan su mensualidad (D-2, frame 11).

## Frames
| # | Frame | Anchos |
|---|---|---|
| 01 | Promos: activa sin fechas («Aplica hoy») | 1366, 768 |
| 02 | Promos: apagada | 1366, 768 |
| 03 | Promos: activa con inicio futuro («Empieza el …») | 1366, 768 |
| 04 | Promos: activa con el fin vencido («Terminó el …») | 1366, 768 |
| 05 | Promos: error, el fin es antes del inicio | 1366, 768 |
| 06 | Promos: Revisar cambio → Confirmar | 1366, 768 |
| 07 | Precios sin el campo de la anualidad | 1366, 768 |
| 08 | Cobro: anualidad con la promo, con tarjeta | 1366×768 |
| 09 | Cobro: anualidad sin promo | 1366×768 |
| 10 | Cobro: 2 TAGs, meses vencidos + anualidad (peor caso, pliegue) | 1366×900 |
| 11 | Promos en una privada por casa | 1366 |

# Diseño SPEC 020 F2 · Pago en línea con Openpay

T-5 del ux-lead. Insumos: SPEC 020 (decisiones F2 del Chief), T-0 F2 §10 y §10.1 (`analisis/2026-12-19-t0-020-f2-openpay.md`), seguridad y legal (`analisis/2026-12-19-f2-seguridad-y-legal.md`), retiro del bot y avisos (§2.3) y SPEC 023 Q7.
Maquetas: `mockups.html` (índice), `NN-pantalla-<ancho>.png|html`. Se generan con `python -I _generar.py` y `sh _capturar.sh` (Edge headless).
Portal: `base.css`, `res.css` y `avs.css` copiados de `docs/diseno/023`. Panel: `panel.css` = `docs/diseno/021/base.css`. Lo nuevo va en `f2.css`.
Cada pantalla a 360 y 1366. Datos ficticios. Marca visible: **InnovAccess**.

## Frames
| # | Pantalla | Tarea | AC |
|---|---|---|---|
| 01 | Inicio con «Pagar $X en línea» | T-6 | AC-24 |
| 02 | Pagar: desglose, casilla de T&C y reembolsos sin marcar | T-6 | AC-24, B12, S4 |
| 03 | Pagar: casilla marcada y «Abriendo Openpay…» | T-6 | AC-24, S4 |
| 04 | Regreso: confirmando | T-6 | AC-24, S6 |
| 05 | Regreso: aplicado, con «Ir a Inicio» | T-6 | AC-24, S6 |
| 06 | Regreso: rechazado, con «Intentar otra vez» | T-6 | AC-24, AC-16 |
| 07 | Regreso: reembolsado por un conflicto | T-6 | AC-24, AC-11 |
| 08 | Pagar: límite de intentos (429) | T-6 | AC-5 |
| 09 | Panel: ticket «En línea» en la lista | T-7 | AC-25 |
| 10 | Panel: detalle del ticket (autor «En línea», sin cajero) | T-7 | AC-25, AC-9 |
| 11 | Panel: reporte de cierre con la fila «En línea» y movimiento posterior | T-7 | AC-13, AC-19, AC-20 |
| 12 | Panel: «Pagos en línea» con el filtro «Con alerta» | T-7 | S19, S25 |
| 13 | 021 mockup 04: las 3 plantillas con el botón URL «Pagar en línea» | 021 | — |

## Decisiones
1. **Pagar es una pantalla, no un botón directo.** Inicio lleva a `/residente/pagar`; la API y Openpay se tocan solo con «Ir a pagar». Ahí caben el desglose, la casilla y lo que la LFPC 76 Bis pide antes de pagar (seguridad, costos, cargos recurrentes, domicilio y aclaraciones).
2. **El monto del botón sale de la API**, no del total de «Lo que debes hoy»: es `borradorAPagar` → `vistaPrevia`, lo mismo que cobraría la caja. Desglose «Debes» + «Por vencer» con los renglones de la caja. Sin anualidad ni parciales («en la caja»). Si algún día se ofrece la anualidad, cobra 12 meses sin mes de regalo (P2) y Pagar lo dice.
3. **Casilla aparte (023 Q7).** «Acepto los términos y condiciones y la política de reembolsos del pago en línea», obligatoria, desmarcada al llegar y sin recordarse. Debajo, el aviso simplificado con el enlace al aviso de privacidad (patrón de la 023, `aria-describedby`). Las 3 ligas abren en otra pestaña. Botón deshabilitado sin mensaje de error (H8).
4. **md: dos columnas** (desglose | tarjeta «Confirma y paga» de 400 px, fija al hacer scroll). xs: una columna; la tarjeta va después del desglose, con el total repetido en el botón.
5. **Regreso con un solo componente de resultado**, centrado (600 px en md), con color por desenlace: azul confirmando, verde aplicado, rojo rechazado, violeta devuelto (el violeta de «reembolso» de la 019). El estado sale siempre de la API, nunca de la URL.
6. **Después va a Inicio con un botón, sin temporizador.** «Ir a Inicio» es la acción principal; no hay redirección automática (WCAG 2.2.1 y para que se pueda descargar el ticket). Si el Chief quiere la redirección sola, se agrega una cuenta regresiva visible con «Quedarme aquí».
7. **El rechazo no culpa ni inventa el motivo.** «Intentar otra vez» vuelve a Pagar (casilla desmarcada, monto recalculado). `expirado` usa la misma tarjeta con su título.
8. **El límite de intentos es información, no error** (azul). Va arriba del total y deja «Ir a pagar» deshabilitado con la hora de reintento.
9. **Panel: «Cobró» en la lista y en el detalle.** El ticket en línea no tiene cajero: se marca «En línea» (borde azul con globo), distinto de «Tarjeta» de la caja. El detalle explica «sin cajero», la pasarela y la autorización, y que anular devuelve a la tarjeta.
10. **Corte.** «En línea» es una fila más del reporte (012) con gastos «—». El flujo del efectivo (011) no cambia; un pago confirmado después del cierre sale en «Movimientos después del cierre» con efecto $0.00 y una frase para que nadie pida un ajuste.
11. **«Pagos en línea» con entrada propia en el riel** (supervisor y admin, `pago.ver`) y el número de alertas, porque en el piloto se revisa a diario. Filtro por omisión «Con alerta». Cada alerta dice qué hacer. Sin acciones de escritura en la F2.
12. **Plantillas 021:** las 3 del análisis §2.3, encabezado fijo, «Paga en caja o en línea» y el botón URL fijo «Pagar en línea» a `/residente`. Por WhatsApp no se paga ni llega «Pago recibido».

## Pendientes y supuestos
- Textos de T&C, política de reembolsos, domicilio y teléfonos: de ejemplo; los redacta InnovAccess con su abogado (B12). Rutas propuestas `/residente/terminos` y `/residente/reembolsos`.
- «Se reactiva con la siguiente actualización del acceso de la privada»: depende de la carga al panel; lo confirma la T-6.
- Correo para Openpay (Q6): si el titular no tiene, Pagar pide el dato con el patrón «Completar» de la F1 (no se dibujó).
- `docs/diseno/021/04-*` sigue con la versión vieja; el 13 de esta carpeta la reemplaza.

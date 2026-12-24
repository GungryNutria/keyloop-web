# Diseño SPEC 035 · Aprobación automática del administrador e Historial

Mockups del ux-lead. SPEC: `kb/projects/keyloop/specs/2026-12-23-035-autoaprobacion-admin.md`.
Resumen: `00-resumen.png`. Índice: `mockups.html`. Se generan con `python -I _generar.py` y `sh _capturar.sh`. Datos ficticios.
Las notas amarillas no son parte de la pantalla.

**Idea:** el administrador usa los formularios de hoy. No hay popup, paso ni confirmación nuevos. Cambian el texto del botón, el efecto que se muestra y el resultado: hecho, no «pendiente».

## Frames (cada uno a 360 y 1366)
| # | Pantalla | Regla |
|---|---|---|
| 01 | Agregar descuento: solo cambia el aviso del diálogo | R1, R2 |
| 02 | Descuento aprobado, en el ticket recién cobrado | R1, R2 |
| 03 | Anular ticket: formulario de hoy, con el efecto por TAG | R1, R2 |
| 04 | Ticket anulado | R1 |
| 05 | Suspender: justificación y reembolso en el mismo formulario | R1, R2 |
| 06 | TAG suspendido | R1 |
| 07 | Cancelar un gasto | R1, R2 |
| 08 | Gasto cancelado | R1 |
| 09 | Ajustar saldo: sin cambios de pantalla | R1 |
| 10 | Error: no se pudo anular | R5 |
| 11 | Error: día cerrado, al suspender con reembolso en caja | R5 |
| 12 | Error: sin conexión | R5 |
| 13 | Por autorizar: la propia que ya estaba pendiente, con Aprobar | Notas |
| 14 | Mis solicitudes, con la marca | R3 |
| 15 | Cajero, sin cambios (el supervisor ve lo mismo) | R4 |
| 16 | Supervisor en Por autorizar: no aprueba lo suyo | R4 |
| 17 | Historial | R6 |
| 18 | Historial filtrado por la marca | R6 |
| 19 | Historial sin resultados | R6 |

## Textos exactos (solo administrador)
### Formularios
| Lugar | Hoy | Nuevo |
|---|---|---|
| Descuento, aviso del diálogo | Se generará una solicitud de descuento para revisión. … | **Se aprueba al cobrar.** Queda en el Historial de Solicitudes. |
| Ticket, botón que abre | Solicitar anulación | Anular ticket |
| Anular, título | Solicitar anulación del ticket {n} | Anular el ticket {n} |
| Anular, efecto | Si se autoriza… | Al anularlo: |
| Anular, por TAG | — | {TAG} regresa a pagado hasta {mes} · {TAG} se cancelará · {TAG} vuelve a {estado} con pagado hasta {mes} (`textoDeRegreso`) |
| Anular, casa | Si se autoriza, la casa… | La casa {clave} regresa a pagado hasta {mes} y sus TAGs con ella. (`textoDeRegresoDeCasa`) |
| Anular, nota | Mientras esté pendiente, el ticket sigue vigente y cuenta. | El ticket deja de contar. No se puede deshacer. |
| Anular, botones | Volver · Solicitar anulación | Volver · Anular ticket |
| Ficha, botón que abre | Solicitar suspensión | Suspender |
| Suspender, título | Solicitar la suspensión del TAG {n} | Suspender el TAG {n} · Suspender la casa {clave} |
| Suspender, texto (TAG) | La revisa un supervisor o un administrador… | El TAG se suspende hoy (desde {mes}), deja de generar cobro y sale de la siguiente carga. |
| Suspender, texto (casa) | ídem | La casa se suspende hoy (desde {mes}) y sus TAGs salen de la siguiente carga. |
| Suspender, título del bloque | Al aprobar | Reembolso |
| Suspender, botones | Volver · Enviar solicitud | Volver · Suspender y reembolsar {monto} / Suspender sin reembolso |
| Gasto, texto | Otra persona autoriza la cancelación… | El gasto deja de contar en la caja. No se puede deshacer. |
| Gasto, botones | Volver · Pedir cancelación | Volver · Cancelar gasto |
| Ajuste | — | Sin cambios |

El resto del bloque de reembolso (topes, método, retenidos, resumen) conserva los textos de `DetalleSuspension.tsx`.

### Resultado
| Lugar | Texto |
|---|---|
| 02, bajo el folio | Descuento de {monto} aprobado. |
| 04, aviso breve | Ticket {n} anulado. |
| 04, recuadro | ANULADO · Anuló {nombre} · {fecha y hora} · Motivo: {motivo} |
| 06, aviso breve | TAG {n} suspendido · reembolso {monto} en efectivo. / … por transferencia. / … de lo pagado en línea. / TAG {n} suspendido sin reembolso. |
| 08, aviso breve | Gasto {n} cancelado. |
| Ajuste, aviso breve | Saldo ajustado: {monto}. (hoy) |
| Mientras se envía | Anulando… · Suspendiendo… · Cancelando… (botón deshabilitado) |

### Errores
Van dentro del formulario, arriba de los botones. Se conserva lo escrito.
| Caso | Título | Detalle |
|---|---|---|
| Anular, cualquier rechazo de la API | No se anuló el ticket. | `mensaje` de la API |
| Suspender, cualquier rechazo | No se suspendió el TAG ni se reembolsó nada. (casa: No se suspendió la casa ni se reembolsó nada.) | `mensaje` de la API |
| Suspender, `DIA_CERRADO` | ídem | La caja de este día ya se cerró: no se puede registrar el reembolso. Hazlo mañana. |
| Suspender, `SUGERIDO_CAMBIO` | ídem | `mensaje` de la API; el reembolso se recalcula y la justificación se conserva |
| Gasto, rechazo | No se canceló el gasto. | `mensaje` de la API |
| Ajuste, rechazo | — | Como hoy |
| Sin conexión | No se pudo conectar con el servidor. | Revisa la conexión y reintenta. No se {anulará, suspenderá, cancelará} dos veces. El botón dice «Reintentar». |

Sin conexión no afirma que no pasó nada: la respuesta pudo perderse después de guardar. Al recuperar la red se relee el ticket, el TAG o el gasto; si ya cambió, se muestra el resultado y no el error.

### Solicitudes
| Lugar | Texto |
|---|---|
| Pestañas | Por autorizar · Mis solicitudes · Historial |
| Marca | Aprobada automáticamente (administrador) |
| Filtros | Tipo · Resultado · Resueltas desde · Hasta · Solo aprobadas automáticamente · Quitar filtros |
| Opciones de Tipo | Todos · Descuentos · Anulaciones · Suspensiones · Cancelaciones de gasto · Ajustes del corte · Activaciones de TAG |
| Opciones de Resultado | Todos · Aprobadas · Rechazadas |
| Columnas | Solicitud · Monto · Pidió · Resultado |
| Paginación, 1366 | 1–25 de 132 solicitudes |
| Paginación, 360 | Página 1 de 6 · 132 solicitudes · Anterior · Siguiente |
| Vacío con filtros | **Sin resultados** Ninguna solicitud coincide con estos filtros. |
| Vacío sin filtros | **Sin solicitudes resueltas** Aquí aparecen al aprobarse o rechazarse. |
| Fechas al revés | La fecha inicial es posterior a la final. |

## Decisiones
1. **Rojo en «Anular ticket» y «Cancelar gasto»**, porque ya no hay una segunda persona que lo detenga. Suspender va en azul: se puede reanudar.
2. **El efecto por TAG se lee en el formulario, arriba del motivo.** No es otra confirmación.
3. **Suspender a 1366 usa dos columnas (1060 px):** datos a la izquierda, reembolso a la derecha, todo sin desplazar. A 360, pantalla completa y una columna.
4. **El descuento no mueve nada del cobro.** Se quita el recuadro azul y queda una línea; el foco y la impresión no cambian.
5. **Reposición:** hoy se activa al cobrarla y no crea solicitud. No necesita pantalla. Deshacerla es anular su ticket (03).
6. **La marca es neutra** (contorno en tinta, ícono y texto): no es un error. En «Mis solicitudes» sustituye a «La aprobó {nombre}».
7. **La marca sale de `autoaprobada` de la API: aprobada y resuelta por quien la pidió.** Por eso también la lleva la propia que ya estaba pendiente y el administrador aprueba a mano. La bitácora sí las distingue.
8. **Historial:** la última resuelta primero, 25 por página. Las fechas filtran por resolución. Los filtros y la página van en la URL. Marcar la casilla pone Resultado en «Aprobadas»; elegir «Rechazadas» la desmarca.
9. **Monto por tipo:** descuento, total del ticket anulado, reembolso total de la suspensión, gasto o ajuste con signo. Sin monto, «—».

10. **Ticket anulado:** se quita «Qué pasó con cada TAG», y la línea «Pagado hasta … · ahora …», porque ya no son ciertos.

## Teclado y accesibilidad
- **El Enter repetido del cobro no hace nada nuevo:** al llegar al ticket el foco va a «Siguiente», como hoy.
- **Anular:** «Anular ticket» abre el formulario y el foco va al motivo. Ahí Enter hace salto de línea. El botón rojo sigue deshabilitado sin motivo, así que dos Enter seguidos no anulan.
- **Suspender y gasto:** foco inicial en el motivo. Enter dentro de un monto no envía.
- **Escape** cierra sin hacer nada, salvo mientras se envía.
- **Foco al terminar:** anular, al recuadro ANULADO (con foco visible; se anuncia), no a «Siguiente» ni «Volver»: un Enter oprimido o repetido sacaría del ticket; suspender, al título «TAGs»; gasto, al título de la lista.
- **Foco en error:** se queda en el botón y el recuadro se anuncia con `role="alert"`. Si falta un dato, va al campo.
- El botón se bloquea al primer envío. No hay atajos nuevos.
- 44 px o más a 360. Contraste AA revisado con axe en los 38 frames.
- A 360 las tres pestañas caben con 8 px de relleno lateral.

## Datos que faltan en la API
Lo que hoy existe sale de `SolicitudDto`. Falta:
1. **Efecto de anular antes de anular.** `regresos` solo llega al crear la solicitud o en las pendientes. La web lo arma con `state.tagsCreados`, que se pierde al abrir el ticket después: ahí no diría que un TAG se cancela.
2. **Reembolso sugerido antes de suspender.** `sugerido` solo llega al crear la solicitud o en las pendientes.
3. **Una sola llamada para suspender** con justificación y reembolso, con `SUGERIDO_CAMBIO` si cambió.
4. **La marca** en `SolicitudDto` (por ejemplo, `automatica`). La web no compara nombres: usa el dato de la API (decisión 7).
5. **Saber que quedó hecho:** la respuesta de cada acción debe decir si se aprobó, para no depender solo del rol en la web.
6. **Ajuste del administrador:** hoy se aplica sin crear solicitud. Para salir en el Historial debe guardarla.
7. **Historial:** filtros por tipo, resueltas, rango de `resueltaEn` y marca; orden por resolución; total de filas filtradas. Hoy solo hay `estado`, `mias`, `pagina` y `tamano`, y se ordena por creación.
8. **Monto de la anulación** en la lista: hoy la web pide cada ticket por separado.
9. **`autorizable` en las propias pendientes:** hoy lo impiden dos reglas, haberla pedido y haber cobrado el ticket.
10. **Reintento seguro:** la misma acción repetida tras perder la respuesta no debe reembolsar dos veces.

## Cuidado con los e2e
«Anular ticket» abre y confirma, pero nunca se ven los dos a la vez. «Cancelar gasto» contiene «Cancelar», y «Suspender» está dentro de «Suspender y reembolsar»: usar `exact: true`.

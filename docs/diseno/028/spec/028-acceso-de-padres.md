# Diseño SPEC 028 · Acceso de padres de familia

Mockups del ux-lead. SPEC: `kb/projects/keyloop/specs/2026-12-22-028-vacaciones-escolares.md`, sección «ALCANCE VIGENTE» (S1 a S11).
Índice: `mockups.html`. Se generan con `python -I _generar.py` y `sh _capturar.sh`. Datos ficticios (Demo Norte).
**Aprobados por el Chief el 2026-12-22 (vía alicia):** frames 01 a 15 y los permisos de abajo. Después pidió el alta (16, 17) y el ciclo único (18 a 20 y panel izquierdo de 01 a 04): falta su visto bueno visual.
Escritorio a 1366×768 sin scroll de página. A 360: Caja, Ficha, Búsqueda y Alta; Configuración y Carga al panel son de escritorio (`soloEscritorioBajo: 600` en `navegacion.ts`).

## Frames
| # | Frame | Anchos | SPEC |
|---|---|---|---|
| 01 | Ciclos: acceso abierto | 1366 | S1 |
| 02 | Ciclos: acceso suspendido, falta generar la carga | 1366 | S1, S7 |
| 03 | Confirmar: suspender | 1366 | S2, S3, S7 |
| 04 | Confirmar: reabrir | 1366 | S5, S7 |
| 05 | Caja: suspendido, falta generar la carga | 1366, 360 | S7 |
| 06 | Caja: suspendido y ya con carga (cajero) | 1366, 360 | S4, S8 |
| 07 | Caja: reabierto, falta generar la carga | 1366, 360 | S7 |
| 08 | Carga: salen por «Acceso de padres suspendido» | 1366 | S2, S7 |
| 09 | Carga: regresan por «Acceso de padres reabierto» | 1366 | S5, S7 |
| 10 | Ficha de un padre con el acceso suspendido | 1366, 360 | S4, S8 |
| 11 | Ficha con un segundo TAG moroso | 1366 | AC-4 |
| 12 | Cambiar entre padre de familia y personal escolar | 1366, 360 | S8 |
| 13 | Ficha sin ese dato | 1366, 360 | S2, S8 |
| 14 | Ficha de personal escolar | 1366, 360 | S2 |
| 15 | Búsqueda | 1366, 360 | S8 |
| 16 | Alta de un escolar con «Relación con la escuela» | 1366, 360 | S8 |
| 17 | Alta: error si no se elige | 1366, 360 | S8 |
| 18 | Ciclo escolar: sin capturar | 1366 | S9 a S11 |
| 19 | Ciclo escolar: el fin no es posterior al inicio | 1366 | S9 a S11 |
| 20 | Ciclo escolar: ya terminó | 1366 | S9 a S11 |

## Permisos definitivos
| Acción | Cajero | Supervisor | Administrador |
|---|---|---|---|
| Suspender o reabrir el acceso (01 a 04) | No | No | Sí |
| Cambiar las fechas del ciclo (01, 18 a 20) | No | No | Sí |
| Ver el aviso «suspendido» en Caja (06) | Sí | Sí | Sí |
| Ver «falta generar la carga» y generarla (05, 07 a 09) | No | Sí | Sí |
| Elegir la relación en el alta (16) | Sí | Sí | Sí |
| Completar la relación cuando falta (13) | Sí | Sí | Sí |
| Cambiar una relación ya capturada (12) | No | Sí | Sí |

El switch usa `config.administrar`, como toda Configuración. Esto sustituye a S6 de la SPEC, que suponía también al supervisor.

## 01, 02 · Panel «Acceso de padres de familia»
- Dos columnas iguales desde `lg`; una debajo de ese ancho. A la izquierda, «Ciclo escolar» y «Tope de vigencia escolar»; el tope no cambia. Se quita el `maxWidth: 720` de `Ciclos.tsx`.
- `Interruptor` con su estado escrito: encendido = «Abierto», apagado = «Suspendido». Ojo: la SPEC llama «encendido» a la suspensión; en pantalla el switch es el **acceso**.
- «Desde cuándo y quién». Si nunca se ha cambiado: «Abierto. Nunca se ha suspendido.»
- **«Afecta a»:** padres con al menos un TAG que entraría a la carga si el acceso estuviera abierto, y cuántos TAGs. El renglón de los que no tienen el dato se oculta si son 0.
- **«Falta generar la carga»** sale tras suspender o reabrir y se quita al generarla. Al reabrir dice «Los padres no pueden entrar hasta que la generes y la subas al panel.»

## 01, 18 a 20 · Panel «Ciclo escolar»
- **Un solo ciclo por privada** (ajuste del Chief): Inicio, Fin y Guardar. Se quitan la lista, el campo Nombre y «Agregar ciclo».
- **Nombre derivado** de los años de las fechas guardadas: «2026-2027», o «2027» si inicia y termina el mismo año. Es solo lectura.
- **Guardar** se habilita con las dos fechas, el fin posterior al inicio y algún cambio. Al guardar: «Fechas del ciclo guardadas.»
- **Error:** «El fin debe ser después del inicio.» bajo los campos, con Fin en error. Fin igual a Inicio también es error.
- **Terminado** (`hoy` de la API posterior al fin): aviso «El ciclo terminó el {fin}» y «Actualiza las fechas del nuevo ciclo.» Se quita al guardar un fin de hoy en adelante.
- **Sin capturar:** campos vacíos; el cobro no propone fecha, como hoy sin ciclos.
- Ayuda fija: «Estas fechas se proponen al cobrar a un escolar. Cambiarlas no modifica lo ya pagado.» Sustituye a «Los ciclos solo precargan “Vigente hasta”; no son obligatorios.»
- El ciclo no mueve el switch: al terminar, el acceso se suspende a mano.

## 03, 04 · Confirmación
- El switch no se mueve hasta confirmar. Foco inicial en Cancelar; Esc cancela.
- «Suspender e ir a Carga» (o «Reabrir e ir a Carga») guarda y abre `/carga`. «Solo suspender» guarda y se queda.
- Si falla, el error va dentro del diálogo y el switch conserva su estado.

## 05 a 09 · Aviso (`AvisoDeCorte.tsx`)
| Estado | Quién lo ve | Botón en Caja |
|---|---|---|
| Suspendido, falta la carga | Supervisor y administrador | Ir a Carga al panel |
| Reabierto, falta la carga | Supervisor y administrador | Ir a Carga al panel |
| Suspendido, ya con carga | Todos, también el cajero | Ninguno |

- El cajero ve siempre el tercero mientras esté suspendido: no pide `GET /cargas`.
- **Un solo aviso a la vez.** Si también está pendiente el corte, gana el de padres y agrega «También incluye el corte del {corte}.»: una carga resuelve los dos. Con el tercero y el corte pendiente, gana el del corte.
- En Carga, los que piden generar agregan «Revisa el resumen y descarga.»

## 08, 09 · Vista previa de la carga
- «Acceso de padres suspendido» va después de «Entran» y aparte de suspensión y falta de pago.
- «Acceso de padres reabierto» es un grupo aparte y no un texto por renglón: pueden ser decenas.
- Con listas largas aplica el desplazamiento interno de hoy (`LISTA_DESPLAZABLE`).

## 10, 11, 14, 15 · Ficha y búsqueda
- **Etiqueta «Acceso de padres suspendido»:** contorno en tinta con birrete. Ni violeta (Suspendido) ni roja (Moroso). En la ficha acompaña a «Al corriente»; no lo sustituye.
- Solo va en TAGs que entrarían con el acceso abierto. Uno moroso, suspendido o sin activar conserva su propio motivo (AC-4).
- Cobrar, Reponer y Solicitar suspensión no cambian.
- El subtítulo de TAGs sustituye a «n de m entran en la siguiente carga al panel». En personal escolar se conserva y se agrega la aclaración, solo mientras esté suspendido.
- Búsqueda: los filtros no cambian; no sale en «Moroso» ni en «Suspendido».

## 12, 13 · Relación con la escuela (`puesto`)
- «Padre de familia» y «Personal escolar» (profesores y directores). Junto al nombre y no en Datos: decide el acceso, y así la ficha con dos TAGs cabe en 768 px.
- Cambiar: supervisor y administrador, como Editar. El cajero ve el dato sin «Cambiar».
- Falta el dato: texto e ícono `faltaDato` con «Completar», que abre el mismo diálogo sin opción marcada. Lo completan los tres roles. Solo pasa con titulares anteriores o importados.

## 16, 17 · Alta de un escolar
- «Relación con la escuela» solo aparece con el tipo Escolar, antes de Escuela. `ToggleButtonGroup` exclusivo.
- **Obligatorio y sin opción marcada.** Al volver de un paso posterior conserva lo elegido.
- Sin elegir, Siguiente (o Enter) no avanza: borde de error, «Elige si es padre de familia o personal escolar.» y foco en el campo, o en el primero con error si hay otro antes.
- El dato sale también en el resumen del paso 4.
- Con el acceso suspendido, un padre nuevo se puede dar de alta y cobrar; entra a la carga al reabrir.

## Otros textos que hoy prometen la carga (sin frame)
Con el acceso suspendido y un padre, «entra en la siguiente carga» pasa a «entra al reabrir el acceso de padres»:
`Confirmacion.tsx:139` (TAG nuevo), `Ficha.tsx:104` (Activar), `reactivar.ts:31` (Reactivar) y `lib/suspension.ts:58` (Reanudar).

## Lo que el diseño necesita de la API
1. Estado del acceso con instante y nombre de quién lo cambió, legible también por el cajero (sin el conteo).
2. Conteo de padres, TAGs y padres sin el dato.
3. **«Falta generar la carga»:** comparar el **instante** del cambio con el de la última carga, no solo el día. Si a las 9:00 se genera la carga y a las 11:00 se suspende, comparar por día ocultaría el aviso.
4. Motivos de salida y de regreso propios en la vista previa.
5. Un ciclo por privada: leerlo (o vacío) y guardarlo con inicio y fin. Si hay varios guardados, la API elige cuál según S11.
6. Etiqueta en ficha y búsqueda; `puesto` en alta, completar y edición. Si la API lo hace obligatorio en el alta, la web debe salir en la misma ventana.

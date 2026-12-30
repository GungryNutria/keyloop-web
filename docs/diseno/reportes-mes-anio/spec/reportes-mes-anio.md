# SCRUM-45 T1 (SPEC 054) · Reportes de Mes y de Año. Especificación para frontend y para el PDF

Índice de frames: `../mockups.html`. Los frames son la app de hoy con la API simulada y las pantallas nuevas puestas en memoria (`../_Periodo.jsx`, `../_servir.mjs`): `src/` no se toca. Personas y cifras inventadas, con la forma de `periodo.dto.ts` (keyloop-api, `feat/054-reportes-mes-anio-api`) y los cuadres comprobados en `../_datos.ts`: dic 2026 = MTD de Día, 2026 = YTD de Día, oct 2027 en Año = Mes.

> **Corregido el 2026-12-29 con el contrato publicado (keyloop-api 386a960), y manda sobre los frames:** «Sin cerrar» sale de `filas[].diasSinCerrar`, nunca de los montos; el texto dice «con efectivo» (`2 días con efectivo sin cerrar`), y en una privada que nunca ha cerrado no hay días sin cerrar (el frame 07 los marca). Los frames, `_Periodo.jsx` y `_datos.ts` no se rehicieron.

Sufijos: `-1366` escritorio, `-1180` iPad, `-390` celular; `-completa` es la pantalla entera.

| Criterio | Frames |
|---|---|
| Lo primero: cobrado, gastos y neto | 01 a 04 |
| Un renglón por día o por mes | 02 (31 días), 04 (12 meses) |
| Selector, sin futuros | 05, 06, 11 |
| En curso · días sin cerrar · cambios después del cierre | 01, 03 · 01 a 04, 07 · 01 a 04 |
| Sin días cerrados · sin datos · cargando · error | 07 · 08 · 09 · 10 |
| PDF | `pdf-*.pdf` y sus imágenes |

## 1. Direcciones y permisos
- `/reportes/mes?mes=AAAA-MM` y `/reportes/anio?anio=AAAA`. Sin parámetro, el periodo que contiene `hoy` de `GET /configuracion`. Es el mes calendario, no `periodoEnCurso`.
- Supervisor y administrador. El cajero ve «Sin permiso» y no se llama a la API. Las dos pestañas se agregan a la lista de SCRUM-46, entre Día y Proyección.
- Cambiar de periodo escribe la URL con `replace` y `flushSync: true`: dos toques seguidos en la flecha son dos meses. Abrir un día o un mes desde un renglón **sí** agrega historial, para que Atrás regrese.

## 2. Orden de la pantalla
1. `h1`, estado del periodo, selector y «Descargar PDF».
2. **Cobrado − Gastos − Devoluciones = Neto** (24 px; 18 y 22 en celular). `dl` con los signos fuera del nombre accesible. «Devoluciones» solo sale si `resultados.reembolsos` viene; sin ella la cuenta sería falsa.
3. **Por forma de pago** y **Cortes de caja**, lado a lado desde 1180 px (1.8 : 1) y uno sobre otro por debajo. La tabla de formas de pago va dentro de `Desplazable`, por si un año trae cifras más anchas.
4. Gráfica.
5. **Día por día** o **Mes por mes**.

### Selector
- Flecha anterior, botón con el periodo y flecha siguiente. 44 px a todo ancho de pantalla; a menos de 600 px ocupa todo el renglón.
- Límites: `hoy` por arriba y `datosDesde` por abajo. En el límite la flecha lleva `aria-disabled`, no `disabled`, para no perder el foco al llegar. Mientras `datosDesde` no se conoce, la flecha anterior funciona.
- Mes abre un `Popover` (`role="dialog"`, «Elegir mes») con el año, sus flechas y los 12 meses; el foco cae en el elegido y los que no se pueden van deshabilitados. Año abre un `Menu` con los años, del más nuevo al más viejo.

### Cortes de caja
Retiros para corte, Faltantes y Sobrantes son tres cifras sueltas: **sin signos de operación, sin total y sin restarse del neto**. Nunca se pinta «neto − retiros» ni «sobrantes − faltantes». `null` → «—»; un 0 con días cerrados → `$0.00`. Es el único lugar con cifras guardadas al cerrar: todo lo demás de la pantalla es en vivo.

### Gráfica
Columnas apiladas por forma de pago. Responde lo que la tabla no trae: qué días se junta el cobro y cuánto de eso es efectivo (cuándo hace falta más gente en caja y cuándo habrá efectivo que retirar). Sin montos sobre las columnas. Eje con todos los días o meses del periodo; en Mes, domingos con fondo. Se reutilizan `columnasPorDia` y `rellenos.tsx`; hay que agregar el eje de montos y la versión angosta (326 de ancho, un número cada 5 días). Sin cobros, no sale.

### Renglones
- **Desde 1024 px (`md`), tabla:** Día, Cobrado, Gastos, Devoluciones (si las hubo), Neto, Tickets y Corte; en Año, Días cerrados. Encabezado fijo al desplazarse (`sticky` con `top` −24 px, y −16 en celular: `main` tiene ese margen interior y con 0 se ven renglones por encima), renglones de 44 px, sin desplazamiento horizontal.
- **Por debajo de 1024 px, lista:** día, Cobrado y Neto; debajo, solo lo que hubo. Incluye iPad vertical. A menos de 600 px el mes va abreviado.
- La API no manda retiros, faltantes, sobrantes ni cambios por renglón: solo del periodo. No se agregan columnas para eso; el detalle está en Día.
- Todo el renglón se toca. El enlace real es el día o el mes; en la tabla, el clic en otra celda hace lo mismo con `onClick` del `tr` (no `position: relative` en el `tr`: falla en Safari viejo).
- Los ceros van en gris; lo que hubo resalta.
- Un día por renglón, del 1 a `hasta`, sin días futuros. En Año, sin meses futuros.
- Lo anterior a `datosDesde` se junta en un solo renglón con «—», sin enlace: `Enero a septiembre`, `1 al 4`.
- «Con más cobro» es un dato de `filas`. No se calcula ningún porcentaje en la web.

| Renglón de Mes | Cifras | Corte |
|---|---|---|
| `cortes` = 1 | montos, aunque sean `$0.00` | `Cerrado` |
| `cortes` = 0 y `diasSinCerrar` = 1 | montos | `Sin cerrar` (marco neutro) |
| Hoy, `cortes` = 0 | montos | `En curso` |
| `cortes` = 0 y `diasSinCerrar` = 0, antes de hoy | montos | — |
| Sin movimiento, sin corte y `diasSinCerrar` = 0 | — | — |

La web no deduce «Sin cerrar» de los montos: la API cuenta también un día cuyo único movimiento fue una devolución en efectivo, y no cuenta los anteriores al primer cierre de la privada. `filas[].cortes` es un número: los días cerrados del renglón.

## 3. Textos exactos

| Dónde | Texto |
|---|---|
| `h1` | `Reporte del mes · dic 2026` · `Reporte del año · 2026` |
| Estado | `Demo Norte · 1 al 14 dic 2026` · `Demo Norte · 1 ene al 14 dic 2026` · marcas `Mes en curso` / `Año en curso` y `2 días con efectivo sin cerrar` / `1 día con efectivo sin cerrar` |
| Datos tardíos | `Datos registrados desde el 1 oct 2026; no incluye lo anterior.` |
| Selector | etiqueta `Mes` / `Año`; botón `Diciembre 2026` / `2026`; nombres accesibles `Mes anterior: nov 2026`, `Mes siguiente: ene 2027`, `Año anterior: 2025`, `Diciembre 2026, elegir mes`, `2026, elegir año` |
| Resumen | `Cobrado` (`188 tickets`) · `Gastos` (`en efectivo`) · `Devoluciones` · `Neto` |
| Forma de pago | `Por forma de pago`; columnas `Método`, `Cobrado`, `%`, `Gastos`, `Neto`; `− Devoluciones`; `Total` (en celular, `Total cobrado`); `Todos los gastos son en efectivo.` |
| Cortes | `Cortes de caja` · `Retiros para corte` · `Faltantes` · `Sobrantes` · `Lo que se guardó al cerrar 10 días.` / `Lo que se guardó al cerrar un día.` |
| Sin cerrar | `2 días con efectivo sin cerrar. Lo cobrado y los gastos sí están sumados.` Nunca invita a cerrarlos |
| Cambios | `1 día con cambios después del cierre: +$45.50 en efectivo. El neto ya los incluye; el retiro y las diferencias siguen como se guardaron.` |
| Retiros | `Un retiro puede llevar efectivo de meses anteriores: no se resta del neto.` (en Año, `años`) |
| Ningún día cerrado | `Sin días cerrados: no hay retiros ni diferencias que mostrar.` |
| Gráfica | `Cobrado por día y forma de pago` / `Cobrado por mes y forma de pago` · `De abajo hacia arriba:` · `Domingo` · `Día con más cobro: sáb 12 dic 2026, $27,680.00.` / `Mes con más cobro: …` |
| Renglones | `Día por día` / `Mes por mes` · `Toca un día para abrir su reporte.` / `Toca un mes para abrir su reporte.` |
| Columnas | Mes: `Día`, `Cobrado`, `Gastos`, `Devoluciones`, `Neto`, `Tickets`, `Corte` · Año: `Mes`, las mismas y `Días cerrados` |
| Total | `10 cerrados` en Corte; en Año, el número |
| Lista | `17 tickets · gastos −$1,680.00 · devoluciones −$700.00` · en Año, además, `24 días cerrados` · marcas `Sin cerrar`, `En curso` |
| Nota al pie | `Estas cifras se calculan al momento. «—» es que no hubo movimientos.` |
| Sin datos | `Sin datos` / `No hay movimientos en sep 2026.` / `Los datos de Demo Norte empiezan el 1 oct 2026.` / botón `Ver oct 2026`. Las dos últimas, solo si el periodo es anterior a `datosDesde` |
| Futuro o dirección mal escrita | el `mensaje` de la API y el botón `Ver dic 2026` (el periodo en curso) |
| Error | el de hoy: `Algo salió mal.` / `Reintentar` |
| Cajero | `Reporte del mes es del supervisor y el administrador` / `Reporte del año es …` |
| PDF | `Descargar PDF` · `Generando PDF…` · `No se pudo generar el PDF. Reintenta.` (igual que en Día) |

`−` es U+2212 en todos los montos negativos de estas pantallas. Se dice «Retiro para corte»; la palabra «banco» no aparece.

## 4. Estados
- **Cargando:** el título y el selector cambian de inmediato; las cifras del periodo anterior se quitan y sale el esqueleto de hoy (después de 300 ms). PDF deshabilitado. Se puede seguir cambiando de mes.
- **Sin datos:** todas las `filas` sin movimiento ni cierre. No se pinta ninguna cifra ni la gráfica; PDF deshabilitado.
- **Error 5xx o sin red:** `ErrorConReintento`; el selector sigue vivo.
- **400 o 422:** el mensaje de la API con `role="alert"`; el selector se para en el periodo en curso.
- **Corregido (SCRUM-44):** no se construye ahora; no hay campo. Su lugar será la columna «Corte»: `Cerrado · corregido`.

## 5. PDF
Carta horizontal, 792 × 612 pt, márgenes 28, 28, 28 y 36 abajo. El renderizador de hoy trae A4 fijo (`PAGINA_ANCHO`, `ALTO_UTIL`): hay que volverlo parámetro sin cambiar el de Día ni el de Proyección.

- **Mes, 2 hojas.** Hoja 1: encabezado, resumen, forma de pago, cortes y gráfica. Hoja 2: los días, con sus formas de pago. 31 días caben en una hoja con unos 85 pt libres.
- **Año, 1 hoja,** sin gráfica: los meses con sus formas de pago.
- Las formas de pago por renglón van aquí. En pantalla, con cuatro formas de pago no caben a 1180: se ven en la gráfica y en Día.
- Encabezado: `Reporte del mes · Octubre 2027`; `Accesos Demo · Demo Norte · 1 al 31 oct 2027 · 3 días con efectivo sin cerrar`; a la derecha `Generado el` / `12 ene 2028, 10:05`, en la zona de la privada.
- Pie en cada hoja: `Reporte del mes · Demo Norte · Octubre 2027 · Generado el 12 ene 2028, 10:05 por super.norte` y `Página 1 de 2`. Un periodo puede cambiar después; la hora dice de cuándo es la copia.
- Nota: `Estas cifras se calcularon al generar este PDF. «—» es que no hubo movimientos.`
- Letra 8.5 en todas las tablas; con cuatro formas de pago y devoluciones cabe sin bajar a 7.5.
- Los demás textos, iguales a la pantalla, salvo cambios: `2 días con cambios después del cierre: +$100.00 en efectivo, ya en el neto.`
- Archivo sugerido: `reporte-mes-demo-norte-2027-10.pdf` y `reporte-anio-demo-norte-2027.pdf`.

## 6. Contrato
Leído en `keyloop-api-reportes` (9154d88): el diseño usa solo esos campos.
- `resultados.ivaIncluido`, si viene, agrega a «Por forma de pago» el renglón informativo de Día (`IVA incluido` / `informativo · fuera del total`) con su nota; `cargoServicio`, la nota de Día. No están dibujados. Lo mismo en el PDF.
- `metodos` puede traer formas de pago activas en cero: se pintan con `$0.00`.
- `diasSinCerrar` en `FilaPeriodoDto` ya está publicado. En Año permitiría decir qué mes tiene días sin cerrar; no está dibujado.

## 7. Pruebas
1. Suma de filas = totales en pantalla; dic 2026 = MTD de Día y 2026 = YTD de Día.
2. Tocar cualquier celda abre el día o el mes; Atrás regresa al mismo periodo.
3. En el periodo en curso, «siguiente» no hace nada; en el de `datosDesde`, «anterior» tampoco. Dos toques rápidos mueven dos.
4. `null` se ve «—»; un 0 con días cerrados, `$0.00`. Los renglones `Sin cerrar` son tantos como `diasSinCerrar`.
5. Ningún texto con «banco» ni con «cerrar» como instrucción. Ninguna cifra igual a neto − retiros.
6. Cajero: sin permiso y sin peticiones a `/reportes/mes` ni `/reportes/anio`.
7. A 1366, 1180, 1179, 1024, 1023, 820, 390 y 360: sin desborde, controles de 44 px y axe sin hallazgos graves.
8. Se quita la prueba de SCRUM-46 que exige que no existan las pestañas Mes y Año.

# 053 · Corte de caja por billetes y monedas. Especificación para frontend

SPEC: `keyloop/2026-12-29-053-corte-por-denominacion` (T2). Índice de frames: `../mockups.html`.
Los frames son la app de hoy (`origin/main` a749b68) con la API simulada de e2e y lo nuevo puesto en memoria (`../_Captura053.jsx`, `../_Cerrado053.jsx`, `../_Comun053.jsx`, `../_servir.mjs`): `src/` no se toca. Parten de SCRUM-46: Corte ya no tiene el botón del reporte. Personas y cifras inventadas.
Sufijos: `-1180` iPad horizontal (**el principal**), `-1366` escritorio, `-390` celular.

Las cifras son las mismas en todos los frames. Hoy: mar 29 dic 2026.

| Concepto | Monto |
|---|---|
| Saldo inicial + efectivo − gastos − devoluciones = **esperado** | 1,215.50 + 9,850.00 − 1,325.50 − 300.00 = **9,440.00** |
| **Contado**: 2×1000, 10×500, 6×200, 7×100, 5×50, 4×20, 8×10, 11×5, 8×2, 7×1, 4×0.50 | **9,390.00** (faltan 50.00) |
| **Retiro**: 2×1000, 10×500, 2×200, lo recibe Laura Muestra | **7,400.00** |
| **Saldo a continuar** = contado − retiro | **1,990.00** |
| Con el ajuste de +1 billete de $50 | **2,040.00** |

| Pedido / criterio | Frames |
|---|---|
| 1. Contar al cerrar (R-1, AC-1) | 01 a 04 |
| 2. Retiro opcional (R-2) | 04 (cerrado), 05 |
| 3. Confirmación (R-4) | 07 |
| 4. Día cerrado; cierre sin desglose (R-8, AC-6) | 10, 11, 15 |
| 5. Ajuste por denominación (R-3) | 12 a 15 |
| 6. Cajero (R-6, AC-5) | 09, 16, 17 |
| 7. Errores (AC-3, AC-4) | 06, 08, 09 |
| 8. Primer cierre (R-5) | 18, 19 |
| AC-2: el día siguiente arranca con lo contado | 10 → 20 |

## 1. Decisiones de diseño
- **Contar tiene su propia pantalla**, `/corte/contar?dia=AAAA-MM-DD`. `/corte` se usa todo el día para los gastos y se cierra una vez: once casillas ahí empujarían los gastos fuera de la vista, y a 1366 el panel del cierre mide la mitad.
- **Teclado propio en iPad.** El de iPadOS tapa media pantalla. El nuestro queda fijo a la derecha, con la cuenta arriba; las once casillas caben sin desplazarse a 1180 × 820.
- **Vacío no es cero.** Una casilla vacía es «sin contar». «Poner 0 en las vacías» las llena de un toque. Así nadie cierra sin haber contado las monedas.
- **La diferencia aparece al terminar**, no a medio conteo: antes diría «Faltan $8,000.00» y no significa nada.
- **El retiro empieza cerrado** y dice «(opcional)».
- **El ajuste pregunta cuántas piezas debe haber**, no el signo. La suma o la resta de cada denominación sale sola, se pueden combinar (+1 de $500, −1 de $200) y nada puede quedar negativo.

## 2. `/corte` con el día abierto (01, 16, 19, 20)
`CapturaDelCierre` se reduce a esto: `Flujo` como hoy y, debajo de una línea, el texto y el botón `contained` de 44 px (a todo el ancho en celular).

| Estado | Texto | Botón |
|---|---|---|
| Sin empezar | «Se cuentan los billetes y las monedas de la caja.» | «Contar y cerrar el día» |
| Con un conteo guardado (§3.5) | «Tienes un conteo sin terminar de las 20:41.» | «Seguir contando» |
| Ajuste pendiente del cierre anterior | la nota de hoy, «No se puede cerrar este día todavía. …» | «Contar y cerrar el día», deshabilitado |
| Primer cierre, administrador | «**Primer cierre de Demo Norte.** No hay un cierre anterior del que arrastrar el saldo: al contar, captura una sola vez el efectivo con el que arrancó la caja.» Saldo inicial y esperado: «—», sublínea «Se captura al contar.» | «Contar y cerrar el día» |
| Primer cierre, cajero o supervisor (19) | «**Primer cierre de Demo Norte:** lo hace un administrador, porque hay que capturar el saldo inicial.» | no sale |

### Cajero (16, 17, 19)
- Título «Corte de caja» (antes «Gastos del día»). Debajo: «Cierre de la caja de Demo Norte y gastos en efectivo de hoy, mar 29 dic 2026. El cierre cuenta los gastos de todos; en la lista solo ves los tuyos.» Sin esa frase, el total del cierre y el de su lista parecen un error.
- La misma retícula del supervisor: Cierre del día, Registrar gasto, Mis gastos de hoy, «Anulados y cobrados de nuevo sin autorización».
- **Solo hoy**: sin selector de día. `?dia=` se ignora, aquí y en `/corte/contar`.
- No ve «Devoluciones del día», «Dinero que se quedó de tickets anulados» ni nada del ajuste (tampoco «Solo se ajusta el último cierre.» ni «Ajuste pendiente de autorizar»).

## 3. Contar (02 a 06, 18)
Ruta: «Corte de caja / Contar y cerrar», con enlace al día. Título: «Contar la caja · mar 29 dic 2026». Un día cerrado o fuera de orden redirige a `/corte?dia=`.

### 3.1 Disposición
- **744 px o más**: `minmax(0, 1fr) 300px`, gap 4. A la izquierda, en este orden: Saldo inicial (solo primer cierre), Billetes y monedas, Retiro para corte, Observaciones. A la derecha, el panel «Cuenta del corte», `position: sticky; top: 0`.
- **Menos de 744**: una columna, la cuenta al final y `BarraDeAccion` con «Contado» y «Revisar cierre».
- Billetes y monedas van lado a lado si caben: `repeat(auto-fit, minmax(min(100%, 250px), 1fr))`.
- Fila: `64px 76px minmax(0, 1fr)`, alto mínimo 50. Denominación (mono 16, 600) · casilla de 76 × 44 (mono 18, 600, a la derecha) · importe («—» si está vacía).
- Al pie de cada grupo: «Total en billetes $9,230.00» y «Total en monedas $160.00».

### 3.2 Casilla
- Entero de 0 a 9999, sin signos, puntos ni ceros a la izquierda.
- **Orden**: de $1,000 a $20, luego de $10 a 50¢; después las del retiro, si está abierto. El foco inicial va en $1,000 (en el primer cierre, en Saldo inicial).
- **Corregir**: al tocar una casilla su número queda seleccionado y la primera tecla lo reemplaza. «Borrar» quita el último dígito, o todo si está recién seleccionada.
- **Enter y «Siguiente» pasan a la casilla que sigue**, no a «Revisar cierre»: cambia el Enter de hoy, que aquí mandaría un conteo a medias.
- Nombre accesible: «Billetes de 1,000 pesos», «Monedas de 50 centavos». La etiqueta visible va con `aria-hidden`.

### 3.3 Teclado
- Sale con `(pointer: coarse)` y 744 px o más; ahí las casillas llevan `inputMode="none"`. En los demás casos no sale y llevan `inputMode="numeric"`: teclado físico en escritorio, el numérico del teléfono en celular.
- 3 × 4, teclas de 52 px de alto: 1 a 9, «Borrar», 0, «Siguiente». Todas `outlined`; el único botón lleno del panel es «Revisar cierre», separado 16 px.
- No le quita el foco a la casilla (`preventDefault` en `pointerdown`), va con `tabIndex={-1}` y `aria-disabled` si el foco no está en una casilla. El teclado físico del iPad sigue funcionando.
- `role="group"`, `aria-label="Teclado para contar"`.
- Sin teclado en pantalla y con dos columnas, bajo el botón: «`Enter` pasa a la siguiente casilla.»

### 3.4 Cuenta del corte

| Renglón | A medias | Completo |
|---|---|---|
| Esperado en caja | $9,440.00 | igual |
| Contado | lo que va | $9,390.00 |
| Diferencia (`aria-live="polite"`) | «6 sin contar» | «Faltan $50.00» · «Sobran $X» · «Cuadra» |
| − Retiro para corte (solo si está abierto) | — | $7,400.00 |
| **Saldo a continuar** · «Para mañana» | — | $1,990.00 (contado − retiro) |

- Mientras falte algo, al pie de billetes y monedas: «Faltan por contar: $50, $20, $5, $2, $1 y 50¢.» (una sola: «Falta por contar: 50¢.») y el botón «Poner 0 en las vacías».
- Se borra la nota de hoy «Saldo a continuar = esperado − retiro. Parte del esperado, no de lo contado…»: ya no es cierta.

### 3.5 El conteo no se pierde
Todo lo capturado se guarda en `sessionStorage` por privada y día. Salir a registrar un gasto olvidado, recargar o perder la red no lo borra. Se elimina al cerrar, al encontrar el día cerrado y al cerrar sesión.

## 4. Retiro para corte (04, 05)
- **Cerrado**: «**Retiro para corte** (opcional)», «Solo si alguien se lleva efectivo ahora. Si no, déjalo así.» y el botón `outlined` «Agregar retiro».
- Sin terminar de contar: «Solo si alguien se lleva efectivo ahora. Primero termina de contar.» y el botón con `aria-disabled` (no `disabled`), ligado al texto con `aria-describedby`.
- **Abierto**: «Escribe cuántas piezas salen. Las que dejes vacías se quedan en la caja.» El foco va a la primera casilla.
- Tabla **Pieza · Hay · Sale · Queda**, un renglón por cada denominación contada (las de cero no salen). «Hay» es el tope y está a la vista antes de escribir. El botón «Todas» copia el tope. Total en pesos en las tres columnas; por debajo de 1024, solo en Sale y Queda, con celdas más juntas (con las tres se desborda a 744 y a 390).
- Después, «Nombre de quien lo recibe»: placeholder «Nombre y apellido», ayuda «Queda en el corte.», máximo 80. Va después de las piezas para no cambiar de teclado a media captura.
- «Quitar retiro» lo cierra y borra lo escrito.
- Abierto pero sin piezas ni nombre equivale a no retirar: se cierra sin error.

## 5. Revisar y confirmar (06 a 08)
«Revisar cierre» siempre está activo. Si algo falta, marca todo junto y lleva el foco al primero.

| Qué falta | Texto | Dónde |
|---|---|---|
| Saldo inicial | «Escribe el saldo inicial de la caja.» | su campo |
| Nada contado | «Cuenta los billetes y las monedas de la caja.» | al pie del conteo |
| Casillas vacías | «Faltan por contar: …», en rojo, y sus casillas marcadas | al pie del conteo |
| Sale más de lo que hay | «Solo hay 10» (**al momento**, sin esperar a Revisar) | en lugar de «Queda» |
| Nombre sin piezas | «Escribe cuántas piezas salen o quita el retiro.» | bajo la tabla |
| Piezas sin nombre | «Escribe el nombre de quien lo recibe.» | su campo |
| Diferencia sin observaciones | «Escribe observaciones: el efectivo contado no coincide con el esperado.» (la de hoy) | su campo |

Etiqueta del campo: «Observaciones (obligatorias si hay diferencia)»; con diferencia, «Observaciones (obligatorias: hay diferencia)».

**Diálogo** (07): `maxWidth` 860, dos columnas; en celular, pantalla completa y una columna. Título, texto inicial, foco en «Volver» y botones como hoy.
- Izquierda: el flujo de hoy, con «− Retiro para corte» y «Lo recibe Laura Muestra»; sin retiro, «Sin retiro». Luego Saldo a continuar y Observaciones.
- Derecha: **Pieza · Contado · Retiro · Queda** (sin retiro, solo Contado). Las que están en cero, en un renglón: «En cero: $20 y 50¢.»
- «Mañana arranca con **$1,990.00** de saldo inicial.»
- Al cerrar: el aviso de hoy, «Día 29 dic 2026 cerrado. Saldo a continuar: $1,990.00.», y `/corte` con el día en solo lectura y el foco en el `h2` «Cierre del día», como hoy (`onCerrado`; la maqueta no lo hace).

### Respuestas de la API

| Caso | Qué pasa |
|---|---|
| Red caída (08) | `ErrorDeAccion` en el diálogo: «No se pudo conectar con el servidor.» / «Revisa la conexión y reintenta. Tu conteo sigue aquí y el día no se cerrará dos veces.» El botón pasa a «Reintentar». |
| `DIA_CERRADO`, lo cerró otra persona (09) | A `/corte` con el día cerrado y, arriba, `role="alert"` con foco: «**super.norte cerró este día mientras contabas.** Tu conteo no se guardó. Contaste $9,390.00 y el cierre dice $9,440.00.» |
| `DIA_CERRADO` al reintentar y `cerradoPor` es uno mismo | Se perdió la respuesta, no el cierre: el aviso de éxito de siempre, sin alerta. |
| `CIFRAS_CAMBIARON` | Regresa a la captura con todo lo escrito y, arriba, `role="alert"`: el mensaje de la API y «El esperado pasó de $9,440.00 a $9,640.00.» |
| 422 por denominación | Al renglón, «Solo hay N»; si no se puede ubicar, el mensaje de la API en el diálogo. |
| `RETIRO_MAYOR_QUE_CONTADO` | Mensaje de la API bajo la tabla del retiro. **Hoy dice «El retiro al banco…»**: lo cambia T1. |
| Los demás | Como hoy. |

## 6. Día cerrado (10, 11, 15, 17)
- Los renglones de hoy, con «− Retiro para corte» («Lo recibió Laura Muestra» o «Sin retiro») y «= Saldo a continuar» con la sublínea «Contado − retiro». **Se va «Saldo calculado»**. «± Ajuste de saldo» sale solo si lo hubo, y la sublínea pasa a «Contado − retiro ± ajuste».
- Tabla «Billetes y monedas»: Pieza · Contado · Retiro · Ajuste · Queda. Retiro y Ajuste solo si los hubo; sin ninguno, solo Contado. En celular y con ajuste, el Total va solo en Contado y Queda (los otros dos ya están arriba; con los cuatro se desborda). «En cero: …» como en el diálogo.
- Dos columnas de 1024 a 1279; una en los demás anchos (a 1366 el panel comparte la pantalla con los gastos).
- **Sin desglose** (11): etiqueta `ChipNeutro` «Sin desglose» y «Este cierre se hizo antes de contar por billetes y monedas: solo se guardaron los totales.» Conserva «Saldo calculado» («Esperado − retiro») y sus cifras. También dice «Retiro para corte». No se inventan piezas en cero.
- Movimientos después del cierre: como hoy. Para el cajero la frase termina en «si así es, avisa a un supervisor.»

## 7. Ajuste de saldo (12 a 15)
Supervisor: «Pedir ajuste de saldo» / «Pedir ajuste». Administrador: «Ajustar saldo» / «Aplicar ajuste». Avisos, título y texto inicial de hoy.
- «Cambia solo las piezas que no coinciden: escribe cuántas **debe haber**. Lo que se suma o se resta se calcula solo.»
- Billetes y monedas en dos columnas: **Hay · Debe haber · Cambio**. «Debe haber» llega con lo que hay; una casilla vacía vale 0. «Cambio»: «+1», «−2» o «0».
- Resumen: Saldo a continuar actual · Con los movimientos posteriores (si los hay; sustituye a «Usar esta cifra») · Ajuste (+$50.00) · **Saldo a continuar** ($2,040.00, con «Cuando se autorice» para el supervisor).
- Errores: «No cambiaste ninguna cantidad.» y «Escribe el motivo del ajuste de saldo.»
- «Hay» es contado − retiro + ajuste anterior. A la API va el ajuste **total** del cierre contra contado − retiro, por denominación y con signo, como hoy en pesos.
- Aquí no sale el teclado propio: se corrigen una o dos casillas. Llevan `inputMode="numeric"`.
- **Cierre sin desglose**: no hay piezas contra qué comparar. Se queda el diálogo de hoy, en pesos.
- Solicitudes (14): «Saldo a continuar $1,990.00 → $2,040.00» y, debajo, «Cambia: +1 billete de $50.» Para un cierre sin desglose sigue «Saldo calculado» y no sale «Cambia».

## 8. Lo que se necesita de la API
Nombres propuestos; los fija T1.
- `CierreDto`: `contadoDesglose`, `retiroDesglose`, `ajusteDesglose` (nulos en los de antes) y `retiroRecibe`.
- `CerrarDiaDto`: `contadoDesglose`, `retiroDesglose`, `retiroRecibe`. `AjusteCierreDto`, `CierreAjusteSolicitudDto` y `AjustePendienteDto`: `ajusteDesglose`.
- `GET /cierres/dia` para el cajero (`cierre.dia`). Si devuelve `reembolsos` y `dineroRetenido`, la web no los pinta para él.
- **T4 debe seguir aceptando un ajuste sin desglose cuando el cierre no lo tiene**; si no, el último cierre anterior a la publicación no se podría ajustar.

### Pendiente del Chief: diferencias de menos de 50 centavos
No hay monedas de menos de 50¢, así que un esperado de $9,440.30 nunca puede cuadrar. Los frames siguen la regla de hoy: cualquier diferencia pide observaciones. Recomendación: si es de menos de 50¢, mostrarla y guardarla igual, sin pedir observaciones. Si el Chief la acepta, cambia también `OBSERVACIONES_REQUERIDAS` en T1.

## 9. «Retiro al banco» en otras pantallas
También cambian a «Retiro para corte»: `reporte/DelDia.tsx` (Reportes › Día), el PDF y los mensajes de keyloop-api.

## 10. Accesibilidad y medidas
`_capturar.mjs` captura escribiendo de verdad (en iPad, con el teclado de la pantalla) y falla si no sale un texto esperado, si algo se desborda, si aparece «banco», si el cajero ve un ajuste o si axe da algo grave.
- Casillas, teclas y botones nuevos: 44 px o más, también a 1180, donde el tema baja los controles a 36.
- El `DialogContent` de la confirmación lleva `tabIndex={0}`, `role="region"` y `aria-label="Resumen del cierre"`: en celular se desplaza y no tiene nada enfocable adentro (axe `scrollable-region-focusable`).
- `sx` de Saldo inicial y del nombre: `minHeight: 44` en el campo, por lo mismo.
- Los errores se dicen con texto además del borde rojo, y se ligan con `aria-describedby`.
- Los textos nuevos chocan con localizadores sin `exact`: «Cerrar el día» está dentro de «Contar y cerrar el día» y «Contado» sale en varias regiones. Acota por región o usa `exact`.

## 11. Pruebas que hay que tocar
- `cierre.spec.ts`: la captura pasa a `/corte/contar`, cambia la fórmula del saldo a continuar y el Enter ya no revisa.
- `cierre.test.ts`: `saldoAContinuarDe` y `ajusteDe`.
- `gastos.spec.ts`: el título del cajero.
- `e2e/api-falsa.ts`: el cajero ya no recibe 403 en `/cierres/dia` ni en `POST /cierres`; desglose y fórmula nuevos.
- Nuevas: AC-1 a AC-6, «vacío no es cero», conteo recuperado al recargar y `DIA_CERRADO` propio contra ajeno.

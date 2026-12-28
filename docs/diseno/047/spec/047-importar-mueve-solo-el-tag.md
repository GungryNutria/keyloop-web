# 047 · Importar: TAGs que cambian de persona. Especificación para frontend

Frames en `docs/diseno/047/` (`mockups.html` los junta). Datos ficticios. Código: `Importacion.tsx`, `PanelCambios.tsx`, `textosCambios.ts`, partiendo de la versión publicada con 041-045.

| Criterio | Frame | Qué se ve |
|---|---|---|
| AC-1, AC-3 | 01 | El TAG, quién lo tiene hoy, a quién pasa y a qué ficha |
| AC-2 | 01 | «La persona de antes conserva todos sus datos.» |
| AC-4 | 02 | Bloqueado, repuesto o con trámite: no se mueve, y por qué |
| AC-5 | 01, 02 | Una corrección de nombre sigue en «Personas que van a cambiar» |
| Conteo y resaltado | 03, 04, 05 | Aviso rojo si son más de 10 o más del 2 % |

## 1. Orden de los paneles
Conteos, **TAGs que cambian de persona**, **TAGs que no se mueven**, Personas que van a cambiar, y lo demás igual que hoy. Los dos nuevos usan `Panel` y `maxWidth: 1300`. Con 0 renglones, el panel no se muestra.

## 2. TAGs que cambian de persona (frame 01)
- Título: `TAGs que cambian de persona (N)`
- Texto: «Cada TAG pasa a la persona que dice el Excel, en su propia ficha. La persona de antes conserva todos sus datos.»
- Segundo renglón: «**Los meses pagados no pasan:** para la persona nueva cuenta lo del Excel.»
- Si alguien se queda sin TAG (`faltaDato`, con `ErrorIcon`): «1 persona se queda sin TAG: va primero.» / «N personas se quedan sin TAG: van primero.»

| Columna | Ancho | Contenido |
|---|---|---|
| TAG | 16 % | Número en la fuente mono y negrita; debajo «Fila N» |
| Lo tiene hoy | 29 % | Nombre en negrita. Debajo, la marca «Se queda sin TAG» (`cobranza.moroso`), o «Le queda 1 TAG» / «Le quedan N TAGs» |
| Pasa a | 32 % | Nombre en negrita. Debajo, una de las tres frases de la ficha |
| Pagado hasta | 23 % | «Antes: jun 2027» y «Después: **dic 2026**». Sin dato: «Sin pagos» |

Frases de la ficha:
- Se crea: «Se le hace su ficha»
- Ya existe: «Ya tiene ficha: va a la suya»
- Con duda: «Se le hace ficha aparte» y la marca «Puede ser la misma persona» (`cobranza.avisar`)

Reglas:
- **«Se queda sin TAG» se calcula con el archivo completo ya aplicado.** Si a la persona le quitan un TAG y el mismo archivo le da otro, no lleva la marca y cuenta los que le quedan.
- El resumen cuenta personas, no TAGs.
- Orden: primero quien se queda sin TAG, luego los casos con duda, luego el resto; dentro de cada grupo, por fila.
- Tandas de 100 en la tabla y de 20 en tarjetas: «Ver N más» y «Se ven X de Y.», como hoy. La tabla se desplaza dentro de su región, con el mismo alto máximo de `PanelCambios`.

## 3. TAGs que no se mueven (frame 02)
- Título: `TAGs que no se mueven (N)`
- Texto: «Se quedan como están. Estas filas no se importan; las demás sí.» Con una sola: «Se queda como está. Esta fila no se importa; las demás sí.»
- Columnas: TAG (16 %) · Hoy (22 %) · El Excel dice (20 %) · Por qué no se mueve (42 %). En «Hoy», si nadie lo tiene: «Nadie. Era de {nombre}»; si nunca tuvo dueño: «Nadie».

| Motivo | En negrita | Qué hacer |
|---|---|---|
| Bloqueado | «Está bloqueado: {motivo}.» | «Si ya apareció, quítale el bloqueo en Inventario y vuelve a subir el archivo.» Si el motivo no es perdido ni robado: «Si ya se puede usar, quítale el bloqueo en Inventario y vuelve a subir el archivo.» |
| Repuesto | «Se repuso con el TAG {número}.» | «Importar no reactiva uno repuesto. Corrige el número en el Excel.» |
| Solicitud | «{Nombre} tiene una solicitud por autorizar.» | «Cuando se resuelva, vuelve a subir el archivo.» |
| Pago en línea | «{Nombre} tiene un pago en línea en curso.» | «Cuando termine, vuelve a subir el archivo.» |

Estas filas cuentan en «con error (no entran)». Para no repetirlas, el panel Errores conserva el total y dice:
- Si todas están arriba: «Las N están arriba, en «TAGs que no se mueven».» / «Está arriba, en «TAGs que no se mueven».»
- Si hay de las dos: la lista de las demás y al final «Otras N están arriba, en «TAGs que no se mueven».» / «Otra está arriba, en «TAGs que no se mueven».»

## 4. Son muchos (frame 03)
Se resalta si cambian **más de 10** TAGs, **o más del 2 %** de los TAGs del archivo. Con 10 exactos, o el 2 % exacto, no.
Recuadro con borde `error` de 2 px y `ErrorIcon`, antes del texto del panel:
- Más de 10: «Son muchos: 137 de los 312 TAGs del archivo cambian de persona»
- De 1 a 10 pero más del 2 %: «Revisa bien: 3 de los 40 TAGs del archivo cambian de persona» (con 1: «cambia»)
- Debajo, siempre: «Revisa que sea el Excel correcto y que los números no se hayan recorrido de renglón.»

No bloquea Importar ni pide escribir nada.

## 5. Confirmar (frames 04 y 05)
El diálogo de hoy, con un recuadro antes de «Se guardan todas juntas…», solo si cambia al menos un TAG:
- «4 TAGs cambian de persona» / «1 TAG cambia de persona»
- «2 personas se quedan sin TAG.» / «1 persona se queda sin TAG.» (se omite con 0)
- «Los meses que tenían pagados no pasan.»
- «3 TAGs no se mueven.» / «1 TAG no se mueve.» (se omite con 0)

Si se resalta: borde `error` de 2 px, título en `error` «137 de los 312 TAGs cambian de persona» y debajo, con más de 10, «Son muchos. Si no lo esperabas, vuelve y revisa el Excel.»; con 10 o menos, «Si no lo esperabas, vuelve y revisa el Excel.»

Botones: «Volver», con el foco inicial como hoy, e «Importar y mover 4 TAGs» / «Importar y mover 1 TAG». Sin TAGs que cambien, el botón de hoy.
En singular, el renglón existente de errores debe decir «La fila con error no entra.»

## 6. Personas que van a cambiar
Queda solo para la misma persona. Se quitan de `textosCambios.ts` las marcas «Parece otra persona» y «Trae el TAG de otra persona», su parte de `porRevisar`, y «Conserva los datos de…» (`conservaDe`). «Dada de baja» se queda.

## 7. Vista previa anterior
Si no trae los datos nuevos, en lugar del panel: «Esta vista previa no dice qué TAGs cambian de persona. Vuelve a subir el archivo para verlo.»
Si la API la rechaza al confirmar: «Esta vista previa ya no sirve. Vuelve a subir el archivo.» No se guarda nada.

## 8. Celular
**Importar no abre hoy por debajo de 600 px** (`SoloEscritorio minimo={600}`) y esta entrega no lo cambia. Los frames de 360 son lo que se ve al angostar una ventana ya abierta. Por debajo de 600 px (`useBajoSm`) cada tabla pasa a tarjetas en una `ul`, con el nombre de la columna sobre cada dato. Botones de 44 px o más.

## 9. Accesibilidad
- Tabla con `aria-label` igual al título, `th scope="col"`, y región desplazable con `tabIndex={0}` y «{título}, desplazable».
- Ninguna marca depende solo del color: todas llevan icono y texto.
- El diálogo anuncia el recuadro con `aria-describedby`.
- Al pulsar «Ver N más», el foco pasa al primer renglón nuevo.

## 10. Lo que necesita de la API (nombres por acordar)
- TAGs que cambian: total, total de personas que se quedan sin TAG, TAGs del archivo, si se resalta, y por renglón: fila, número, nombre de antes, TAGs que le quedan, nombre nuevo, ficha (nueva, existente o aparte por duda), pagado hasta de antes y de después.
- TAGs que no se mueven, por renglón: fila, número, quién lo tiene o lo tuvo, nombre del Excel, motivo (bloqueado, repuesto, solicitud o pago en línea) y su detalle (motivo del bloqueo o TAG que lo repuso).
- La API decide si se resalta, para que la vista previa y el diálogo digan lo mismo.
- Por acordar: la SPEC dice que con un trámite pendiente «el TAG no se mueve»; aquí se toma como que **la fila completa no entra**, igual que con los otros motivos.

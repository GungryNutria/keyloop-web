# 050 (F2) · Paso 5 «Firmas» del alta. Especificación para frontend

SPEC 050, entrega 2 (T-6; Jira SCRUM-58). Índice: `../mockups.html`.
Los frames son la app de `origin/develop` (`691e443`) con la API simulada de e2e y el paso nuevo armado con las piezas reales de `rutas/firmas` (`../_PasoFirmas.jsx`, `../_cambios.mjs`). Personas, textos y firmas inventados.
Sufijos: `-1366` escritorio, `-ipad` iPad horizontal (1180 × 820, usa el diseño de escritorio), `-360` celular.

Código que cambia: `rutas/alta/Alta.tsx` (pasos, paso 5, Siguiente, Resumen), `rutas/alta/reglasDocumentos.ts` y `rutas/titular/Cobro.tsx` (422), y `rutas/firmas/*`, que pasa de `titularId` a «persona» (`{ titularId }` o `{ altaId }`). No hay pantallas nuevas de firma: `Firmar`, `Papel`, `EnCelular`, `ListaDeFirmas` y `DatosPorConfirmar` se reutilizan; solo cambian los textos de la sección 9.

| Criterio | Frames |
|---|---|
| R-7 / AC-7: bloquea hasta firmar aviso y reglamento; en caja, papel o QR | 01 a 14, 20, 21 |
| R-8 / AC-9: cambió el nombre o la unidad | 15 |
| R-10 / AC-10: QR vencido | 13, 14 |
| R-6 / D1: almacén apagado no exige | 19 |
| D5: visita programada y personal especial, sin firmas | 22 |
| AC-7 visto desde la web (422 con `detalles.firmas`) | 24, 25 |
| D2 / A1: vence a las 24 h | 26 |
| AC-7: ligadas con su medio y su hora original | 27 |
| Constraints: almacén caído, error y reintento | 16, 17, 18 |

## 1. Pasos según el tipo
| Tipo | Pasos |
|---|---|
| Residente, proveedor, escolar | 1 Titular · 2 Vehículos · 3 TAGs · 4 Documentos · **5 Firmas** · 6 Resumen |
| Visita programada, personal especial (22) | 1 Titular · 2 Vehículos · 3 TAGs · 4 Documentos · 5 Resumen |
| Cualquiera, con el almacén **apagado** en la privada (19) | 1 Titular · 2 Vehículos · 3 TAGs · 4 Resumen, como hoy |

- «Paso 5 de 6 · Firmas». El riel de pasos no se ve debajo de `md`, como hoy.
- Siguiente en Documentos lleva a Firmas (o al Resumen si el tipo no firma). Volver en el Resumen regresa a Firmas.
- Cambiar de tipo en el paso 1 cambia el reglamento: el firmado de otro tipo no cuenta y no se muestra. No se avisa aparte.

## 2. El paso (01 a 03, 20, 21)
Dentro del mismo `Panel`, bajo el `h2` «Firmas de {nombre}»:
1. **Estado** (`role="status"`): «Residente, propietario · Faltan 2» (`FALTA`) o «Completas» (`cobranza.ok.ink`). Proveedor y escolar: «Proveedor · Faltan 2».
2. **Ayuda** (`text.secondary`): «Obligatorias para dar de alta. Pasan a su ficha al confirmar el alta; si no se termina, se borran solas en 24 horas.»
3. **Datos impresos y celular**, solo mientras falte algo por firmar. De orilla a orilla (`mx: -4`, línea arriba):
   - `DatosPorConfirmar` con «Confirma estos datos con la persona: salen impresos.», nombre completo y domicilio. Los datos son `impreso` de la API, nunca lo capturado en la web. En lugar de «Corregir en la ficha», botón de texto **Corregir en Titular**, que regresa al paso 1 con todo.
   - «Firma aquí, o todo junto en su celular. En papel: abre el documento y toca «Firmar en papel».» y, a la derecha (en celular, abajo y a lo ancho), **Firmar en su celular** (`outlined`).
4. **La lista**: un `Renglon` por documento, en el orden de `FIRMA` (aviso de privacidad, reglamento).

| Estado del renglón | Título | Debajo | Acciones |
|---|---|---|---|
| Pendiente (01) | «Aviso de privacidad · Falta» | «Por firmar» | **Leer y firmar** (`contained`) |
| Firmado en la caja (02, 03) | icono listo, «Aviso de privacidad» | «Firmado el 29 dic 2026, 11:34» | ninguna |
| Firmado en su celular (27) | igual | «Firmado en su celular el 29 dic 2026, 11:41» | ninguna |
| Firmado en papel (27) | igual | «**Firmado en papel** · 2 fotos · 29 dic 2026, 11:36 · caja.norte» | **Reemplazar** (menú Tomar fotos / Subir PDF), los tres roles |
| Impreso, falta subir (08) | «Reglamento · Falta» | «Impreso el 29 dic 2026. Falta subir el firmado.» | Leer y firmar (`outlined`) · **Subir el firmado** (`contained`) |
| Cambiaron los datos (15) | «Reglamento · **Volver a firmar**» (`nota`, rojo) | «Cambió el nombre o la unidad después de firmar. Esa firma ya no sirve.» | Leer y firmar |
| Salió una versión nueva | «Reglamento · Falta» | «Firmó una versión anterior. Hay una nueva.» | Firmar versión nueva |
| Venció (26) | «Reglamento · **Venció**» (`nota`, rojo) | «Las firmas se guardan 24 horas y se borraron. Hay que firmar otra vez.» | Leer y firmar |

- En el alta **nadie abre** lo firmado, tampoco supervisor ni administrador, igual que en el paso 4. Lo firmado en pantalla no se cambia. El papel mal fotografiado lo reemplaza quien está en la caja (cualquier rol, `reemplaza`): sigue en espera. En la ficha siguen las reglas de hoy.
- No hay «Terminar después».

## 3. Siguiente
- Deshabilitado mientras falte una firma vigente, con el motivo ligado con `aria-describedby` (mismo sitio y estilo que en Documentos):
  - «Para seguir, falta firmar el aviso de privacidad y el reglamento.» / «… el aviso de privacidad.» / «… el reglamento.» (también cuando está impreso y falta subirlo).
  - Almacén caído: «No se puede seguir: las firmas no se pueden guardar ahora.» Gana sobre lo que falta.
- Enter no avanza ni abre nada. Al tocar Siguiente se vuelve a leer la ancla, como en Documentos; si algo cambió, se queda en el paso.
- Volver, Atrás y Esc funcionan como hoy. Salir del paso no cancela el QR.

## 4. En la caja (04 a 06, 16, 17)
`Firmar` sin cambios de flujo. Al terminar: «Firmado», «{nombre} · {fecha}», «Pasa a su ficha al confirmar el alta.», **Seguir con el reglamento** y **Volver a Firmas**. El foco regresa al renglón.

## 5. En papel (07 a 09)
`Papel` sin cambios de flujo: imprimir, firmar con pluma, subir. El botón del pie dice «Cerrar», no «Terminar después». Si se imprimió y después cambió el nombre o la unidad, la impresión ya no vale: en el paso 1 del diálogo, «Cambiaron los datos impresos. Imprímelo otra vez.», y lo mismo en el renglón, con **Imprimir otra vez**.

## 6. En su celular (10 a 14)
- `EnCelular` sin cambios de flujo: confirmar datos, QR, avance, listo, vencido. «Corregir en Titular» dentro del diálogo lo cierra y lleva al paso 1.
- **Con el diálogo cerrado y un QR vivo (14)**: «Hay un código que sirve hasta las 12:10. Lo que firme en su celular aparece aquí.» El paso **sigue preguntando** cada 4 s mientras `enlaceFirma` no sea nulo y la pestaña esté a la vista (el mismo `useSondeo`, hoy solo dentro del diálogo). Sin esto Siguiente se quedaría bloqueado aunque ya hubiera firmado.
- Venció (13): «Este código ya venció. Pide uno nuevo.» · **Código nuevo**. Lo que alcanzó a firmar se queda.
- La página del celular (`/firma`) no cambia. Al ligar el alta, o a las 24 h, responde «Este código ya venció o ya se usó», como hoy.

## 7. Errores
| Caso | Dónde | Texto | Acción |
|---|---|---|---|
| Se perdió la respuesta (16) | pantalla de firma | «No sabemos si se guardó la firma. Reintenta: no se guarda dos veces.» | Aceptar y firmar, con el mismo trazo |
| 503 al firmar (17) | pantalla de firma | «No se guardó la firma. Reintenta.» | Aceptar y firmar |
| Datos o versión cambiaron mientras leía | pantalla de lectura | textos de hoy (`REABRE`) | leer y firmar otra vez |
| 429 u otro al crear el QR | diálogo | «No se pudo crear el código.» + mensaje de la API | Están bien, crear código |
| Almacén caído o no se pudo leer la ancla (18) | arriba de la lista, `AvisoDeError` | «Las firmas no se pueden guardar ahora.» · «Sin ellas no se puede dar de alta. Lo que ya se firmó no se pierde. Intenta en unos minutos; si sigue igual, avisa a un administrador.» | **Reintentar**; se oculta el bloque de datos y celular, y Leer y firmar queda deshabilitado (`disabled` de MUI) |

El 503 al firmar deja al cajero en la pantalla de firma, con el trazo puesto. Al cerrar, el paso muestra 18. A proveedor y escolar los documentos no los detienen, pero las firmas sí.

## 8. Resumen, cobro y vencimiento
- **Resumen (23)**: fila «Firmas» después de Documentos: «Aviso de privacidad · Reglamento».
- **422 `DOCUMENTOS_REQUERIDOS` (24, 25)**, según `detalles`:
  - Solo `firmas`: en el cobro, «No se guardó el alta y no se cobró nada: falta firmar el reglamento. Vuelve a Firmas.» con **Volver a Firmas**, que abre el paso 5. Sin TAG: «No se guardó el alta.» · «Falta firmar el aviso de privacidad y el reglamento. Vuelve a Firmas.»
  - Si también hay `faltan`: gana el texto de documentos de hoy y **Volver a Documentos**; al llegar a Firmas se pide lo que falte.
- **Venció la ancla (24 h)**: se estrena otra, como hoy. Al residente se le regresa a Documentos (también se borraron) y al llegar a Firmas ve 26. A proveedor y escolar sin adicionales se les deja en Firmas.
- Tras el alta con firmas ya no se pasa por `/titular/:id/documentos`: no falta nada. La pantalla queda para la ficha.
- El borrador en `sessionStorage` sigue guardando solo `altaId`. De las firmas no se guarda nada en el navegador.

## 9. Textos que cambian solo en el alta
| Hoy (ficha) | En el alta |
|---|---|
| Corregir en la ficha | Corregir en Titular |
| El PDF firmado ya está en su ficha. | Pasa a su ficha al confirmar el alta. |
| Volver a Documentos | Volver a Firmas |
| Terminar después (papel) | Cerrar |
| Hay una versión nueva del reglamento. Imprímela otra vez. (cuando la versión es la misma) | Cambiaron los datos impresos. Imprímelo otra vez. |

En la ficha todo queda igual.

## 10. Contrato con la API (T-5, rama `feat/050-f2-firmas-alta`, en curso al escribir esto)
- Rutas del alta: `/altas-en-espera/:altaId/firmas` (texto, firmar, `impresion`, `papel`) y `/altas-en-espera/:altaId/enlaces-firma`. Responden la lista del alta. nginx: agregar esas rutas a las dos reglas de documentos y firmas (100 MB sin copia para `papel`; sin copias temporales para las demás).
- `firmasPendientes[].motivo` decide el renglón: `SIN_FIRMAR` → «Falta»; `DATOS_CAMBIARON` → «Volver a firmar» (15); `VERSION_NUEVA` → texto de hoy sin el número de la anterior: «Firmó una versión anterior. Hay una nueva.». La web no compara nombres ni versiones.
- `impreso.vale: false` con `impreso.version` igual a `version` → «Cambiaron los datos impresos…» (sección 5).
- 422 con `detalles.firmas[]` = `{ clase, titulo, version, motivo }`: se usa `clase`.
- `FIRMAS_ALTA_EXIGIR` solo decide si la API rechaza. La web bloquea siempre que `firmasPendientes` traiga algo; por eso la bandera se enciende después de publicar la web.
- **Falta en la API**: `vencidos` solo trae clases de documentos. Mientras no diga que había firmas, el renglón sale como «Falta» en lugar de 26. No bloquea la construcción.

## 11. Medidas y accesibilidad
- Botones de 44 px a cualquier ancho (`TOCA`); en celular las acciones van debajo y a lo ancho. Sin desborde a 360 ni botones chicos: medido en todas las capturas.
- «Volver a firmar» y «Venció» se dicen con texto, no solo con color. El estado de arriba es `role="status"`: anuncia cuando una firma llega del celular.

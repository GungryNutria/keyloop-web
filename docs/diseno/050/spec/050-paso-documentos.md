# 050 (F1) · Paso 4 «Documentos» del alta. Especificación para frontend

SPEC: `kb/projects/keyloop/specs/2026-12-29-050-documentos-y-firmas-en-alta.md` (entrega 1). Índice: `../mockups.html`.
Los frames son la app de hoy (`origin/main`) con la API simulada de e2e y el paso nuevo armado con las piezas de `rutas/documentos` (`../_PasoDocumentos.jsx`, `../_servir.mjs`). Personas inventadas.
Sufijos: `-1366` escritorio, `-ipad` iPad horizontal (1180 × 820, usa el diseño de escritorio), `-360` celular.

Código: `src/rutas/alta/Alta.tsx` (pasos según el tipo, paso 4, Siguiente), `src/rutas/titular/Cobro.tsx` (422), y la lista del paso con `Renglon`, `Accion`, `Reemplazar`, `Avance`, `AvisoDeError`, `useSubida` y `Fotos` tal como están. `Envio.mandar` sube a `POST /altas-en-espera/:altaId/documentos` en lugar de `/titulares/:id/documentos`.

| Criterio | Frames |
|---|---|
| AC-6: Siguiente bloqueado hasta tener los requeridos | 01 a 04, 06 a 09, 14 |
| AC-6: «Atrás» desde el cobro y recarga conservan lo subido | 11 (y 04 al volver un paso) |
| AC-6 con A4: proveedor y escolar ven el paso 4 solo con adicionales, sin bloqueo | 12, 21, 22 |
| R-2 / AC-1 visto desde la web (422) | 13, 15, 14 |
| R-4 (lo que sobra no se usa) | 10 |
| Constraints: almacén caído, 429 | 07, 08 |
| Enmienda A4: adicionales en el alta | 01, 04, 16 a 22 |
| Enmienda A4: adicionales en la ficha (pantalla Documentos) | 23 |

## 1. Pasos según el tipo
| Tipo | Pasos en F1 | En F2 (no ahora) |
|---|---|---|
| Todos los tipos (almacén prendido), enmienda A4 | 1 Titular · 2 Vehículos · 3 TAGs · **4 Documentos** · 5 Resumen (12) | residente, proveedor y escolar: + 5 Firmas · 6 Resumen; visita y especial: sin Firmas |
| Cualquier tipo con el almacén **apagado** en la privada (D1) | 1 Titular · 2 Vehículos · 3 TAGs · 4 Resumen (como hoy) | igual |

Qué trae el paso 4: residente = obligatorios + «Adicionales (opcional)»; proveedor, escolar, visita programada y personal especial = solo «Adicionales (opcional)» y **Siguiente siempre habilitado** (21, 22).

- `PASOS` deja de ser fijo: se arma con el tipo (y la tenencia no cambia los pasos, solo la lista). Todo lo que hoy dice `paso === 4` / `paso < 4` pasa a «el último paso» (Resumen). El encabezado dice «Paso 4 de 5 · Documentos»; en celular solo ese texto (el riel de pasos no se ve debajo de `md`, como hoy).
- Si el cajero cambia el tipo en el paso 1 (residente → proveedor), los obligatorios ya subidos quedan en espera sin usarse y se purgan (R-4); los adicionales se conservan. No se avisa nada.
- Si no se sabe todavía si el almacén está prendido (cargando), el paso **sí** se cuenta: es preferible un paso que luego se quita a cobrar sin pedirlos.

## 2. El paso (01 a 04)
Dentro del mismo `Panel` del alta, debajo del `h2` «Documentos de {nombre}»:
1. Estado (`role="status"`): «Residente, propietario · Faltan 2» (`FALTA`) o «Completos» (`cobranza.ok.ink`). Igual que la pantalla de Documentos.
2. Ayuda (`text.secondary`): «Obligatorios para dar de alta a un residente. Pasan a su ficha al confirmar el alta; si no se termina, se borran solos en 24 horas.»
3. La lista: un `Renglon` por documento, de orilla a orilla del panel (`mx: -4`, línea abajo). Orden de `DOCUMENTO`: INE, comprobante, contrato.

| Estado del renglón | Icono · título | Debajo | Acciones |
|---|---|---|---|
| Falta (01) | aviso · «INE · Falta» | ayuda de `DOCUMENTO` («Por los dos lados») | Tomar fotos · Subir PDF |
| Subiendo (02) | igual | igual + `Avance` («Subiendo…», barra, Cancelar) | las de todos los renglones apagadas (una subida a la vez, `subida.ocupado`) |
| Subido (03, 04) | listo · «INE» | «2 fotos · 29 dic 2026, 11:28» o «PDF · …» | **Reemplazar** (menú Tomar fotos / Subir PDF) |

- **El cajero no abre nada**: no hay «Abrir» ni visor en el alta, para ningún rol. Solo tipo (fotos o PDF), cuántas fotos y la hora. No se pone quién lo subió: en el alta siempre es quien está en la caja.
- **Reemplazar sí lo tiene el cajero** en el alta (05), decidido por el Chief: lo subido está en espera y es suyo. Reemplazar sube el nuevo con `reemplaza` = id en espera; el anterior se purga.
- No hay «Eliminar» ni «Terminar después» en el alta.
- Las fotos usan el diálogo `Fotos` de hoy sin cambios.
- Al subir, el aviso breve «INE: documento guardado» y el foco al título del renglón, como hoy.

## 3. Siguiente bloqueado
- Mientras falte alguno de `archivosRequeridos(tipo, tenencia)` (o el almacén esté caído), **Siguiente está deshabilitado** y junto a él, en `FALTA`, el motivo, ligado con `aria-describedby` (mismo patrón que `TAG_QUE_NO_SIRVE`):
  - «Para seguir, sube la INE y el comprobante.» / «… sube el comprobante.» / «… sube la INE, el comprobante y el contrato.»
  - Almacén caído: «No se puede seguir: los documentos no se pueden guardar ahora.»
- Mientras algo se sube (obligatorio o adicional, cualquier tipo): Siguiente apagado con «Espera a que termine de subir.» (18); Volver sigue habilitado y, si sale del paso, la subida se cancela (como hoy al salir de la pantalla). Prioridad del motivo: subiendo > almacén caído > faltantes.
- En escritorio va a la derecha, encima de Volver/Siguiente; en iPad vertical y celular, dentro de la `BarraDeAccion`, encima de los botones.
- Enter no avanza. Volver/Atrás y Esc funcionan igual que hoy.
- Con todo subido, Siguiente se enciende y lleva al Resumen (04).

## 4. Errores
| Caso | Dónde | Texto | Acción |
|---|---|---|---|
| Falla de red / 5xx (06) | en el renglón, `AvisoDeError` | «No sabemos si se subió el comprobante.» · «Reintenta: no se sube dos veces.» | Reintentar (mismo archivo) |
| Archivo malo (pesa, contraseña, ilegible) | en el renglón | textos de hoy de `falloDeSubida` | sin Reintentar |
| 429 `SUBIDAS_OCUPADAS` (08) | en el renglón | «No se subió el comprobante.» · «Se están subiendo otros documentos. Intenta en un momento.» | Reintentar |
| 503 `ALMACEN_NO_DISPONIBLE` (07) | **arriba de la lista**, `AvisoDeError` | «Los documentos no se pueden guardar ahora.» · «Sin ellos no se puede dar de alta a un residente. Lo que ya subiste no se pierde. Intenta en unos minutos; si sigue igual, avisa a un administrador.» | Reintentar (vuelve a leer `GET /altas-en-espera/:altaId`); Tomar fotos / Subir PDF / Reemplazar apagados; Siguiente bloqueado |

- El 503 se muestra arriba tanto si llega al entrar al paso (lectura) como al subir: es de toda la privada, no de un renglón. Se reemplaza la copia «No se pudo subir.» de `falloDeSubida` solo en el alta.
- Copias de 06 y 08: las de hoy, sin cambios.

## 5. Cambio de tenencia (09, 10)
- Propietario → inquilino (09): el cajero regresa al paso 1, cambia «Tipo de residente» y vuelve. La lista suma «Contrato de arrendamiento · Falta»; el estado dice «Falta 1» y Siguiente se bloquea con «Para seguir, sube el contrato.». No hay aviso extra.
- Inquilino → propietario con contrato ya subido (10): el renglón queda al final, gris, con icono de información y sin acciones: «**Contrato de arrendamiento** · Ya no se pide» / «Ahora es propietario. No pasa a su ficha y se borra solo.». No cuenta para «Faltan» ni bloquea. Si vuelve a inquilino, el renglón regresa a «Subido» (sigue en espera). Si nunca se subió, no aparece.

## 6. Volver del cobro (11)
- «Atrás» del cobro (y la recarga) regresan al Resumen con todo (`fix/alta-cobro-atras`). El borrador solo guarda `altaId`; lo subido se vuelve a leer del servidor con `GET /altas-en-espera/:altaId`.
- El Resumen suma la fila **Documentos**: «INE · Comprobante de domicilio» (solo los que se van a ligar; el que sobra no).
- «Volver» desde el Resumen lleva al paso 4 tal como quedó (04).

## 7. 422 `DOCUMENTOS_REQUERIDOS` (13, 14, 15)
- **En el cobro (13)**: en el recuadro de error del talón (y en la barra de abajo en iPad vertical / celular): «No se guardó el alta y no se cobró nada: falta la INE. Lo subido se guarda 24 horas. Vuelve a Documentos para subirlo.» (lista desde `detalles.faltan`). Debajo, **Volver a Documentos** (en escritorio `contained` ancho completo; en barra `outlined`), que regresa al alta en el paso 4 con lo capturado (como «Atrás», pero al paso 4). Confirmar queda como está: si lo vuelve a tocar sin subir, sale lo mismo.
- **En el paso 4 al volver (14)**: lo que falta se marca «INE · Venció» (rojo, `nota` de `Renglon`) y debajo «Lo subido se guarda 24 horas y se borró. Súbelo otra vez.», con Tomar fotos / Subir PDF. Si no venció sino que nunca estuvo, sale como «Falta» normal. «Venció» lo marca la API en la lista de la ancla (decisión del Chief); la web no lo deduce.
- **Alta sin TAG (15)**: en el Resumen, `AvisoDeError` «No se guardó el alta.» · «Falta la INE. Lo subido se guarda 24 horas. Vuelve a Documentos para subirlo.» con **Volver a Documentos** (`outlined`) que va al paso 4.
- La misma llave del alta al reintentar (spec 040): tras subir, Confirmar/Guardar se repite sin duplicar.

## 8. Adicionales (enmienda A4) · 01, 04, 16 a 23
Sección «**Adicionales (opcional) · n de 5**» (h3 en el alta, h2 en la ficha), con «Cualquier otro archivo, por ejemplo una carta poder.». En el alta va debajo de los obligatorios, dentro del mismo panel; para los que no son residente es lo único del paso, con la ayuda «Opcional: si traes algún archivo, súbelo aquí. Pasa a su ficha al confirmar el alta; si no se termina, se borra solo en 24 horas.» (21). **Nunca cuenta como faltante ni bloquea Siguiente.**

- **Renglón para agregar** (siempre al final mientras haya menos de 5): `Campo` «Qué es» (placeholder «Por ejemplo: carta poder», máx. 40 caracteres) + Tomar fotos · Subir PDF (mismo `useSubida`/`Fotos`, mismos límites y errores que los obligatorios). En celular el campo arriba y los dos botones abajo, a lo ancho.
- **Descripción obligatoria (17)**: si se toca Tomar fotos / Subir PDF con el campo vacío, no se abre el selector; error en el campo «Escribe qué es antes de subirlo.» y el foco va ahí.
- **Subiendo (18)**: el campo se apaga con lo escrito y debajo va `Avance` con Cancelar; todas las acciones del paso se apagan (una subida a la vez). Al terminar, aparece como renglón con la descripción de título y el campo se vacía.
- **Subido**: icono listo, título = descripción, debajo «3 fotos · 29 dic 2026, 11:35» (en la ficha, + quien lo subió, como los demás).
- **En el alta (19)**: Reemplazar (menú Tomar fotos / Subir PDF; conserva la descripción) y **Quitar** (sin confirmación: está en espera; aviso breve «Carta poder quitado» y el foco al campo «Qué es»). Lo quitado se purga a las 24 h.
- **Tope (20)**: con 5, el renglón para agregar cambia a «Ya tiene 5, el máximo. Quita uno para agregar otro.» (en la ficha: «Un administrador puede eliminar uno para agregar otro.»). La API también lo rechaza; si responde el tope, el mismo texto.
- **Almacén caído**: las acciones de adicionales se apagan igual. Para quien no es residente el aviso dice «Puedes seguir sin ellos y subirlos después desde su ficha.» y Siguiente sigue habilitado.
- **Resumen**: la fila Documentos suma las descripciones de los adicionales («INE · Comprobante de domicilio · Carta poder»); si no hay nada, la fila no sale.
- **Ficha, pantalla Documentos (23)**: tarjeta propia «Adicionales (opcional)» entre «Para subir» y «Para firmar», también para proveedor, escolar, visita y especial (para ellos la pantalla ya no redirige a la ficha si el almacén está prendido). Permisos como los demás documentos: cajero agrega; supervisor y administrador Abrir y Reemplazar; administrador Eliminar con motivo (`MasAcciones`). No cuenta en «Faltan» ni hace que la ficha diga «Faltan documentos».

## 9. Medidas
- Botones de la lista: 44 px a cualquier ancho (`TOCA`). En celular las acciones del renglón van debajo y a lo ancho (como hoy en `Renglon`).
- iPad horizontal = escritorio. Sin desborde horizontal a 360 (verificado en todas las capturas).

# 051 (E3a y E3b) · Pre-registro por el residente. Especificación para frontend

SPEC 051 (Jira SCRUM-59 caja y SCRUM-60 página pública). Índice: `../mockups.html`.
Los frames de la caja son la app de `origin/develop` (`691e443`) con el paso Firmas de la 050 F2 y la API simulada; los de la página pública usan las piezas reales de `rutas/documentos`, `rutas/firmas` y `componentes` (`../_Registro.jsx`, `../_Caja.jsx`). Personas, códigos y firmas inventados.
Sufijos: `-1366` escritorio, `-ipad` iPad horizontal (1180 × 820), `-360` celular. Depende de `../050-f2/spec/050-paso-firmas.md`.

| Decisión o estado de la SPEC | Frames |
|---|---|
| «Por caja» o «Por el residente»; la caja fija tipo y unidad | 01 a 05 |
| QR del pre-registro | 06 a 10 |
| Titular → Vehículos → Documentos → Firmas → Listo (código) | 20 a 38 |
| Proveedor y escolar, sin documentos | 04, 22, 23 |
| Retomar con el código; abre en TAGs | 11, 15 a 18 |
| Vence a las 48 h | fecha en 06, 20, 38, 39; vencido en 12 y 40 |
| Enlace vencido, usado o inexistente: idéntico | 40 |
| Código equivocado · tope de intentos | 12 · 13 (caja), 42 (público) |
| Tomado por otra caja | 14 |
| Cambió nombre o unidad: volver a firmar | 36, 37 (celular), 19 (caja) |
| El cajero abre los documentos del pre-registro | 17 |
| La nota solo en caja | 16 la muestra; 20 a 43 nunca |
| Enviar por correo (E4, aparte) | 44 a 46 |

Vocabulario: **QR** o **enlace** es lo que abre la página; **código de 6 dígitos** es lo que la persona lleva a la caja. No llamar «código» al QR.

# A. En la caja (SCRUM-59)

## A1. Elegir quién llena (01 a 05)
- En `Alta.tsx`, paso 1, primer campo del panel: «Quién llena los datos», `ToggleButtonGroup` **Por caja** (por omisión) / **Por el residente**. Con el almacén apagado en la privada no se muestra.
- Al elegir «Por el residente» (02): subtítulo «Pre-registro · Lo llena en su celular», sin riel de pasos. Ayuda: «Llena todo en su celular con un QR. Aquí solo eliges el tipo y la unidad.»
- Campos: **Tipo de titular** (Residente, Proveedor, Escolar) y, solo residente, **Unidad** con el selector y «Crear unidad» de hoy. Proveedor y escolar no llevan unidad (04).
- Cambiar entre los dos modos conserva tipo y unidad. Si estaba en visita programada o personal especial, pasa a Residente. Si ya había otros datos escritos, se conservan por si regresa a «Por caja».
- Botones: **Cancelar** (vuelve a Caja), **Crear QR**, y texto **Ya terminó: retomar con su código** (abre A3).
- Errores: «Elige la unidad o crea una.» (03, foco en Unidad). Al crear: «No se pudo crear el pre-registro.» con «No se pudo conectar. Reintenta.» o el mensaje del servidor (05). Mientras crea, el botón se apaga y dice «Creando…».

## A2. El QR (06 a 10)
- Título «Que escanee este QR»; debajo «Residente · UNO-A-102 · Sirve hasta el 31 dic 2026, 11:40» (fecha del servidor, zona de la privada).
- Pasos: «Pídele que abra la cámara de su celular y apunte aquí.» · «En su celular llena sus datos, sube sus documentos y firma.» (proveedor y escolar: «llena sus datos y firma») · «Al terminar ve un código de 6 dígitos. Con él se retoma en cualquier caja.»
- Estado (`role="status"`), consultado cada 5 s mientras la pantalla esté visible: «Todavía no lo abre.» (06) → «Ya lo abrió en su celular. Falta que termine.» (07) → «Ya terminó» con «Pídele su código de 6 dígitos para seguir con los TAGs y el cobro.» (08). La caja **nunca recibe ni pinta el código**: lo dicta la persona.
- «Al salir de esta pantalla el QR ya no se puede volver a ver. Si ya lo escaneó, puede seguir.»
- **Volver a Caja** (principal). **QR nuevo** (09): «¿Crear un QR nuevo?», «El enlace de antes deja de servir. Lo que ya llenó se conserva: sigue con el nuevo.» [Volver] [Crear QR nuevo]. **Cancelar pre-registro** (10): «¿Cancelar el pre-registro?», «El enlace deja de servir y se borra lo que ya llenó.» [Sí, cancelar] [Dejarlo], foco en Dejarlo.
- Si vence con la pantalla abierta: título «Este QR ya venció», sin QR, con **Crear otro** (vuelve a 02 con tipo y unidad). Sin conexión al consultar: el QR se queda y el estado dice «Sin conexión: no sabemos si ya lo abrió.»
- En 08, **Retomar pre-registro** abre A3.

## A3. Retomar (11 a 14)
- Entradas: botón de texto **Retomar pre-registro** junto a «Dar de alta» en `Caja.tsx`, la de A1 y la de 08. Mismo permiso que dar de alta. Sin atajo de teclado nuevo.
- Diálogo «Retomar pre-registro»: «Código de 6 dígitos», teclado numérico, ayuda «Está en su celular, al terminar.» Acepta pegar con espacio o guion; manda solo dígitos. **Retomar** se enciende con 6. Enter lo envía. No se envía solo al sexto dígito, para no gastar intentos por un error de dedo.
- 404, igual para equivocado, vencido, cancelado, ya registrado u otra privada (12): «Ese código no sirve. Revísalo con la persona. Si pasaron 48 horas, hay que empezar otro.» El código se queda, seleccionado.
- 429 (13): «Demasiados intentos.» «Espera 5 minutos y vuelve a intentar.» Los minutos salen de la respuesta; campo y botón apagados hasta entonces.
- Tomado por otra caja (14): «Lo está atendiendo caja.sur desde las 11:32.» «Si lo tomas aquí, esa caja ya no podrá guardarlo.» [Cerrar] [Tomarlo aquí]. El mismo usuario entra directo, sin aviso.
- La caja que lo perdió, al guardar o confirmar: diálogo «Otra caja tomó este pre-registro.», «Lo tiene caja.norte. Aquí ya no se guarda.» [Volver a Caja].

## A4. El alta retomada (15 a 19)
- Abre en **Paso 3 de 6 · TAGs** (15) con titular, vehículos, documentos y firmas cargados. En todos los pasos, menos Resumen, la nota: «**Pre-registro de UNO-A-102, llenado en su celular.** Revisa sus datos en Titular y Vehículos. Ahí también van la nota y la factura.» (proveedor y escolar: «**Pre-registro llenado en su celular.**»).
- Volver llega a Vehículos y Titular (16), todo editable, con la nota de la caja y la facturación de hoy. No se ofrece visita programada, personal especial ni «Quién llena los datos».
- Documentos (17): **Abrir** y **Reemplazar** en cada uno, también para el cajero; el detalle termina en «· en su celular». Abrir usa el visor de la ficha. Lo que suba la caja lleva su usuario y también se puede abrir. Donde la 050 dice «24 horas», aquí dice «48 horas».
- Firmas (18): «Firmado en su celular el …». Si la caja cambia nombre o unidad (19), el paso 5 pide volver a firmar como en la 050 F2: caja, papel o su celular.
- Cancelar o salir **suelta** el pre-registro: sigue vigente con el mismo código. Diálogo: «¿Salir del alta?», «El pre-registro se queda guardado hasta el 31 dic 2026, 11:40. Se retoma con el mismo código.» [Seguir aquí] [Salir]. Se conservan los cambios de titular y vehículos ya guardados al pasar de paso; TAGs no.
- Al confirmar el alta, el código y el enlace dejan de servir.

# B. Página pública (SCRUM-60)

## B1. Marco
- Entrada `registro.html` aparte, como `firma.html`: `noindex`, sin sesión, barra `colores.rail` con el nombre de la privada (o «Registro» si todavía no se conoce) y **Seguir después**. Contenido a 640 px como máximo, también en iPad y escritorio.
- Avance con barra y «Paso 1 de 4» (`role="status"`), `h1` del paso con foco al cambiar. Proveedor y escolar: 3 pasos, sin Documentos.
- Pie fijo: **Atrás** y **Siguiente** de 52 px, con `safe-area`. El motivo del bloqueo va encima, ligado con `aria-describedby`.
- **Cada Siguiente guarda en el servidor** y espera la respuesta («Guardando…»). Si falla (24): «No se guardó.» «Revisa tu internet y toca Siguiente otra vez.»; no avanza ni borra lo escrito. Atrás no guarda.
- Al abrir el enlace otra vez, entra al primer paso incompleto con lo guardado; si ya terminó, a Listo (38).
- El botón Atrás del navegador va al paso anterior, no fuera de la página.

## B2. Tus datos (20 a 24, 36)
- Tarjeta: «**Tu alta en Demo Norte**», «Residente · UNO-A-102», «Si no es tu casa, avisa en la caja antes de seguir. Termina antes del 31 dic 2026, 11:40.» Proveedor y escolar: solo tipo y fecha. Tipo y unidad no se editan.

| Campo | Quién | Ayuda | Error |
|---|---|---|---|
| Nombre completo | todos | «Como está en tu identificación.»; con firmas hechas: «Si lo cambias, tendrás que firmar otra vez.» (36) | «Falta tu nombre.» |
| Teléfono (WhatsApp) | todos | «10 dígitos» | «Escribe los 10 dígitos de tu teléfono.» |
| ¿Eres propietario o inquilino? | residente | sin opción elegida | «Elige una opción.» |
| Razón social (opcional) | proveedor | | |
| Relación con la escuela; nombre del alumno y nivel, o escuela | escolar | los campos y reglas de hoy en el alta | los de hoy |
| Correo (opcional) | todos | | «Revisa tu correo.» |

- Al pie: «Usamos tus datos para tu alta, como dice el aviso de privacidad. Al final te pedimos firmarlo.» La liga abre el mismo texto vigente que se firma, en la pantalla de lectura y sin botón Firmar.
- Los errores salen al tocar Siguiente; foco en el primero.
- **Nunca** aparecen, ni viajan en la respuesta: nota, facturación, TAGs, precios, otros residentes de la unidad, ni quién creó el pre-registro. DTO propio, sin `nota`.
- Si el teléfono o el nombre ya existen, la página no lo dice; lo ve la caja con sus avisos de hoy al retomar.

## B3. Tus vehículos (25)
- «Opcional. Si no tienes, toca Siguiente.» **Agregar vehículo** / **Agregar otro vehículo** (tope de hoy). Cada uno: «Vehículo 1», Marca y modelo, Placas, **Quitar**. Validación de hoy.

## B4. Tus documentos (26 a 31)
- «Toma fotos claras o sube un PDF. Solo los ve el personal autorizado.» Solo los obligatorios según tenencia (inquilino: también el contrato, como en la 050). Sin adicionales: los agrega la caja.
- Mismos renglones, compresión, avance y reintento que el paso 4 (`Renglon`, `Avance`, `AvisoDeError`): Tomar fotos, Subir PDF, Reemplazar. No se puede abrir lo subido desde el enlace. Una subida a la vez.
- Siguiente bloqueado: «Para seguir, sube la INE y el comprobante.» · «Espera a que termine de subir.» (27) · «No se puede seguir: tus documentos no se pueden guardar ahora.» (30).
- Almacén caído (30): «Tus documentos no se pueden guardar ahora.» «Lo que ya subiste no se pierde. Intenta en unos minutos.» [Reintentar].
- Tope del enlace (31): «Ya no se pueden subir más archivos con este enlace.» «Lo que ya subiste no se pierde. Pide ayuda en la caja.»
- 429 `SUBIDAS_OCUPADAS`: aviso en el renglón «Hay muchas personas subiendo. Espera un momento y reintenta.» [Reintentar]; el archivo sigue ahí.
- Cambiar de propietario a inquilino después agrega el contrato: el avance regresa a este paso.

## B5. Tus firmas (32 a 35, 37)
- «Lee cada documento y fírmalo con el dedo.» Renglones: «Aviso de privacidad · Falta», «Por firmar», **Leer y firmar**; firmado: «Firmado el 29 dic 2026, 11:34», sin acciones.
- Leer (33) y firmar (34) son `PantallaDeLectura` y `PantallaDeFirma` de `/firma`, sin cambios. Datos: «Nombre completo» y «El documento llevará tu nombre completo, la fecha y el domicilio de UNO-A-102.» Al firmar regresa a la lista con el foco en el siguiente.
- Si cambió el nombre después de firmar (37): «Aviso de privacidad · **Vuelve a firmar**», «Cambiaste tu nombre después de firmar.»
- El enlace de firma de 30 min es interno: se pide al tocar Leer y firmar y, si vence, se pide otro sin avisar. Si no se guarda, el error de hoy con Reintentar y el mismo dibujo.
- Bloqueo: «Para terminar, firma el aviso de privacidad y el reglamento.» El botón es **Terminar**: hasta tocarlo no hay código.

## B6. Listo (38)
- «Listo, ya terminaste». «Este es tu código. Enséñalo en la caja de Demo Norte para recoger tu TAG y pagar.» **482 913** (mono, 44 px, se lee dígito por dígito) con «Sirve hasta el 31 dic 2026, 11:40». «Anótalo o toma una captura de pantalla.» «Si algo quedó mal, dilo en la caja: ahí lo corrigen.»
- Ya no se edita desde el celular. Abrir el enlace otra vez muestra el mismo código hasta que la caja lo tome; después, 40. Si la caja lo suelta, vuelve a mostrarlo.

## B7. Seguir después (39)
- «Lo que ya guardaste te espera hasta el 31 dic 2026, 11:40. Para regresar, copia tu enlace y guárdalo.» «No lo compartas: quien lo abra puede ver y cambiar tus datos.» [Seguir aquí] [Copiar enlace] → «Enlace copiado.» Si el navegador no deja copiar, se muestra el enlace para seleccionarlo.
- No guarda lo que se está escribiendo en el paso actual: si hay cambios, agrega «Lo de este paso se guarda al tocar Siguiente.»

## B8. Finales
| Caso | Texto | Frame |
|---|---|---|
| Vencido, usado, cancelado, reemplazado, inexistente o mal formado (410 idéntico, también a media captura) | «Este enlace ya venció o ya se usó» · «Pide otro en la caja.» | 40 |
| Se abrió o recargó sin enlace | «Abre otra vez tu enlace» · «Escanea el QR de la caja o abre el enlace que guardaste. Lo que ya llenaste no se pierde.» | 41 |
| 429 | «Demasiados intentos» · «Espera 5 minutos y vuelve a intentar, o pide ayuda en la caja.» · Volver a intentar (se enciende al pasar el tiempo) | 42 |
| Sin conexión al abrir | «No hay conexión.» · «Revisa tu internet y reintenta.» · Reintentar | 43 |

Antes de validar el enlace no se pinta privada, tipo ni unidad.

# C. Enviar por correo (E4, SCRUM-61): estado aparte (44 a 46)
**No se construye ni se pinta en la E3.** Va en A2, entre el QR y los botones, y solo si la API dice que el envío está encendido.
- «O envíalo por correo» · «Correo del residente» · **Enviar enlace**.
- Enviado (45): «Enviado a maria@correo.example, 11:42. Si no le llega, que revise su correo no deseado.» y **Enviar otra vez**.
- Error (46): «No se envió el correo.» «Revisa que esté bien escrito y reintenta, o usa el QR.»

# D. Reglas para construir
- El token no se escribe en consola, bitácora, analítica ni URL visible: `replaceState` a `/registro` antes de cualquier petición. Siempre viaja en el cuerpo.
- **Token al recargar**: por omisión, solo en memoria, como `/firma` (AGENTS.md). Una recarga termina en 41. Riesgo: algunos celulares descartan la página al abrir la cámara. Lo guardado por paso no se pierde y se vuelve con el QR o el enlace. El architect puede autorizar `sessionStorage`; no cambia ninguna pantalla.
- **Forma del enlace**: los diseños sirven con `/registro/<token>` (T-0) o `/registro#<token>`. Se recomienda `#`, como `/firma`: la razón de la ruta era el botón de WhatsApp, ya descartado, y así el token no llega a nginx. Decide el architect.
- Botones de 44 px como mínimo (la liga del aviso va dentro de un párrafo). Color nunca solo: siempre con texto o icono. Tokens y componentes existentes; ningún color nuevo.
- Entrada nueva: `vite.config.ts`, `Dockerfile` y nginx.
- La API debe dar: `vence`, estado (sin abrir, abierto, terminado), quién lo tiene y desde cuándo, espera del 429 y documentos con permiso de abrir.

# E. Fuera de este diseño
Lista de pre-registros pendientes en caja, avisos a la persona cuando está por vencer, WhatsApp, adicionales desde el celular y firma de otra persona.

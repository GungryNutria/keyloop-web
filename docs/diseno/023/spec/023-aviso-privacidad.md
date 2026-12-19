# Diseño SPEC 023 · Aviso de privacidad en el portal del residente

T-2 del ux-lead. SPEC: `kb/projects/keyloop/specs/2026-12-19-023-aviso-privacidad.md` (T-0 §5 y decisiones Q1-Q8 del Chief).
Maquetas: `mockups.html` (índice), `NN-pantalla-<ancho>.png|html`. Se generan con `python -I _generar.py` y `sh _capturar.sh`.
Mismo sistema que `docs/diseno/020` (`base.css` y `res.css` copiados; lo nuevo va en `avs.css`). Datos y texto del aviso de ejemplo.
Marca visible: **InnovAccess**.

## Frames (cada uno a 360 y 1366)
| # | Pantalla | AC |
|---|---|---|
| 01 | Crea tu contraseña (activar): casilla del aviso sin marcar, botón deshabilitado | AC-15, AC-14 |
| 02 | Crea tu contraseña: aviso aceptado, botón habilitado | AC-15 |
| 03 | Página pública `/residente/aviso-privacidad` con versión, fecha y «Borrador» | AC-13 |
| 04 | Re-aceptación (`aviso-privacidad/aceptar`) | AC-16 |
| 05 | Pie con la liga en Entrar (todas las pantallas de `MarcoEntrada`) | AC-14 |
| 06 | Pie con la liga dentro del portal (`ShellResidente`) | AC-14 |
| 07 | 409 `AVISO_DESACTUALIZADO` con «Recargar» | AC-20 |

## Decisiones
1. **Casillas del registro.** Solo con `activar`. La obligatoria va primero y se separa de la contraseña con una línea; la de WhatsApp (021) queda igual, debajo, opcional y desmarcada. El botón se habilita con las reglas **y** la casilla del aviso; no hay mensaje de error: el botón deshabilitado ya lo dice (H8).
2. **Liga en la casilla.** «He leído y acepto el [aviso de privacidad]», con el ícono de pestaña nueva. Abre en otra pestaña (`target=_blank`, `rel="noopener noreferrer"`, texto «(se abre en otra pestaña)» solo para lector) para no perder la verificación de 15 min. Tocar la liga no marca la casilla.
3. **Aviso simplificado (Q6).** Debajo de la etiqueta, con sangría y filete gris a la izquierda (no es una caja, para que no compita con las casillas): responsable, finalidad principal y que el aviso completo explica los derechos. La casilla lo referencia con `aria-describedby`. Texto sujeto al abogado.
4. **409 en el registro.** Alerta azul (info), no roja: no es un error del residente. Reemplaza al botón principal por «Recargar» (`location.reload()`), porque reintentar con la versión vieja da el mismo 409. Mensaje fijo de AC-20.
5. **Página pública.** Fuera de `ConSesion`, sin llamadas a la API. Columna de lectura de 720 px en todos los anchos, texto de 16 px con interlineado 1.6. Arriba: «Versión vigente: <version> · publicada el <fecha>» y la marca «Borrador» (ámbar) mientras `borrador: true`. Sin índice (7 secciones cortas; el renderer queda mínimo). La barra no tiene navegación; a la derecha, «Entrar al portal» (con sesión lleva a Inicio).
6. **Re-aceptación.** Sin navegación, como Elegir titular. Un solo título («Aviso de privacidad» / «Para seguir usando el portal, lee y acepta el aviso vigente») para la cuenta que nunca aceptó y para la versión nueva, porque `yo` no distingue los casos.
   - xs: el texto va en el flujo de la página (sin caja con scroll interno) y la casilla, «Salir» y «Continuar» van en una barra fija abajo; el contenido reserva su alto al final.
   - md: el texto a la izquierda (720 px) y una tarjeta de 340 px fija al hacer scroll con la versión, la casilla, «Continuar» y «Salir».
   - «Continuar» se habilita con la casilla y lleva a Inicio (o a Elegir titular). «Salir» cierra la sesión. Un 409 `AVISO_DESACTUALIZADO` aquí usa el bloque de 07.
7. **Pie (`PieResidente`).** Un solo componente: «InnovAccess · Portal del residente» y la liga «Aviso de privacidad» (misma pestaña, objetivo de 44 px). Va al final del contenido, nunca fijo.
   - Entrada xs: al final de la página. Entrada md: al pie de la columna del formulario, no en el riel.
   - Portal xs: después del contenido y arriba de la navegación inferior. Portal md: al ancho del contenido (1200 px).
   - En la página del aviso la liga lleva `aria-current="page"`. La re-aceptación no lleva pie (el texto ya está en pantalla).

## Fuera de estos mockups
- La fila «Aviso de privacidad» de Perfil (maqueta 17 de la 020) no está en el código de develop; la SPEC 023 no la pide.
- Eliminar la cuenta desde la re-aceptación (la API lo permite sin aceptar, B-6): no se diseñó; queda como pregunta.

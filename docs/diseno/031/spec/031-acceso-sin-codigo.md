# Diseño SPEC 031 · Acceso sin código

T-4 del ux-lead. SPEC: `kb/projects/keyloop/specs/2026-12-23-031-acceso-sin-codigo.md`; T-0 en `analisis/2026-12-23-t0-031-acceso-sin-codigo.md` (secciones 1, 4, 5 y 7).
Resumen: `00-resumen.png`. Índice: `mockups.html`. Se generan con `python -I _generar.py` y `sh _capturar.sh`. Datos ficticios.
Las notas amarillas de los mockups no son parte de la pantalla.

## Frames (cada uno a 360 y 1366)
| # | Pantalla | Cuándo sale | AC |
|---|---|---|---|
| 01 | Entrar: celular (sin cambios) | Inicio | AC-14 |
| 02 | Escribe tu contraseña | `siguiente: 'contrasena'` y `recuperacion: 'caja'` | AC-15 |
| 03 | Contraseña incorrecta | 401 `CONTRASENA_INCORRECTA` | AC-15 |
| 04 | Demasiados intentos al entrar | 429 en `POST sesion` | AC-15 |
| 05 | Celular no registrado (sin cambios) | `no_registrado`, o 401 `SIN_TITULARES` al crear | AC-14 |
| 06 | Crea tu contraseña, vacía | `siguiente: 'crear'` | AC-14, AC-16 |
| 07 | Crea tu contraseña, lista para enviar | Todo completo | AC-14 |
| 08 | Las contraseñas no coinciden | Validación de la web | AC-14 |
| 09 | Ese celular ya tiene cuenta | 409 `CUENTA_YA_EXISTE` | AC-14 |
| 10 | Demasiados intentos al crear | 429 en `acceso/crear` | AC-14 |
| 11 | **Previsto, no se construye:** casilla de términos | SPEC 025 | — |
| 12 | Cambiar contraseña | Perfil › Cambiar contraseña | AC-17 |
| 13 | La contraseña actual no es correcta | 401 en `cuenta/contrasena` | AC-17 |
| 14 | Demasiados intentos al cambiar | 429 en `cuenta/contrasena` | AC-17 |
| 15 | Contraseña cambiada | 204 | AC-17 |
| 16 | Eliminar mi cuenta (solo cambia una frase) | Perfil | AC-16 |
| 17 | Ficha: portal activado | `portal.activadoEn` con fecha | AC-18 |
| 18 | Ficha: portal sin activar | `portal.activadoEn: null` | AC-18 |
| 19 | Restablecer: falta identificar | Al abrir el diálogo | AC-18 |
| 20 | Restablecer: titular identificado | Casilla marcada | AC-18 |
| 21 | Restablecer: no se pudo | Error de la API o de red | AC-18 |
| 22 | Ficha: contraseña restablecida | 200 | AC-18 |

## Textos exactos
### Entrada
| Lugar | Texto |
|---|---|
| 02 título | Escribe tu contraseña |
| 02 ayuda, título | ¿La olvidaste o no la creaste tú? |
| 02 ayuda, texto | Pide en la caja de tu privada que la restablezcan. |
| 03 error del campo | La contraseña no es correcta. Revísala. |
| 04, 10, 14 título | Demasiados intentos. |
| 04, 10, 14 texto | Podrás intentar de nuevo a las {HH:MM}. |
| 04, 10, 14 texto si no llega `reintentarEnSegundos` | Espera unos minutos y vuelve a intentar. |
| 06 título | Crea tu contraseña |
| 06 apoyo | Es tu primera vez aquí. Con ella entrarás la próxima vez. |
| 06 campos | Contraseña · Repite la contraseña |
| 06 reglas | 8 caracteres o más · Al menos un número |
| 06 casilla obligatoria | He leído y acepto el aviso de privacidad |
| 06 ayuda de esa casilla | InnovAccess usa tu nombre, celular y pagos para darte acceso al portal y mostrarte lo que debes. El aviso completo explica tus derechos y cómo ejercerlos. |
| 06 casilla opcional | Acepto recibir notificaciones vía WhatsApp |
| 06 ayuda de esa casilla | Opcional. Te escribimos antes de que venza tu pago. Lo quitas cuando quieras en Perfil. |
| 06 botón | Crear contraseña y entrar |
| 08 error del segundo campo | Las contraseñas no coinciden. |
| 09 aviso, título | Este celular ya tiene cuenta. |
| 09 aviso, texto | Entra con tu contraseña. |
| Ojo, nombre accesible | Mostrar la contraseña · Mostrar la contraseña repetida (y «Ocultar …») |

01 y 05 conservan sus textos de hoy. Un 409 `AVISO_DESACTUALIZADO` usa el bloque «Recargar» de la 023 (frame 07), sin cambios.
Otros errores (red, 500) usan el mensaje de hoy, junto al botón.

### Perfil
| Lugar | Texto |
|---|---|
| 12 regreso | Perfil |
| 12 título | Cambiar contraseña |
| 12 apoyo | Al guardar se cierran tus otras sesiones abiertas; esta sigue activa. |
| 12 campos | Contraseña actual · Contraseña nueva · Repite la contraseña nueva |
| 12 botón | Guardar contraseña |
| 12 ayuda, título | ¿No recuerdas la actual? |
| 12 ayuda, texto | Pide en la caja de tu privada que la restablezcan. |
| 13 error del campo «actual» | La contraseña actual no es correcta. |
| Error de «nueva» si es igual a la actual | La contraseña nueva debe ser distinta de la actual. |
| Error de «repite» | Las contraseñas no coinciden. |
| 15 aviso breve | Contraseña cambiada. |
| 16 frase nueva (`Perfil.tsx:137`) | Para volver a entrar, tendrás que activar tu cuenta otra vez. |

### Ficha en caja
| Lugar | Texto |
|---|---|
| 17 fila | Portal: Activado el {3 dic 2026, 19:21} |
| 17 botón | Restablecer contraseña |
| 18 fila | Portal: Sin activar |
| 18 detalle | Se activa cuando entra con su celular y crea su contraseña. |
| 19 título | Restablecer contraseña del portal |
| 19 casilla | Ya identifiqué a {nombre} |
| 19 ayuda de la casilla | Pídele una identificación con foto y compara el nombre. |
| 19 punto 1 | Se borra su contraseña y se cierran sus sesiones abiertas. |
| 19 punto 2 | Aplica en todas las privadas donde esté registrado el {81 8765 4321}. |
| 19 punto 3 | Sus TAGs y sus pagos no cambian. |
| 19 cierre | **Pídele que cree la nueva ahí mismo,** desde su celular, antes de irse. |
| 19 botones | Cancelar · Restablecer |
| 21 error | El mensaje de la API; sin él, «Algo salió mal. Reintenta.» |
| 22 aviso breve | Contraseña restablecida. Pídele que cree la nueva ahora. |
| 409 `PORTAL_SIN_ACTIVAR`, aviso breve | El portal ya estaba sin activar. |

## Comportamiento
### Entrada
- **La ayuda de la caja (02)** sustituye al botón «Olvidé mi contraseña» solo con `recuperacion: 'caja'`. Es texto, no un botón. Con `'codigo'` la pantalla queda como hoy.
- **Crear (06)** es un paso nuevo. El paso de crear que va después del código no cambia: sin repetir contraseña y con su texto de hoy, para no romper sus e2e (AC-15).
- **El botón** se habilita con las 2 reglas, el segundo campo lleno y el aviso marcado. WhatsApp no lo bloquea.
- **«No coinciden» (08)** sale al dejar el segundo campo o al enviar, no mientras escribe. No llama a la API.
- **«Cambiar»** regresa al celular y borra las contraseñas y las casillas.
- **Ya existe (09):** pasa a la contraseña con el campo vacío. No se intenta entrar con la que acaba de escribir.
- **Límite (04, 10, 14):** la hora se calcula como en `estadoDelCodigo`. El botón se habilita solo a esa hora y lo escrito se conserva. No se muestra el mensaje de la API en `POST sesion`: dice «recupera tu contraseña».
- **Después de restablecer en la caja,** si el residente seguía en «Escribe tu contraseña», debe tocar «Cambiar» y «Continuar» para llegar a crearla.

### Perfil
- Ruta `/residente/perfil/contrasena`, con el marco de «Tenencia» (560 px). `/residente/recuperar` con sesión redirige aquí.
- Al guardar regresa a Perfil con el aviso breve. Si falla, se queda en la pantalla con lo escrito.

### Ficha
- La fila «Portal» va debajo de «Avisos por WhatsApp», porque la cuenta es de ese celular. Sin `portal` en la respuesta, no sale.
- La ven y la usan los 3 roles. Sin activar no hay botón.
- El diálogo usa `TituloDeDialogo`, `pieDeFormulario` y `useDialogoCompleto`: pantalla completa a 360.
- La casilla nace sin marcar y habilita «Restablecer». Solo vive en la pantalla: la API no la recibe y la bitácora no la guarda.
- 409 `PORTAL_SIN_ACTIVAR` cierra el diálogo y relee la ficha. `TITULAR_EN_BAJA` y `SIN_CELULAR` muestran su mensaje en el diálogo y releen la ficha.

## Previsto para la 025 (11)
Orden: aviso de privacidad, **términos y condiciones**, WhatsApp. La de términos es obligatoria y entra en la condición del botón. Usa `CasillaDocumento` y los textos de la 025 (frame 15).

## Accesibilidad
- Todo lo que se toca mide 44 px o más, también a 1366. Con el tema de hoy, el ojo, «Cambiar», las casillas y los botones de la ficha miden menos desde `md`: necesitan `minHeight` y `minWidth` de 44 en estas pantallas.
- Las ligas dentro de la etiqueta de una casilla son texto en línea; la casilla que las lleva sí mide 44.
- Errores de campo: `aria-invalid`, `aria-describedby` y `role="alert"`; el foco va al campo. Llevan ícono y texto, no solo color.
- Las reglas dicen «(cumple)» o «(falta)» para lector, como hoy.
- Al cambiar de paso, el foco va al primer campo. En el diálogo, a «Cancelar». Tras restablecer, al título «Datos», porque el botón ya no existe.
- Colores: los de `tokens.ts`; no hay ninguno nuevo.
- Autocompletar: `current-password` en la actual y `new-password` en las otras dos.

## Cuidado con los e2e
«Contraseña» queda contenido en «Repite la contraseña», y «Restablecer» en «Restablecer contraseña». Usar `exact: true`.

# Diseño SPEC 021 · Avisos de pago por WhatsApp

T-4 del ux-lead. SPEC: `kb/projects/keyloop/specs/2026-12-18-021-recordatorios-whatsapp.md` (T-0 y decisiones Q1-Q5 del Chief).
Maquetas: `mockups.html` (índice), `NN-pantalla-<ancho>.png|html`. Se generan con `python -I _generar.py` y `sh _capturar.sh`.
Datos ficticios: Demo Norte, día de inicio 15, 9 días para pagar y corte el 25. Cada frame dice cuál es su «hoy».
Panel a 1366 (con riel) y 768 (barra con ☰ y cajón, como `Shell.tsx` bajo md). Portal del residente a 360 y 1366, con la marca InnovAccess.

## Decisiones UX
- **D-1. Dónde va la configuración.** En Configuración › Cobranza, debajo de la tarjeta Cobranza y en la misma columna de 640 px. Así no se agrega una 10.ª pestaña. Además, los textos de ayuda usan el periodo, los días para pagar y el vencimiento de esa tarjeta. Solo la ve el administrador (como toda Configuración).
- **D-2. La tarjeta «Avisos por WhatsApp».** Arriba a la derecha, el interruptor «Enviar avisos». Debajo, la hora (lista de 6:00 a 20:00) y «Avisar días antes del vencimiento» (1 a 10; 3 por omisión). Después, una franja «Segundo aviso, antes del último día para pagar» con su propio interruptor (apagado por omisión) y sus días (1 a N, con 2 por omisión). Sigue un ejemplo de fechas con el periodo en curso. Al final, «Hoy: X de Y titulares con celular aceptan avisos» y «Ver el texto de los avisos». Usa el mismo patrón Revisar cambio → Confirmar que Cobranza: el campo cambiado lleva borde amarillo y la confirmación dice que los avisos ya enviados no se repiten.
- **D-3. Sin WhatsApp en el servidor** (`recordatoriosDisponibles=false`). La tarjeta se ve deshabilitada, con un aviso informativo arriba que explica el porqué. El interruptor se ve apagado aunque esté guardado encendido. La caja y el portal sí siguen anotando quién acepta los avisos, para que la T-2 pueda salir antes que el job.
- **D-4. El consentimiento en la ficha.** Es una fila nueva en Datos, «Avisos por WhatsApp», justo debajo del Teléfono, porque el consentimiento es de ese número. Tiene un interruptor con el estado («Acepta» o «No acepta») y, debajo, quién lo marcó, dónde y cuándo. Lo pueden cambiar el cajero, el supervisor y el administrador. Visita programada y personal especial no tienen esta fila.
  - Al encender se abre un diálogo «¿Acepta avisos por WhatsApp?» con la pregunta que el cajero le lee al titular, y el botón «Sí, aceptó». Así el registro en la bitácora es un consentimiento explícito.
  - Al apagar no hay diálogo, solo un aviso breve: dejar de escribirle nunca es un riesgo.
  - Si no hay teléfono o el teléfono es provisional, el interruptor está deshabilitado y la razón se lee junto a él, no en un tooltip.
  - En Editar, si cambia el teléfono y el titular aceptaba, sale un aviso en línea: «Al cambiar el teléfono se quita su aceptación…».
- **D-5. Historial.** Todas las filas nuevas son de tipo Titular:
  - aceptó al <número>;
  - dejó de recibir;
  - se quitó la aceptación porque cambió el teléfono;
  - se envió el aviso de vencimiento o de último día;
  - no se pudo enviar (con el motivo y el intento N de 3);
  - no se confirmó el envío (no se reintenta).

  El autor nuevo `recordatorios` se lee «Sistema». El número va completo, como en el cambio de teléfono de la 016.
- **D-6. Resumen diario.** Es una tarjeta en Caja, debajo de la búsqueda y del botón de alta. Solo la ven el supervisor y el administrador.
  - Cinco cifras: Enviados (Meta los aceptó), Fallidos, Sin confirmar, Sin celular (con enlace a Reportes › Sin teléfono) y No aceptan avisos (solo el conteo).
  - Debajo, la tabla «Fallidos y sin confirmar» con el titular (abre la ficha), el celular `•••• NNNN`, el aviso, qué pasó y el reintento. A 768 la tabla pasa a tarjetas.
  - Otros estados: «Hoy salen a las 9:00» y «Hoy no tocaba avisar a nadie». Si la privada tiene los avisos apagados o el servidor no está listo, la tarjeta no aparece.
- **D-7. El portal del residente.**
  - En Perfil hay una tarjeta nueva, «Avisos», entre Tus datos y Tu cuenta. Tiene el interruptor «Recibir avisos de pago por WhatsApp», que cambia al tocarlo y no lleva botón Guardar. Al apagarlo sale un aviso breve.
  - Al activar la cuenta («Crea tu contraseña») hay una casilla opcional que llega desmarcada y no bloquea el botón. No sale en «Olvidé mi contraseña».
  - Las dos solo se muestran si la privada tiene los avisos encendidos y el servidor tiene WhatsApp.
- **D-8. Plantillas de utilidad.** Son 2 y se ven en un diálogo de solo lectura.
  - Cada una lleva 4 datos que cambian: privada, vence, último día para pagar y total. No llevan el nombre del titular ni promociones.
  - Las dos cierran con «Para dejar de recibirlos, pídelo en caja o en el portal.» (Q4: no hay baja automática).
  - El aviso de vencimiento usa como total lo del periodo que vence. El de último día usa todo lo que debe, que es lo mismo que `GET /residente/adeudo`.

## Mapa a la SPEC
| Pedido del T-4 | Frames |
|---|---|
| Configuración, admin (encendido, hora, días, aviso 2, ayuda, deshabilitado) | 01, 02, 03 |
| Ficha: acepta, quién y cuándo, cajero, sin celular y cambio de celular | 05, 06, 07, 08, 09 |
| Historial | 10 |
| Resumen diario (supervisor y admin) | 11, 12 |
| Portal: Perfil y casilla al activar | 13, 14, 15 |
| Texto de las 2 plantillas | 04 |

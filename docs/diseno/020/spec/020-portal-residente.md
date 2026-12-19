# Diseño SPEC 020 F1 · Portal del residente en la web (solo lectura)

T-7 del ux-lead. SPEC: `kb/projects/keyloop/specs/2026-12-18-020-portal-residente-web.md` (T-0 F1 y decisiones Q1-Q4).
Maquetas: `mockups.html` (índice), `NN-pantalla-<ancho>.png|html`. Se generan con `python -I _generar.py` y `sh _capturar.sh`.
Datos ficticios. Marca visible: **InnovAccess** (logo en su placa blanca sobre el riel); "Keyloop" nunca aparece en pantalla.

## Breakpoints (los de `src/tema/tema.ts`)
El celular y la compu son de primera clase (Chief, 2026-12-18). Todas las pantallas están a 360 y 1366; Inicio y Tickets también a 768.

| | xs < 600 (celular, 360) | sm 600-1023 (tableta, 768) | md ≥ 1024 (compu, 1366) |
|---|---|---|---|
| Navegación | Barra superior (logo + privada y unidad) y 4 destinos abajo (Inicio, Tickets, Vehículos, Perfil), 64 px | Los 4 destinos pasan a la barra superior; a la derecha, privada y unidad | Igual que sm, y a la derecha el nombre del titular, la privada y la unidad |
| Contenido | Una columna, 16 px de margen | Ancho completo con 24 px de margen | Hasta 1200 px, centrado |
| Inicio | Lo que debes (total, "acércate a la caja", desglose) y después los TAGs en una columna. El total y el aviso quedan arriba del pliegue | La tarjeta de lo que debes pone el total y el desglose lado a lado; los TAGs van en 2 columnas | Dos columnas: lo que debes a la izquierda (380 px, fija al hacer scroll) y los TAGs en una cuadrícula de 2 |
| Tickets | Lista de tarjetas con botón "PDF" de 44 px y "Ver más" | Tabla sin la columna Método (va bajo el concepto) y botón "PDF" corto | Tabla completa con Método, "Descargar PDF" y paginación numerada |
| Detalle de TAG | Una columna: cabecera, datos y últimos pagos | Como xs | Cabecera completa y, debajo, datos y últimos pagos en 2 columnas |
| Vehículos | Tarjetas apiladas | Como xs | 3 columnas |
| Perfil | Tus datos y Tu cuenta, apilados | Como xs | 2 columnas (datos 1.4 : cuenta 1) |
| Entrar y códigos | Barra con el logo y el formulario a todo el ancho; botones de 48 px | Formulario de 400 px centrado (sin panel lateral) | Panel del riel de 520 px con la marca, más un formulario de 400 px (mismo patrón que el Entrar del personal) |
| Elegir titular y Completar | A todo el ancho | Columna centrada de 560 px | Columna centrada de 560 px |
| Diálogos | 16 px de margen (tema) | Centrados, de 444 px | Centrados, de 444 px |

Por debajo de md los objetivos táctiles miden al menos 44 px (`tactil` del tema). Ninguna pantalla depende del hover.

## Flujo de entrada (Q1 sin captcha, Q4 conserva contraseña, Q3 sesión)
1. Celular (+52, 10 dígitos) → "Continuar".
   - Si ya tiene contraseña: Contraseña (02), con error (03) y "Olvidé mi contraseña" (09).
   - Si es su primera vez: código de 6 dígitos por **WhatsApp** (05). "Reenviar código en 0:SS" se habilita a los 60 s. Si el código está mal, quedan N intentos (06); si se agotan los intentos o el límite de envíos, se ve 07. Luego Crear contraseña (08).
   - Si el celular no está registrado o es el provisional: "Tu celular no está registrado. Pídelo en la caja" (04).
2. Si el mismo celular está en varios titulares: Elegir titular (11).
3. Tras 7 días sin uso (o 30 días de vida máxima): "Tu sesión venció" (10). El navegador recuerda solo el celular.

## Contenido y reglas
- Etiquetas de `lib/estadoCobranza.ts` (Al corriente, Moroso, Suspendido desde…, Sin pagos) más CANCELADO y "Cubierto por la casa", con los mismos colores y componentes que en la caja.
- **Lo que debes** sale de `GET /residente/adeudo`: el total en pesos con desglose por TAG o por casa (13). Debajo va "Para pagar, acércate a la caja" y no hay botón "Pagar" deshabilitado (el pago en línea llega en la F2).
- Orden de los TAGs: primero el Moroso, luego lo que se debe del mes, después Al corriente, Suspendido y CANCELADO.
- Tickets: los más recientes primero, de 20 en 20. El anulado se ve marcado y tachado (no suma). El PDF es el mismo que da la caja.
- Perfil: el celular se ve, pero no se edita (H4: "Para cambiarlo, acércate a la caja"). Solo se completa lo que falta (tenencia, placas, marca y modelo). Eliminar mi cuenta pide la contraseña y aclara que los TAGs y los datos siguen en la caja.
- Estados: el esqueleto aparece a los 300 ms (20), el error es por bloque con Reintentar (21) y los vacíos usan "acércate a la caja" (22).

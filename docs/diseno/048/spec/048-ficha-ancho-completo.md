# 048 · Ficha a todo el ancho. Especificación para frontend

Solo cambia el acomodo. Mismos textos, tarjetas, acciones, permisos y peticiones. Las capturas son la app real con este cambio aplicado en memoria (`_servir.mjs` lo muestra exacto). Datos ficticios.

| Criterio | Evidencia |
|---|---|
| AC-1 | `01-ficha-1920.png`: el contenido llega hasta la derecha |
| AC-2 | `01`, `02`, `03` y `06` a 1920: Documentos entra completo en 950 px de alto |
| AC-3 | Las 6 pantallas: Documentos tiene su propia columna; Vehículos y Últimos tickets comparten otra |
| AC-4 | Las 6 pantallas a 1366, 1180 y 360, sin desborde |
| AC-5 | Ningún texto ni acción cambia |

## 1. Ancho
Quitar `maxWidth: 1100` de `Ficha.tsx:337`. No se pone otro límite. Aplica también a la pestaña Historial, para que la cabecera no cambie de ancho al pasar de una a otra.

## 2. Tres grupos, siempre en este orden del DOM
1. **Persona:** Datos, Facturación (o su aviso de fallo) y, si no hay Facturación, Datos fiscales.
2. **Documentos:** la tarjeta o su aviso de fallo.
3. **Vehículos y tickets:** Vehículos, Últimos tickets.

Único cambio de orden: «Datos fiscales», que hoy va al final, sube al lugar de Facturación, porque nunca salen las dos.

El orden de lectura y del tabulador es el del DOM en todos los anchos. No usar `order`.

## 3. Puntos de corte

| Ancho de ventana | Con Documentos | Sin Documentos |
|---|---|---|
| Desde 1280 (`lg`) | 3 columnas iguales: Persona, Documentos, Vehículos sobre Tickets | 3 columnas: Persona, Vehículos, Tickets |
| 1024 a 1279 (`md`) | 2 columnas. Fila 1: Persona, Documentos. Fila 2: Vehículos, Tickets | 2 columnas: Persona, Vehículos sobre Tickets |
| Menos de 1024 | 1 columna, en el orden del DOM | Igual |

- Columnas `minmax(0, 1fr)`, `alignItems: 'start'`, la misma separación de hoy.
- El tercer grupo usa `display: contents` cuando sus dos tarjetas van en celdas separadas: `md` con Documentos y `lg` sin Documentos.
- La cabecera, la nota, la cuota de la casa y los TAGs siguen arriba, a todo el ancho.

**Sin Documentos** es cuando `SeccionDocumentos` no pinta nada: función apagada, o un tipo sin documentos ni firmas. No debe quedar columna vacía. La maqueta lo resuelve con `:empty`; en la app conviene sacar esa condición de `SeccionDocumentos` a una función y usarla en los dos lados. Mientras la consulta carga, usar el acomodo con Documentos para que las tarjetas no salten.

## 4. Botones de cada documento
En `Renglon.tsx`, con `enFicha`: si la tarjeta mide 480 px o más, «Abrir», «Reemplazar» y el menú van a la derecha del documento; si mide menos, debajo, como hoy. Con `@container (min-width: 480px)` y `containerType: 'inline-size'` en el grupo Documentos. En la práctica van a la derecha a 1920, y debajo a 1366, 1180 y 360.
Sin esto, un inquilino con todo subido no cabría en 1920 × 950.

## 5. Casos revisados

| Pantalla | Caso |
|---|---|
| `01-ficha` | 2 TAGs, faltan documentos |
| `02-muchos-tags-vehiculos-y-tickets` | 5 TAGs, 8 vehículos, 5 tickets |
| `03-cobro-por-casa` | Con la cuota de la casa arriba |
| `04-tipo-sin-documentos` | Escolar |
| `05-funciones-apagadas` | Sin Documentos ni Facturación |
| `06-documentos-completos` | Inquilino, 5 documentos completos, administrador |

Dónde termina Documentos a 1920 × 950: 785, 929, 911 y 826 px en `01`, `02`, `03` y `06`. **Límite:** si se juntan 5 TAGs y 5 documentos completos, el final de la tarjeta queda unos 20 px abajo del borde (calculado, sin captura); su inicio siempre se ve. Con muchos vehículos, Últimos tickets es lo que queda abajo.

## 6. Pruebas para frontend
- A 1920 × 950: `sec-documentos` termina antes de 950 en los casos 01, 02, 03 y 06.
- Sin Documentos no hay columna vacía a 1366 ni a 1180.
- El orden de los `h2` es el del apartado 2 en todos los anchos.
- Sin desborde a 1920, 1366, 1180 y 360.

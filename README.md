# keyloop-web

Keyloop: panel web (Vite + React + MUI) para cobro y control de accesos por TAG en privadas.

Este repo nunca lleva datos reales de residentes; ejemplos y pruebas usan solo el escenario ficticio F1 de la spec 001.

## Stack

Vite 8, React 19, TypeScript 5.9 (estricto), MUI 9, React Router, TanStack Query, react-hook-form, `openapi-fetch` y `openapi-typescript`, Vitest, Playwright (Chromium) y axe. Node 22.12 o superior (se usa Node 24).

TypeScript queda en 5.9 porque `typescript-eslint` (<6.1) y `openapi-typescript` (^5) aún no soportan 6 ni 7.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo en `http://localhost:5173`; `/api` pasa a `http://localhost:3000` |
| `npm run build` | Typecheck y build a `dist/` |
| `npm run typecheck` | `tsc -b` |
| `npm run lint` | ESLint |
| `npm test` | Vitest (pruebas unitarias en `src/**/*.test.ts`) |
| `npm run test:e2e` | Playwright a 1366 × 768 con API simulada; levanta `vite` solo y pide `npx playwright install chromium` la primera vez |
| `npm run api:tipos -- <url o archivo>` | Genera `src/api/tipos.ts` desde el `openapi.json` de keyloop-api |

Sin argumento ni `OPENAPI_FUENTE`, usa `http://localhost:3000/api/v1/openapi.json`.

## Estructura

```
src/
  api/        cliente openapi-fetch, errores de la API y tipos generados (tipos.ts, de keyloop-api feat/001-t5-auth)
  sesion/     sesión (GET/POST/DELETE /sesion), privada activa y secciones del riel por rol
  tema/       tema de MUI con los tokens de DESIGN.md, dirección A "Papel de seguridad"
  lib/        formato (moneda y fechas, zona America/Monterrey), atajos de teclado e impresión del ticket
  componentes/  campo con etiqueta arriba, tecla, estados comunes, avisos, datos sin guardar
  rutas/      entrar, elegir privada, caja (inicio) y shell/ (riel, selector, encabezado, atajos)
e2e/          Playwright contra una API simulada (api-falsa.ts) con las personas de F1
nginx.conf  plantilla: estáticos, /api hacia ${API_INTERNA} y cabeceras de seguridad
```

Las pantallas se construyen solo con el diseño aprobado (puerta de diseño). Las secciones del riel cuya pantalla aún no existe muestran "Esta pantalla todavía no está disponible" (`rutas/Seccion.tsx`).

## nginx

`nginx.conf` es una plantilla de la imagen `nginx:alpine`: se copia a `/etc/nginx/templates/default.conf.template` y la imagen sustituye `${API_INTERNA}` (por ejemplo `http://keyloop-api:3000`) al arrancar. El Dockerfile se hace en T-14.

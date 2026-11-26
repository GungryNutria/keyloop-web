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
| `npm run test:e2e` | Playwright a 1366 × 768; hay que instalar antes Chromium con `npx playwright install chromium` |
| `npm run api:tipos -- <url o archivo>` | Genera `src/api/tipos.ts` desde el `openapi.json` de keyloop-api |

Sin argumento ni `OPENAPI_FUENTE`, usa `http://localhost:3000/api/v1/openapi.json`.

## Estructura

```
src/
  api/      cliente openapi-fetch y tipos generados (tipos.ts es un marcador hasta que exista la API)
  tema/     tema de MUI con los tokens de DESIGN.md, dirección A "Papel de seguridad"
  lib/      formato de moneda y fechas (zona America/Monterrey)
nginx.conf  plantilla: estáticos, /api hacia ${API_INTERNA} y cabeceras de seguridad
```

Las pantallas se construyen solo con el diseño aprobado (puerta de diseño). `src/MuestraDelTema.tsx` es una página temporal para ver el tema.

## nginx

`nginx.conf` es una plantilla de la imagen `nginx:alpine`: se copia a `/etc/nginx/templates/default.conf.template` y la imagen sustituye `${API_INTERNA}` (por ejemplo `http://keyloop-api:3000`) al arrancar. El Dockerfile se hace en T-14.

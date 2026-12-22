# AGENTS.md

## Purpose
Panel web SPA (Vite + React 19 + MUI 9) para cobro y control de accesos por TAG en privadas. Consume `keyloop-api` por el mismo origen (`/api`). Nunca lleva datos reales: pruebas solo con el escenario ficticio F1.

## Repo map
- `src/api/` — cliente `openapi-fetch` con middleware (401/409), errores de la API y `tipos.ts` (generado).
- `src/sesion/` — sesión, privada activa y navegación por rol.
- `src/rutas/` — `router.tsx` y pantallas por dominio; hooks de datos en `rutas/*/datos.ts`.
- `src/componentes/` — UI compartida. `src/lib/` — utilidades puras. `src/tema/` — tema MUI y tokens.
- `e2e/` — Playwright con API simulada (`api-falsa.ts`); `e2e/real/` contra la API real con F1 (ver README).
- `docs/diseno/NNN/` — mockups aprobados por spec (puerta de diseño).
- `scripts/` — `api-tipos.mjs` (genera tipos) y `verificar-textos-dist.mjs` (textos prohibidos en `dist/`).

## Commands
- Instalar: `npm ci` (Node >=22.12; CI usa 24)
- Dev: `npm run dev` (`/api` va a la API local; ver README)
- Build: `npm run build` (`tsc -b && vite build`)
- Typecheck: `npm run typecheck` · Lint: `npm run lint`
- Test (targeted): `npx vitest run <ruta>` · Test (full): `npm test`
- E2E (targeted): `npx playwright test e2e/<spec>.spec.ts` (la primera vez: `npx playwright install chromium`)
- Tipos de la API: `npm run api:tipos -- <url o archivo openapi.json>`

## Required checks
El e2e corre solo en local (`npm run test:e2e` o `npx playwright test e2e/<spec>.spec.ts`) y no en GitHub Actions, por decisión del Chief del 2026-12-15.

| Check | CI job | Local command | Owner |
|---|---|---|---|
| lint, tipos, Vitest, build | `calidad` | `npm run lint && npm run typecheck && npm test && npm run build` | specialist |
| textos prohibidos en dist/ | `calidad` | `VERIFICAR_KEYLOOP=true VERIFICAR_PENDIENTE=true VERIFICAR_ESTADOS=true node scripts/verificar-textos-dist.mjs dist` (tras `npm run build`) | specialist |
| aviso de privacidad igual al de keyloop-api (misma rama base) | `calidad` | `curl -sSfL -o "${TMPDIR:-/tmp}/aviso-api.ts" https://raw.githubusercontent.com/GungryNutria/keyloop-api/develop/src/core/aviso-privacidad.ts && node scripts/verificar-aviso-api.mjs "${TMPDIR:-/tmp}/aviso-api.ts"` | specialist |
| términos del pago en línea iguales a los de keyloop-api (misma rama base) | `calidad` | `curl -sSfL -o "${TMPDIR:-/tmp}/terminos-api.ts" https://raw.githubusercontent.com/GungryNutria/keyloop-api/develop/src/core/terminos-pago.ts && node scripts/verificar-terminos-api.mjs "${TMPDIR:-/tmp}/terminos-api.ts"` | specialist |
| avisos publicados (`versiones/*.md`) sin cambios respecto a la base | `calidad` (solo en PR) | `git diff --no-renames --name-only --diff-filter=DMT origin/develop...HEAD -- 'src/residente/aviso-privacidad/versiones/*.md'` (tras commitear; debe salir vacío) | specialist |
| gitleaks (historial completo) | `gitleaks` | n/a | CI-only |

## Conventions
- Todo en español: archivos, símbolos, rutas y textos de UI (es-MX, zona America/Monterrey). Los errores se muestran con el `mensaje` de la API.
- Componentes PascalCase `.tsx`, utilidades camelCase `.ts`, pruebas unitarias co-ubicadas `*.test.ts(x)`.
- Datos: TanStack Query + `exigir(api.METHOD('/api/v1/...'))` (`exigir` en `src/sesion/sesion.ts`, `api` en `src/api/cliente.ts`).
- Puerta de diseño: las pantallas se construyen solo con el diseño aprobado.
- Ramas: `feat/NNN-tN-<slug>` y `ci/NNN-<slug>` (NNN = spec, tN = tarea); también hay ramas sin número (`fix/cobro-movil`, `feat/campos-opcionales`). PRs a `develop`; `main` es producción.
- Commits: Conventional Commits en español con scope, citando REQ/AC/T-n (`feat(ticket): … (REQ-51, AC-50)`).

## Gotchas
- `src/api/tipos.ts` es generado (ESLint lo ignora) → Do instead: regenéralo con `npm run api:tipos` desde el `openapi.json` de keyloop-api y cita en el commit la rama/commit de origen; nunca lo edites a mano.
- `npm run test:e2e` corre todo `e2e/`, incluido `e2e/real/`, que exige la API real con F1 sembrado → Do instead: corre los specs de API simulada por ruta, o `e2e/real` solo con la API levantada (README).
- `fetch` crudo (PDF de tickets, logo, `lib/descarga.ts`) queda fuera del tipado y del middleware 401/409 → Do instead: usa el cliente tipado `api`; para binarios reutiliza `descargarArchivo` y no agregues `fetch` crudo nuevo.
- Un texto prohibido en el bundle rompe `calidad` cuando sus variables están activas (`VERIFICAR_ESTADOS` siempre lo está en CI: frases con los estados de antes de la 017, como "Salen por SUSPENDER" o "queda en AVISAR") → Do instead: corre `verificar-textos-dist.mjs` con `VERIFICAR_KEYLOOP=true VERIFICAR_PENDIENTE=true VERIFICAR_ESTADOS=true` sobre `dist/` antes de abrir PR.
- Un cambio de DTO de entrada en keyloop-api rompe la web desplegada (`forbidNonWhitelisted`); p. ej. la web manda siempre `reembolso.enLineaCentavos` al aprobar una suspensión (T-0 019), y contra una API sin ese campo toda aprobación de suspensión da 400 → Do instead: despliega API y web en la misma ventana, primero la API (a `main` también).
- El mes en curso depende del día de inicio del periodo de la privada (spec 007), no del calendario → Do instead: usa `config.periodoEnCurso` de `GET /configuracion`; nunca el reloj del navegador (`new Date()`) para meses de cobranza. Al integrar una rama que use `mesDeHoy`/`new Date()` para meses, pasa `periodoEnCurso` por props; `mesDeHoy` ya no existe.
- Los e2e existentes ubican controles con `getByRole({ name })` sin `exact` (coincidencia parcial) y sin acotar a una región → Do instead: un control nuevo cuyo nombre contenga el de otro de la misma pantalla rompe specs ajenos (AC de "e2e sin cambios"); busca el nombre en `e2e/` antes de agregarlo.
- En `sx` de MUI, `width: 1`/`height: 1` es 100 %, no 1 px: un texto "solo para lector" con `position: 'absolute'` mide lo que su ancestro posicionado (en una tabla, el documento entero; spec 010 llegó a 2530 px de ancho a 1366) → Do instead: usa `width: '1px', height: '1px'` (como `Cobro.tsx` `anuncio-meses`). `Riel.tsx:94` y `SelectorPrivada.tsx:29` usan `1` pero dentro de un padre posicionado pequeño, así que no desbordan.
- `npx playwright test` reutiliza cualquier servidor que ya escuche en 5173 (`reuseExistingServer`), aunque sea de otro worktree, y prueba ese código → Do instead: con worktrees en paralelo levanta `npx vite --port <p> --strictPort` y corre con `KEYLOOP_URL=http://localhost:<p>`.
- keyloop-api devuelve el recurso de una `Idempotency-Key` ya usada sin comparar el cuerpo (tickets, gastos): si la clave solo se renueva tras el éxito, corregir el dato después de un error devuelve el registro viejo → Do instead: ata la clave al cuerpo (`{ cuerpo: JSON.stringify(...), clave }`, patrón de `Cobro.tsx` y `corte/datos.ts`) y descártala tras el éxito.
- `tipos.ts` puede declarar no nulo un objeto inline que la API manda `null` (el `openapi.json` de keyloop-api pierde ese `| null`; p. ej. `renglones[].anualidad` de `/cobro/propuesta`, nula para todo titular que no es residente) → Do instead: contrasta con el DTO de keyloop-api antes de leer campos anidados, ensancha el tipo localmente con `| null` y prueba en e2e con un titular que no sea residente.
- Dos archivos que solo difieren en mayúsculas en la misma carpeta (`cierre.ts` y `Cierre.tsx`) rompen `tsc` en Windows (TS1149) → Do instead: nombres distintos (`cierre.ts` + `CierreDelDia.tsx`).
- `color` con ruta de paleta (`text.secondary`) no se aplica en MUI 9; solo valores como `error`, `primary` o `textSecondary` → Do instead: `sx={{ color: 'text.secondary' }}`.
- `e2e/` solo puede hacer `import type` de `src/api/tipos` (contrato generado) para tipar `api-falsa.ts`; nunca importes código de la app → Do instead: copia la forma o usa los tipos del contrato.
- En Playwright, `getByRole(…, { name })` es coincidencia parcial y sin distinguir mayúsculas (la tabla 'Entran' también encuentra 'No entran') → Do instead: usa `exact: true` cuando un nombre esté contenido en otro de la misma pantalla.
- Un aviso de privacidad publicado (`src/residente/aviso-privacidad/versiones/*.md`) tiene su `sha256` en el manifiesto y en keyloop-api; editarlo rompe `versiones.test.ts` y da 409 al activar → Do instead: versión nueva = archivo nuevo + línea en `versiones.ts` + `?raw` de `texto.ts` + constante `AVISO_PRIVACIDAD_VIGENTE` de la API, en el mismo release (spec 023).
- El check de paridad del aviso (`scripts/verificar-aviso-api.mjs`, job `calidad`) compara la vigente de `versiones.ts` con `AVISO_PRIVACIDAD_VIGENTE` de keyloop-api en la rama del mismo nombre que la base del PR o que la rama del push (`RAMA_API`: `develop` o `main`). Regla del release coordinado, "la api primero": misma versión y mismo hash pasa; misma versión con otro hash falla; web más nueva que la API falla; API más nueva que la web pasa con warning si `RAMA_API` es `develop` (ventana del release: la web aún no agrega la versión) y falla si es `main` (producción: el residente recibe 409 al aceptar). La autoprueba del paso usa fixtures sintéticos, así que no depende de la versión que tenga la API. raw.githubusercontent cachea ~5 min → Do instead: mergea primero el PR de keyloop-api a la misma base, espera ~5 min y re-corre el CI del PR web; para llevar a `main`, mergea la API a `main` antes que la web.
- `src/residente/pagos/legal/terminos.md` y `reembolsos.md` tienen un solo `sha256` (los bytes de uno seguidos del otro) en `legal/terminos.ts` y en `TERMINOS_PAGO_VIGENTES` de keyloop-api; el POST del Pagar manda la versión y la API responde 409 `TERMINOS_DESACTUALIZADOS` si no es la suya → Do instead: cualquier cambio de texto es versión nueva en ambos repos y en el mismo release (la api primero); `terminos.test.ts` recalcula el hash y `verificar-terminos-api.mjs` (job `calidad`) compara con la API como el del aviso, sin tolerar 404 (la base de keyloop-api debe tener `src/core/terminos-pago.ts`).
- El frame 02 de 020-f2 titula «Por vencer» un grupo del desglose, pero `VERIFICAR_ESTADOS` prohíbe ese texto en el bundle → Do instead: el grupo dice «Lo del mes · a más tardar …» (`gruposAPagar` en `pagos/pago.ts`) hasta que ux-lead decida.
- Openpay solo se abre si la URL es `https:` con host exacto de `HOSTS_OPENPAY` (`pagos/pago.ts`), copia de `HOST_OPENPAY` de keyloop-api (`comun/openpay.ts`) → Do instead: si la API agrega un host, agrégalo en ambos en el mismo release; nunca aceptes `*.openpay.mx`.
- El aviso cita la sesión del residente ("se cierra sola después de 7 días sin uso y como máximo a los 30 días"), que sale de `RESIDENTE_SESION_INACTIVIDAD_DIAS` y `RESIDENTE_SESION_VIDA_MAXIMA_DIAS` de keyloop-api (por omisión 7 y 30) → Do instead: si cambian esos valores (en código o en el entorno de producción), publica una versión nueva del aviso con los días nuevos, en el mismo release.
- TypeScript está fijado en ~5.9 (typescript-eslint y openapi-typescript no soportan 6/7) → Do instead: no lo subas sin confirmar soporte de ambos.
- El aviso del día de corte (spec 017, W-4) aparece arriba de Caja y en Carga al panel para supervisor y administrador cuando hoy ≥ `corteDelPeriodo` y no hay carga desde el corte; puede alterar specs ajenos que entren como esos roles → Do instead: deja `ApiFalsa.cargas` en `null` (responde una carga de hoy y el aviso no sale) y usa `[]` o cargas anteriores al corte solo para probar el aviso.
- La anualidad de la vista previa de `ApiFalsa` cobra 11 o 12 según `api.promo` (spec 024; por omisión activa y sin fechas, contra `hoyPrivada`), como `RenglonVistaDto.mesesRegalo` → Do instead: un spec que espere 12 meses cobrados fija `api.promo = { activa: false, inicio: null, fin: null }`; nunca vuelvas a leer `anualidadMesesCobrados` de la tarifa (obsoleto, siempre 12; sale en la T-4).
- Dos ramas en paralelo que agregan campos nuevos a `api-falsa.ts` chocan → Do instead: al integrar, resuelve uniendo ambos cambios.
- Estilos `sx` de fila sobre tablas con `'& th, & td'` pierden por especificidad si usan `'& > *'`, y `'& > th, & > td'` solo empata (gana o pierde según el orden en que Emotion insertó las clases, que reutiliza entre tablas) → Do instead: usa `'&& > th, && > td'` (clase duplicada).
- `POST /proyecciones` no tiene GET de la última corrida (spec 014) → Do instead: guarda el resultado en la caché TanStack (`useQuery` con `queryFn: skipToken` —nunca el POST como `queryFn`: un `refetch` crearía una corrida fantasma—, `staleTime` y `gcTime: Infinity`, y `setQueryData` en el `onSuccess` del mutation, `rutas/reportes/datosProyeccion.ts`) y, sin corrida en la sesión, muestra la última desde `GET /proyecciones/historial`.
- Un texto "solo para lector" con `position: 'absolute'` dentro de una región `Desplazable` escapa de su `overflow` si nada entre ambos está posicionado, y desborda el documento a 360 (matriz de la 014: 897 px) → Do instead: pon `position: 'relative'` en la tabla (o en el control) que lo contiene.
- Tras `navegar()` la URL cambia antes de que se desmonte la pantalla anterior: `toHaveURL` pasa mientras la pantalla anterior sigue montada, y un `page.getByText(...).first()` puede tomar un texto de esa pantalla que se desmonta a media aserción (0 rectángulos; SCRUM-24, `$600.00` del cobro por casa) → Do instead: tras navegar, acota el localizador a una región de la pantalla nueva (`getByRole('region', { name: /^Ticket / })`).
- El estado de cobranza visible sale de `etiquetaDeCobranza(estado, suspension, suspendido)` (`src/lib/estadoCobranza.ts`, specs 017 y 019): todo SUSPENDER se ve "Moroso"; OK, AVISAR y MOROSO del enum se ven "Al corriente" (no hay "Por vencer" ni "Por pagar"); "Suspendido" es solo la suspensión vigente que aprobó un supervisor (`suspendido.vigente` del DTO), no el `suspension === 'SUSPENDIDO'` del enum (2 cortes o más, riesgo R2). `VERIFICAR_ESTADOS` rompe `calidad` si "Fuera del panel", "Nace suspendido" o "Por vencer" llegan al bundle ("Por pagar" no se prohíbe: es el nombre del reporte en pausa, pero tampoco se usa como estado; los totales de la importación agrupan por etiqueta con `totalesInnovAccess`) → Do instead: muestra estados solo con `<EstadoCobranza estado suspension suspendido={suspendidoVigente(t.suspendido)} />` o `textoDeCobranza`, nunca el código del enum, y en `api-falsa.ts` usa `suspensionDe(estado, mesesAtraso)` al armar TAGs, casas y renglones.
- Un botón "deshabilitado pero enfocable" (`aria-disabled="true"` + `aria-describedby`, Reactivar de la spec 017) lo ve Playwright como deshabilitado: `click()` espera hasta el timeout → Do instead: prueba que no hace nada con `click({ force: true })` y Enter, y que es enfocable con `focus()` + `toBeFocused()`; en la app usa `aria-disabled`, nunca `disabled`, cuando el porqué debe poder leerse con el foco.
- Con `page.clock.install()`, un solo `runFor(60_000)` no deja que las consultas de TanStack (`refetchInterval`) respondan: el `fetch` sigue en vuelo y los intervalos siguientes se saltan (spec 020 F2, regreso del pago) → Do instead: avanza de intervalo en intervalo (`runFor(3_000)` + `waitForTimeout(60)` real) y cuenta las llamadas en la API simulada.
- `GET /sesion` no trae los permisos de la matriz de keyloop-api: la web los espeja por rol (`SECCIONES[].roles` en `sesion/navegacion.ts`; spec 020 F2: `pago.ver` y `pago.resolverAlerta` = `ROLES_PAGO_VER`, `config.administrar` = `rol === 'administrador'` en `rutas/pagos/PagosEnLinea.tsx`) → Do instead: si cambia una fila de `core/matriz.ts` que la web usa, cambia el rol aquí en el mismo release; la API sigue siendo la que niega (403).
- En escritorio el `main` del shell es el que desplaza (`overflow: auto` con la barra fija), así que `page.screenshot({ fullPage: true })` corta en el alto de la ventana y axe marca `scrollable-region-focusable` en el `main` de una pantalla larga sin controles (Mis solicitudes del cajero) → Do instead: para capturar la pantalla entera, crece la ventana al `scrollHeight` del `main` y regrésala (`captura` de `e2e/devoluciones.spec.ts`); ese hallazgo de axe es del shell, no de la pantalla.

## Review
- Textos de UI en español y sin datos reales; pantallas nuevas con diseño aprobado.
- Cambios de contrato vía `api:tipos`, no a mano; nada de `fetch` crudo nuevo sin justificación.

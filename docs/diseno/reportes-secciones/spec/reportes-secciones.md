# SCRUM-46 T1 · Secciones de Reportes. Especificación para frontend

Índice de frames: `../mockups.html`. Los frames son la app de hoy (`origin/main` a749b68) con la API simulada de e2e y la barra nueva puesta en memoria (`../_Reportes.jsx`, `../_servir.mjs`): `src/` no se toca. Personas y cifras inventadas; hoy ficticio, lun 14 dic 2026. Sufijos: `-1366` escritorio, `-1180` iPad horizontal, `-390` celular.

| Pedido | Frames |
|---|---|
| 1. Día, Mes, Año y Proyección a la vista; Tickets y Titulares sin teléfono accesibles | 01, 02, 03, 04, 05 |
| 2. Cada rol solo ve lo que puede abrir | 01 (supervisor), 04 (administrador), 06 y 07 (cajero) |
| 3. Día es el reporte actual | 01 |
| 4. Mes y Año después, sin pestañas muertas | 01 (antes de SCRUM-45), 02 (después) |
| 5. Corte sin el botón | 08 |
| 6. `/corte/reporte?fecha=…` redirige | 07; supervisor comprobado en `_capturar.mjs` |

## 1. Direcciones y permisos

| Pestaña | Dirección | Pantalla de hoy | Quién | Permiso en la API |
|---|---|---|---|---|
| Día | `/reportes/dia?fecha=AAAA-MM-DD` | `ReporteCierre` | supervisor, administrador | `reporte.cierre` |
| Mes | `/reportes/mes` | no existe (SCRUM-45) | lo fija SCRUM-45 | lo fija SCRUM-45 |
| Año | `/reportes/anio` | no existe (SCRUM-45) | lo fija SCRUM-45 | lo fija SCRUM-45 |
| Proyección | `/reportes/proyeccion` (igual) | `Proyeccion` | supervisor, administrador | `reporte.proyeccion` |
| Tickets | `/reportes/tickets` | `Tickets` | los tres | sin cambio |
| Titulares sin teléfono | `/reportes/sin-telefono` (igual) | `SinTelefono` | supervisor, administrador | `reporte.sinTelefono` |

- `/reportes` no pinta nada: `Navigate replace` a la primera pestaña que ve el rol. Supervisor y administrador: Día. Cajero: Tickets, lo mismo que ve hoy.
- `/corte/reporte` → `Navigate replace` a `/reportes/dia` **con el mismo `search`**. No valida la fecha: una futura o mal escrita la contesta Día, como hoy. La redirección es permanente: la plantilla de WhatsApp trae esa dirección fija.
- El menú sigue diciendo «Reportes» y apuntando a `/reportes`; `SECCIONES` no cambia. En Día se marca «Reportes», ya no «Corte de caja».
- El cajero en `/reportes/dia`, `/reportes/proyeccion` o `/reportes/sin-telefono` ve el «Sin permiso» de hoy, sin ruta ni pestañas (07), y no se llama a la API.

## 2. La barra
Un componente que envuelve las cuatro pantallas y pinta, en este orden: `Ruta`, `Tabs`, la pantalla.

- Una sola lista ordenada `{ id, etiqueta, roles }`: de ella salen las pestañas, la primera de cada rol y la redirección de `/reportes`. **Mes y Año no van en la lista hasta que exista su pantalla**: ni deshabilitados ni «próximamente». SCRUM-45 agrega sus dos renglones entre Día y Proyección, y sus rutas.
- Con una sola pestaña (cajero) no hay barra.
- `Tabs` de MUI como en `Configuracion.tsx`: cada `Tab` es `component={Link}`, `variant="scrollable"`, `scrollButtons={false}`, `aria-label="Reportes"`. Medidas: `mb: 3`; pestaña de 44 px debajo de `md` y 36 de mínimo desde `md`; `minWidth: { xs: 44, md: 64 }`; `px: { xs: 3, md: 4 }`; `textTransform: 'none'`; 15 px.
- `minHeight: { xs: 44, md: 36 }` **también en la barra**. Con 36 fijo, a 390 la barra midió 36 y recortó 8 px de las pestañas de 44.
- Va **arriba del `h1`**, no debajo como en Configuración: los encabezados de estas pantallas tienen altos distintos y debajo la barra brincaría al cambiar de pestaña.
- A 390 caben enteras Día, Mes, Año, Proyección y Tickets; «Titulares sin teléfono» asoma cortada y se desliza. La pestaña elegida se desplaza sola a la vista (05).

`Ruta`: `[{ etiqueta: 'Reportes' }, { etiqueta: <pestaña> }]`, sin enlace en «Reportes» (llevaría a Día, y en celular saldría «‹ Reportes» encima de la barra). La pone la barra; se quita de las cuatro pantallas.

## 3. Cambios por pantalla
- **Día** (`ReporteCierre`): solo pierde su `Ruta` («Corte de caja / Reporte de cierre»). Título, estado, selector de fecha, PDF, secciones y cifras quedan igual. Sin `fecha` es hoy; cambiar el día sigue escribiendo `?fecha=` con `replace`.
- **Tickets**: se va el renglón «Otros reportes: …» completo y su `Ruta`.
- **Proyección** y **Titulares sin teléfono**: solo pierden su `Ruta`. «Ver en Reportes» del resumen de avisos sigue llegando a la segunda.
- **Corte**: se quitan el botón «Ver reporte del día» / «Ver reporte» y `rutaDelReporte`. En su lugar **no queda nada**, ni antes ni después de cerrar: el aviso «Día … cerrado. Saldo a continuar: …», la etiqueta «Día cerrado» y el panel en solo lectura ya dicen que terminó, y el reporte de hoy es lo primero que abre Reportes. Para un día anterior se elige la fecha en Día. El cajero no cambia: nunca tuvo el botón.

## 4. Textos exactos

| Dónde | Texto |
|---|---|
| Pestañas | `Día` · `Mes` · `Año` · `Proyección` · `Tickets` · `Titulares sin teléfono` |
| Ruta | `Reportes / Día`, `Reportes / Mes`, `Reportes / Año`, `Reportes / Proyección`, `Reportes / Tickets`, `Reportes / Titulares sin teléfono` |
| Títulos (sin cambio) | `Reporte de cierre · lun 14 dic 2026` · `Proyección de ingresos · Demo Norte` · `Tickets de Demo Norte` · `Titulares sin teléfono` |
| Cajero en Día (sin cambio) | `Reporte de cierre es del supervisor y el administrador` / `Tu rol (Cajero) no puede ver esta pantalla. Pide el acceso a un administrador.` / `Volver a la caja` |
| Se borran | `Otros reportes:` y sus tres enlaces · `Ver reporte del día` · `Ver reporte` |

## 5. Pruebas
Nuevas:
1. Por rol: pestañas exactas y a dónde lleva `/reportes`. Cajero: sin `tablist`.
2. `/corte/reporte?fecha=2026-12-13` termina en `/reportes/dia?fecha=2026-12-13` con ese día en el título; sin `fecha`, en hoy. Con el cajero: «Sin permiso» y ninguna petición a `/reportes/cierre`.
3. `/corte` sin enlaces al reporte, con el día abierto y cerrado.
4. No existe ninguna pestaña «Mes» ni «Año» (la quita SCRUM-45).
5. A 390: la barra mide al menos 44 px y el documento no se desborda.

Se rompen por el cambio y hay que ajustar: `cierre.spec.ts` (enlace al reporte), `reporte-cierre.spec.ts` (dirección, ruta y enlace desde Reportes), `proyeccion.spec.ts` (renglón «Otros reportes» y enlaces), `tag-nuevo.spec.ts` (enlace a Titulares sin teléfono) y `ruta.spec.ts` (`/reportes`). Los demás que abren `/reportes` esperando tickets (`anulacion-043`, `entrega-042`, `pagos-en-linea`, `responsivo`) pasan a `/reportes/tickets` donde entren con supervisor o administrador. Los que abren `/corte/reporte` siguen por la redirección; deja al menos uno así.

## 6. Fuera de este cambio
- Contenido, permisos y selector de Mes y Año: SCRUM-45. Aquí solo se reservan lugar, nombre y dirección.
- Quien abre un enlace sin sesión pasa por `/entrar` y termina en Caja, no en el reporte (`Entrar.tsx` siempre va a `/`). Ya pasa hoy con el enlace de WhatsApp.
- `Configuracion.tsx` y `Solicitudes.tsx` usan el mismo `minHeight: 36` en su barra; falta medir si también recortan en celular.

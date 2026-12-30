// Sirve la app de hoy con la maqueta de SCRUM-46 T1 puesta en memoria: src/ no se toca. No es código de la app.
// Uso: node docs/diseno/reportes-secciones/_servir.mjs <carpeta temporal para la caché>
import { createServer } from 'vite'

const PIEZAS = "import { InicioReportes, ReporteMudado, Reportes } from '/docs/diseno/reportes-secciones/_Reportes.jsx'\n"
const CAMBIOS = {
  '/rutas/router.tsx': [
    [`{ path: 'corte/reporte', element: <Pantalla id="corte" pantalla={(s) => <ReporteCierre sesion={s} />} /> },`,
      `{ path: 'corte/reporte', element: <ReporteMudado /> },\n{ path: 'reportes/dia', element: <Pantalla id="reportes" pantalla={(s) => <Reportes sesion={s} id="dia"><ReporteCierre sesion={s} /></Reportes>} /> },`],
    [`{ path: 'reportes', element: <Pantalla id="reportes" pantalla={(s) => <Tickets sesion={s} />} /> },`,
      `{ path: 'reportes', element: <Pantalla id="reportes" pantalla={(s) => <InicioReportes sesion={s} />} /> },\n{ path: 'reportes/tickets', element: <Pantalla id="reportes" pantalla={(s) => <Reportes sesion={s} id="tickets"><Tickets sesion={s} /></Reportes>} /> },`],
    ['(s) => <SinTelefono sesion={s} />', '(s) => <Reportes sesion={s} id="sin-telefono"><SinTelefono sesion={s} /></Reportes>'],
    ['(s) => <Proyeccion sesion={s} />', '(s) => <Reportes sesion={s} id="proyeccion"><Proyeccion sesion={s} /></Reportes>'],
  ],
  '/rutas/Tickets.tsx': [
    ["<Ruta tramos={[{ etiqueta: 'Reportes' }, { etiqueta: 'Tickets' }]} />", ''],
    ["{(sesion.usuario.rol === 'supervisor' || esAdmin) && (", '{false && ('],
  ],
  '/rutas/reportes/SinTelefono.tsx': [["<Ruta tramos={[{ etiqueta: 'Reportes', a: '/reportes' }, { etiqueta: 'Titulares sin teléfono' }]} />", '']],
  '/rutas/reportes/Proyeccion.tsx': [["<Ruta tramos={[{ etiqueta: 'Reportes', a: '/reportes' }, { etiqueta: 'Proyección de ingresos' }]} />", '']],
  '/rutas/corte/reporte/ReporteCierre.tsx': [["<Ruta tramos={[{ etiqueta: 'Corte de caja', a: `/corte?dia=${reporte?.fecha ?? hoy}` }, { etiqueta: 'Reporte de cierre' }]} />", '']],
  '/rutas/corte/Corte.tsx': [[`              <Button component={RouterLink} to={rutaDelReporte(dia)} variant={movil ? 'text' : 'outlined'} sx={{ minHeight: 44 }}>
                {movil ? 'Ver reporte' : 'Ver reporte del día'}
              </Button>\n`, '']],
}
const servidor = await createServer({
  cacheDir: process.argv[2],
  server: { port: 5197, strictPort: true, fs: { strict: false }, watch: null },
  plugins: [{ name: 'maqueta-reportes', enforce: 'pre', transform(s, id) {
    const c = Object.entries(CAMBIOS).find(([f]) => id.replaceAll('\\', '/').split('?')[0].endsWith(`/src${f}`))
    if (!c) return null
    return PIEZAS + c[1].reduce((t, [a, b]) => {
      if (t.split(a).length !== 2) throw new Error(`${c[0]} cambió: ${a}`)
      return t.replace(a, () => b)
    }, s.replaceAll('\r\n', '\n'))
  } }],
})
await servidor.listen()
console.log('listo')

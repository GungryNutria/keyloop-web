// Sirve la app de hoy con Mes y Año (SCRUM-45 T1) y la barra de SCRUM-46 puestos en memoria: src/ no se toca. No es código de la app.
// Uso, desde la raíz del repo: node docs/diseno/reportes-mes-anio/_servir.mjs <carpeta temporal para la caché>
import { createServer } from 'vite'

const PIEZAS = "import { Reportes } from '/docs/diseno/reportes-secciones/_Reportes.jsx'\nimport { ReporteDePeriodo } from '/docs/diseno/reportes-mes-anio/_Periodo.jsx'\n"
const pantalla = (id, dentro) => `{ path: 'reportes/${id}', element: <Pantalla id="reportes" pantalla={(s) => <Reportes sesion={s} id="${id}">${dentro}</Reportes>} /> },`
const CAMBIOS = {
  '/rutas/router.tsx': [[`{ path: 'reportes', element: <Pantalla id="reportes" pantalla={(s) => <Tickets sesion={s} />} /> },`,
    pantalla('dia', '<ReporteCierre sesion={s} />') + pantalla('mes', '<ReporteDePeriodo key="mes" sesion={s} tipo="mes" />') + pantalla('anio', '<ReporteDePeriodo key="anio" sesion={s} tipo="anio" />') + pantalla('tickets', '<Tickets sesion={s} />')]],
  '/rutas/corte/reporte/ReporteCierre.tsx': [["<Ruta tramos={[{ etiqueta: 'Corte de caja', a: `/corte?dia=${reporte?.fecha ?? hoy}` }, { etiqueta: 'Reporte de cierre' }]} />", '']],
}
const servidor = await createServer({
  cacheDir: process.argv[2],
  server: { port: 5254, strictPort: true, fs: { strict: false }, watch: null },
  plugins: [{ name: 'maqueta-periodos', enforce: 'pre', transform(s, id) {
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

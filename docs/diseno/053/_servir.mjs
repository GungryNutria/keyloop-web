// Sirve la app de hoy con la maqueta de la SPEC 053 (corte por denominación) puesta en memoria: src/ no se toca. No es código de la app.
// Parte del estado de SCRUM-46: Corte ya sin el botón del reporte.
// Uso: node docs/diseno/053/_servir.mjs <carpeta temporal para la caché>
import { createServer } from 'vite'

const DE = (nombres, archivo) => `import { ${nombres} } from '/docs/diseno/053/${archivo}'\n`
// archivo: [import que se agrega, [[texto de hoy, texto de la maqueta], …]]
const CAMBIOS = {
  '/rutas/router.tsx': [DE('ContarLaCaja', '_Captura053.jsx'), [
    ["{ path: 'corte/reporte',", "{ path: 'corte/contar', element: <Pantalla id=\"corte\" pantalla={(s) => <ContarLaCaja sesion={s} />} /> },\n          { path: 'corte/reporte',"],
  ]],
  '/rutas/corte/CierreDelDia.tsx': [DE('PanelDiaAbierto', '_Captura053.jsx') + DE('DiaCerrado053', '_Cerrado053.jsx'), [
    ['? <DiaCerrado d=', '? <DiaCerrado053 d='],
    [': <CapturaDelCierre key=', ': <PanelDiaAbierto key='],
  ]],
  '/rutas/corte/Corte.tsx': ['', [
    [`              <Button component={RouterLink} to={rutaDelReporte(dia)} variant={movil ? 'text' : 'outlined'} sx={{ minHeight: 44 }}>
                {movil ? 'Ver reporte' : 'Ver reporte del día'}
              </Button>\n`, ''],
    // El cajero ve el corte de hoy (D6, D7).
    ['useCierreDia(dia, privadaId, supervisa && !!dia)', 'useCierreDia(dia, privadaId, !!dia)'],
    ['>Gastos del día</Typography>', '>Corte de caja</Typography>'],
    ['Gastos en efectivo que salen de la caja hoy, {formatoFechaConDia(hoy)}. Solo ves los que registraste tú.',
      'Cierre de la caja de {sesion.privadaActiva?.nombre} y gastos en efectivo de hoy, {formatoFechaConDia(hoy)}. El cierre cuenta los gastos de todos; en la lista solo ves los tuyos.'],
    ['      {supervisa ? (\n        // UX-D3', '      {privadaId ? (\n        // UX-D3'],
    ['reembolsos={cierre.data?.reembolsos ?? []}', 'reembolsos={supervisa ? cierre.data?.reembolsos ?? [] : []}'],
    ['filas={cierre.data?.dineroRetenido ?? []}', 'filas={supervisa ? cierre.data?.dineroRetenido ?? [] : []}'],
  ]],
  '/rutas/solicitudes/Solicitudes.tsx': [DE('CambioDePiezas', '_Cerrado053.jsx'), [
    ["{s.tipo === 'cierre_ajuste' && s.cierreAjuste && <Typography>{saldosDelAjuste(s.cierreAjuste)}</Typography>}",
      "{s.tipo === 'cierre_ajuste' && s.cierreAjuste && <><Typography>{saldosDelAjuste(s.cierreAjuste)}</Typography><CambioDePiezas a={s.cierreAjuste} /></>}"],
    ['`Saldo calculado ${', '`Saldo a continuar ${'],
  ]],
}
const servidor = await createServer({
  cacheDir: process.argv[2],
  server: { port: 5198, strictPort: true, fs: { strict: false }, watch: null },
  plugins: [{ name: 'maqueta-053', enforce: 'pre', transform(s, id) {
    const c = Object.entries(CAMBIOS).find(([f]) => id.replaceAll('\\', '/').split('?')[0].endsWith(`/src${f}`))
    if (!c) return null
    return c[1][0] + c[1][1].reduce((t, [a, b]) => {
      if (t.split(a).length !== 2) throw new Error(`${c[0]} cambió: ${a}`)
      return t.replace(a, () => b)
    }, s.replaceAll('\r\n', '\n'))
  } }],
})
await servidor.listen()
console.log('listo')

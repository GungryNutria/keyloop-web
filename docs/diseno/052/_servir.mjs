// Sirve la app de hoy con la maqueta de la SPEC 052 («Anular y cobrar de nuevo») puesta en memoria: src/ no se toca. No es código de la app.
// Uso: node docs/diseno/052/_servir.mjs <carpeta temporal para la caché>
import { createServer } from 'vite'

const PIEZAS = "import { AnularYCobrar, AvisoAnularYCobrar, textoConfirmar, textoDeError, QuienAnulo, AnuladosSinAutorizacion } from '/docs/diseno/052/_Piezas052.jsx'\n"
const CAMBIOS = {
  '/titular/Confirmacion.tsx': [
    // El botón nuevo, debajo de «Solicitar anulación» / «Anular ticket».
    ['{!esAdmin && anulable && anulando && <SolicitarAnulacion t={t} onCerrar={() => setAnulando(false)} />}',
      '{!esAdmin && anulable && anulando && <SolicitarAnulacion t={t} onCerrar={() => setAnulando(false)} />}\n        {!anulando && <AnularYCobrar t={t} porAutorizar={porAutorizar} fueraDePlazo={fueraDePlazo} />}'],
    // Con su formulario abierto, el otro botón se va (como hoy al abrir «Solicitar anulación»).
    ['{!esAdmin && anulable && !anulando && (', '{!esAdmin && anulable && !anulando && !window.MAQUETA?.abierto && ('],
    // ANULADO: quién lo anuló, sin autorización.
    ['{t.anuladoPor && t.anuladoPor.id === t.anuladoAutorizoPor?.id ? ', '{window.MAQUETA?.sinAutorizacion ? <QuienAnulo t={t} /> : t.anuladoPor && t.anuladoPor.id === t.anuladoAutorizoPor?.id ? '],
  ],
  '/titular/Cobro.tsx': [
    ['{sustitucion && <AvisoDeSustituir x={sustitucion} />}', '{sustitucion && (window.MAQUETA?.modo ? <AvisoAnularYCobrar x={sustitucion} /> : <AvisoDeSustituir x={sustitucion} />)}'],
    ["esDudoso(errorConfirmar) ? 'Reintentar' : cuenta?.porDevolver ?", "esDudoso(errorConfirmar) ? 'Reintentar' : window.MAQUETA?.modo ? textoConfirmar(cuenta) : cuenta?.porDevolver ?"],
    ["esDudoso(errorVisible) ? 'Reintentar' : pideForma ?", "esDudoso(errorVisible) ? 'Reintentar' : window.MAQUETA?.modo ? textoConfirmar(cuenta, true) : pideForma ?"],
    ['<Typography variant="subtitle2" color="error">Error</Typography>', '<Typography variant="subtitle2" color="error">{window.MAQUETA?.modo ? \'No se anuló ni se cobró\' : \'Error\'}</Typography>'],
    ['const decir = (e: Error) => alSustituir(e) ??', 'const decir = (e: Error) => (window.MAQUETA?.modo ? textoDeError(e) : null) ?? alSustituir(e) ??'],
  ],
  '/corte/Corte.tsx': [
    ['<DineroRetenido filas={cierre.data?.dineroRetenido ?? []} dia={dia} />', '<DineroRetenido filas={cierre.data?.dineroRetenido ?? []} dia={dia} />\n            {window.MAQUETA?.corte && <AnuladosSinAutorizacion {...window.MAQUETA.corte} />}'],
  ],
  '/corte/reporte/ReporteCierre.tsx': [
    ['<DineroRetenido filas={reporte.dineroRetenido ?? []} dia={reporte.fecha} />', '<DineroRetenido filas={reporte.dineroRetenido ?? []} dia={reporte.fecha} />\n          {window.MAQUETA?.corte && <AnuladosSinAutorizacion {...window.MAQUETA.corte} />}'],
  ],
}
const servidor = await createServer({
  cacheDir: process.argv[2],
  server: { port: 5196, strictPort: true, fs: { strict: false }, watch: null },
  plugins: [{ name: 'maqueta-052', enforce: 'pre', transform(s, id) {
    const c = Object.entries(CAMBIOS).find(([f]) => id.replaceAll('\\', '/').split('?')[0].endsWith(`/rutas${f}`))
    if (!c) return null
    const fuente = c[1].reduce((t, [a, b]) => {
      if (t.split(a).length !== 2) throw new Error(`${c[0]} cambió: ${a}`)
      return t.replace(a, () => b)
    }, s.replaceAll('\r\n', '\n'))
    return PIEZAS + fuente
  } }],
})
await servidor.listen()
console.log('listo')

// Sirve la app de hoy con la maqueta de la SPEC 050 (F1, paso 4 «Documentos») puesta en memoria: src/ no se toca. No es código de la app.
// Uso: node docs/diseno/050/_servir.mjs <carpeta temporal para la caché>
import { createServer } from 'vite'

const PIEZAS = "import { PasoDocumentos, AdicionalesFicha, FilaDocumentos, RechazoDocs, motivoDeBloqueo, TEXTO_REQUERIDOS, VolverADocumentos } from '/docs/diseno/050/_PasoDocumentos.jsx'\nimport { FALTA as FALTA_050 } from '/src/rutas/documentos/piezas'\n"
const CAMBIOS = {
  '/alta/Alta.tsx': [
    // Lo capturado llega de la maqueta, como si volviera del cobro.
    ['const restaurado = (useLocation()', 'const restaurado = window.MAQUETA?.borrador ?? (useLocation()'],
    ['useState(restaurado ? 4 : 1)', 'useState(window.MAQUETA?.paso ?? (restaurado ? 4 : 1))'],
    // Enmienda A4: con el almacén prendido, todos los tipos tienen «Documentos» antes del Resumen.
    ["  const escolares = tipo === 'escolar' ? camposDeEscolar(d.puesto) : []\n",
      "  const escolares = tipo === 'escolar' ? camposDeEscolar(d.puesto) : []\n  const conDocs = window.MAQUETA?.docs !== undefined\n  const PASOS_X = conDocs ? ['Titular', 'Vehículos', 'TAGs', 'Documentos', 'Resumen'] : PASOS\n  const RES = PASOS_X.length\n  const DOCS = conDocs ? 4 : -1\n  const bloqueo = paso === DOCS ? motivoDeBloqueo(tipo) : null\n"],
    ['paso === 4', 'paso === RES', true],
    ['Math.min(p + 1, 4)', 'Math.min(p + 1, RES)'],
    ['paso < 4 ?', 'paso < RES ?'],
    ['<Button id="alta-siguiente" disabled={noSirve} aria-describedby={noSirve ? \'tag-no-sirve\' : undefined}', '<Button id="alta-siguiente" disabled={noSirve || !!bloqueo} aria-describedby={noSirve ? \'tag-no-sirve\' : bloqueo ? \'docs-bloqueo\' : undefined}'],
    ["{TAG_QUE_NO_SIRVE}</Typography>}\n    <Box sx={bajoMd", "{TAG_QUE_NO_SIRVE}</Typography>}\n    {bloqueo && <Typography id=\"docs-bloqueo\" sx={{ ...FALTA_050, mb: bajoMd ? 2 : 0, textAlign: { md: 'right' } }}>{bloqueo}</Typography>}\n    <Box sx={bajoMd"],
    ['Paso {paso} de {PASOS.length} · {PASOS[paso - 1]}', 'Paso {paso} de {PASOS_X.length} · {PASOS_X[paso - 1]}'],
    ['{PASOS.map((p, i) => (', '{PASOS_X.map((p, i) => ('],
    [": paso === 3 ? `TAGs de ${d.nombre}` : 'Resumen antes de guardar'", ": paso === 3 ? `TAGs de ${d.nombre}` : paso === DOCS ? `Documentos de ${d.nombre}` : 'Resumen antes de guardar'"],
    ['            {!bajoMd && botones}', '            {paso === DOCS && <PasoDocumentos tipo={tipo} tenencia={d.tenencia} />}\n            {!bajoMd && botones}'],
    ['      <Box sx={{ display: \'flex\', gap: 1.5 }}>\n        <Typography component="dt" color="text.secondary">TAGs</Typography>', '      {conDocs && <FilaDocumentos />}\n      <Box sx={{ display: \'flex\', gap: 1.5 }}>\n        <Typography component="dt" color="text.secondary">TAGs</Typography>'],
    ['{rechazo && <Typography role="alert" color="error">{rechazo}</Typography>}', '{rechazo && <Typography role="alert" color="error">{rechazo}</Typography>}\n                {window.MAQUETA?.rechazo && <RechazoDocs />}'],
  ],
  '/documentos/Documentos.tsx': [
    ['{paraFirmar && <ParaFirmar', '<AdicionalesFicha rol={rol} />\n      {paraFirmar && <ParaFirmar'],
  ],
  '/titular/Cobro.tsx': [
    ['const decir = (e: Error) => alSustituir(e) ??', "const decir = (e: Error) => (e instanceof ErrorDeApi && e.error.codigo === 'DOCUMENTOS_REQUERIDOS' ? TEXTO_REQUERIDOS(e.error.detalles.faltan) : null) ?? alSustituir(e) ??"],
    ['{onActualizar && <BotonActualizar onActualizar={onActualizar} actualizando={actualizando} />}', "{onActualizar && <BotonActualizar onActualizar={onActualizar} actualizando={actualizando} />}\n            {errorConfirmar.error.codigo === 'DOCUMENTOS_REQUERIDOS' && <VolverADocumentos />}"],
    ['{actualizar && <Box sx={{ mb: 2, mt: -2 }}>', "{errorVisible?.error.codigo === 'DOCUMENTOS_REQUERIDOS' && <VolverADocumentos compacto />}\n        {actualizar && <Box sx={{ mb: 2, mt: -2 }}>"],
  ],
}
const servidor = await createServer({
  cacheDir: process.argv[2],
  server: { port: 5195, strictPort: true, fs: { strict: false }, watch: null },
  plugins: [{ name: 'maqueta-050', enforce: 'pre', transform(s, id) {
    const c = Object.entries(CAMBIOS).find(([f]) => id.replaceAll('\\', '/').endsWith(`/rutas${f}`))
    if (!c) return null
    const fuente = c[1].reduce((t, [a, b, todas]) => {
      if (todas ? !t.includes(a) : t.split(a).length !== 2) throw new Error(`${c[0]} cambió: ${a}`)
      return todas ? t.replaceAll(a, () => b) : t.replace(a, () => b)
    }, s.replaceAll('\r\n', '\n'))
    return PIEZAS + fuente
  } }],
})
await servidor.listen()
console.log('listo')

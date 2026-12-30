// Sirve la app de hoy con las maquetas de la SPEC 050 (F2) y la 051 puestas en memoria, y la página pública en /registro: src/ no se toca.
// Uso: node docs/diseno/051/_servir.mjs <carpeta temporal para la caché>
import { createServer } from 'vite'
import { aplicar, CAMBIOS, PIEZAS } from '../050-f2/_cambios.mjs'

const mas = {
  '/alta/Alta.tsx': [
    ["['residente', 'proveedor', 'escolar', 'visita_programada', ...(", "['residente', 'proveedor', 'escolar', ...(window.MAQUETA?.pre?.retomado ? [] : ['visita_programada'] as Tipo[]), ...("],
    ['  const [errores, setErrores] = useState<Errores>({})\n  // Spec 044', "  const [errores, setErrores] = useState<Errores>({})\n  const [quien, setQuien] = useState(window.MAQUETA?.pre?.modo ?? 'caja')\n  // Spec 044"],
    ['  return (\n    <>\n    <Box sx={{ maxWidth: 1000 }}>', "  if (quien === 'residente') return <PreRegistro onModo={setQuien} />\n  return (\n    <>\n    <Box sx={{ maxWidth: 1000 }}>"],
    ['                <Box>\n                  <Typography variant="subtitle2" id="alta-tipo"', '                {window.MAQUETA?.pre && !window.MAQUETA.pre.retomado && <QuienLlena modo="caja" onModo={setQuien} />}\n                <Box>\n                  <Typography variant="subtitle2" id="alta-tipo"'],
    ["      <Box sx={{ display: 'grid', gridTemplateColumns: actual === 'Titular' && tipo === 'residente'", "      <DelPreRegistro unidad={unidad} />\n      <Box sx={{ display: 'grid', gridTemplateColumns: actual === 'Titular' && tipo === 'residente'"],
  ],
  '/alta/PasoDocumentos.tsx': [
    ['se borran solos en 24 horas.', 'se borran solos en 48 horas.'],
    ['acciones={r.doc ? <Reemplazar {...comun} que={t.el} onElegir={(que) => subida.elegir(que, e)} /> :', 'acciones={r.doc ? <><Accion {...comun} etiqueta={`Abrir ${t.el}`} onClick={() => {}}>Abrir</Accion><Reemplazar {...comun} que={t.el} onElegir={(que) => subida.elegir(que, e)} /></> :'],
    ['r.doc ? textoDelSubidoSinQuien(r.doc, zona)', 'r.doc ? `${textoDelSubidoSinQuien(r.doc, zona)} · en su celular`'],
  ],
  '/firmas/EnCelular.tsx': [['function Qr({ texto }', 'export function Qr({ texto }']],
}
const cambios = { ...CAMBIOS, ...Object.fromEntries(Object.entries(mas).map(([f, x]) => [f, [...(CAMBIOS[f] ?? []), ...x]])),
  '/Caja.tsx': [['      {/* Spec 021 (D-6)', '      <BotonRetomar />\n      {/* Spec 021 (D-6)']] }
const DE_CAJA = "'/docs/diseno/051/_Caja.jsx'\n"
const piezas = { ...PIEZAS, '/alta/Alta.tsx': `${PIEZAS['/alta/Alta.tsx']}import { DelPreRegistro, PreRegistro, QuienLlena } from ${DE_CAJA}`, '/Caja.tsx': `import { BotonRetomar } from ${DE_CAJA}` }
const servidor = await createServer({
  cacheDir: process.argv[2],
  server: { port: 5196, strictPort: true, fs: { strict: false }, watch: null },
  plugins: [{ name: 'maqueta-051', enforce: 'pre', transform: (s, id) => aplicar(id, s, cambios, piezas),
    configureServer: (s) => { s.middlewares.use((req, _res, sigue) => { if (/^\/registro(\?|$)/.test(req.url ?? '')) req.url = '/docs/diseno/051/_registro.html'; sigue() }) } }],
})
await servidor.listen()
console.log('listo')

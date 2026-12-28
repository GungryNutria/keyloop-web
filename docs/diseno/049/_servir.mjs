// Sirve la app de hoy con la maqueta de la SPEC 049 puesta en memoria: src/ no se toca. No es código de la app.
// Uso: node docs/diseno/049/_servir.mjs <carpeta temporal para la caché>
import { createServer } from 'vite'

const GENERADO = "<Box component=\"span\" sx={{ ml: 1, color: 'text.secondary' }}>Generado</Box>"
const CAMBIOS = {
  '/inventario/Inventario.tsx': [
    ["const Agregar = () => <Button", "import { BotonBase, ResultadoBase } from '/docs/diseno/049/_CrearBase.jsx'\nconst Agregar = () => <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 2 }}><BotonBase /><Button"],
    ['>Agregar TAGs</Button>', '>Agregar TAGs</Button></Box>'],
    ['      <Box role="group" aria-label="Filtrar por estado"', '      <ResultadoBase />\n      <Box role="group" aria-label="Filtrar por estado"'],
    ['<TableCell><MarcaDeInventario estado={t.estado} />', `<TableCell><MarcaDeInventario estado={t.estado} />{t.generado && ${GENERADO}}`],
    ["['Desde', diaDe(t.desde)]]}", "...(t.generado ? [['Origen', 'Generado']] : []), ['Desde', diaDe(t.desde)]]}"],
  ],
  '/inventario/textos.ts': [["case 'libre': return `", "case 'libre': return t.generado ? `Se puede vender. Se generó con el inventario base el ${dia}: antes de venderlo, confirma que lo tienes.` : `"]],
  '/inventario/AgregarTags.tsx': [
    ['const rango = (b: Bloque) => ', 'const rango = (b: Bloque) => b.base ? <strong>Inventario base</strong> : '],
    ['Deshacer el bloque {b.primero} a {b.ultimo}</DialogTitle>', "{b.base ? 'Deshacer el inventario base' : `Deshacer el bloque ${b.primero} a ${b.ultimo}`}</DialogTitle>"],
    ['>Deshacer bloque</BotonDirecto>', ">{b.base ? 'Deshacer inventario base' : 'Deshacer bloque'}</BotonDirecto>"],
  ],
}
const servidor = await createServer({
  cacheDir: process.argv[2],
  server: { port: 5196, strictPort: true, fs: { strict: false }, watch: null },
  plugins: [{ name: 'maqueta-049', enforce: 'pre', transform(s, id) {
    const c = Object.entries(CAMBIOS).find(([f]) => id.replaceAll('\\', '/').endsWith(`/rutas${f}`))
    if (!c) return null
    return c[1].reduce((t, [a, b]) => { if (t.split(a).length !== 2) throw new Error(`${c[0]} cambió: ${a}`); return t.replace(a, () => b) }, s.replaceAll('\r\n', '\n'))
  } }],
})
await servidor.listen()
console.log('listo')

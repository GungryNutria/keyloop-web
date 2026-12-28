// Sirve la app de hoy con el acomodo de la SPEC 048 aplicado en memoria a Ficha.tsx: src/ no se toca. Es para las maquetas, no es código de la app.
// Uso: node docs/diseno/048/_servir.mjs <carpeta temporal para la caché>
import { createServer } from 'vite'

const REJILLA = `{ display: 'grid', gap: 'inherit', alignItems: 'start',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' },
  '& > [data-grupo]': { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 'inherit', minWidth: 0 },
  '& > [data-grupo=documentos]': { containerType: 'inline-size' },
  // Con Documentos: en tableta, Vehículos y Tickets son la segunda fila; en escritorio, la tercera columna. Sin Documentos, al revés.
  '& > [data-grupo="vehiculos-tickets"]': { display: { md: 'contents', lg: 'grid' } },
  '& > [data-grupo=documentos]:empty': { display: 'none' },
  '& > [data-grupo=documentos]:empty + [data-grupo]': { display: { md: 'grid', lg: 'contents' } } }`

// En la ficha, los botones de cada documento van a la derecha si la tarjeta mide 480 px o más.
function renglon(s) {
  const a = "gap: enFicha ? 0 : 3 }}>"
  const b = '...(enFicha ? { ml: 6 } :'
  if (s.split(a).length !== 2 || s.split(b).length !== 2) throw new Error('Renglon.tsx cambió')
  return s
    .replace(a, "gap: enFicha ? 0 : 3, ...(enFicha ? { '@container (min-width: 480px)': { flexDirection: 'row', alignItems: 'center', gap: 2 } } : {}) }}>")
    .replace(b, "...(enFicha ? { ml: 6, '@container (min-width: 480px)': { ml: 0, flexWrap: 'nowrap' } } :")
}

function acomodo(s) {
  const uno = (a, b) => {
    if (s.split(a).length !== 2) throw new Error(`Ficha.tsx cambió: ${a.slice(0, 80)}`)
    s = s.replace(a, () => b)
  }
  const quitar = (desde, hasta) => {
    const i = s.indexOf(desde)
    const j = s.indexOf(hasta, i)
    if (i < 0 || j < 0) throw new Error(`Ficha.tsx cambió: ${desde}`)
    const t = s.slice(i, j)
    s = s.slice(0, i) + s.slice(j)
    return t
  }
  uno("gap: { xs: 4, md: 3 }, maxWidth: 1100 }", 'gap: { xs: 4, md: 3 } }')
  uno("{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' }, gap: 'inherit', alignItems: 'start' }", REJILLA)
  uno("<Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 'inherit', minWidth: 0 }}>", '<Box data-grupo="persona">')
  const fiscales = quitar('{!catalogo && f.datosFiscales.length > 0 && (', '      </Box>\n      </Box>\n      )}')
  s = s.replace('        <SeccionDocumentos ', () => `${fiscales}</Box><Box data-grupo="documentos"><SeccionDocumentos `)
  uno('        <Seccion id="sec-vehiculos"', '<Box data-grupo="vehiculos-tickets"><Seccion id="sec-vehiculos"')
  const k = s.indexOf('</Seccion>', s.indexOf('id="sec-tickets"')) + '</Seccion>'.length
  return `${s.slice(0, k)}</Box>${s.slice(k)}`
}

const servidor = await createServer({
  cacheDir: process.argv[2],
  server: { port: 5196, strictPort: true, fs: { strict: false }, watch: null },
  plugins: [{ name: 'acomodo-048', enforce: 'pre', transform: (s, id) => (id.replaceAll('\\', '/').endsWith('/rutas/titular/Ficha.tsx') ? acomodo(s.replaceAll('\r\n', '\n')) : id.replaceAll('\\', '/').endsWith('/rutas/documentos/Renglon.tsx') ? renglon(s) : null) }],
})
await servidor.listen()
console.log('listo')

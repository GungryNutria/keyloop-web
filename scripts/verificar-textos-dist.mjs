// Falla si dist/ contiene textos prohibidos (spec 003: AC-6, AC-UX-9, AC-UX-11).
// Uso: node scripts/verificar-textos-dist.mjs [carpeta]   (por omisión: dist)
//
// Cada comprobación se activa por variable de entorno (por omisión, apagadas):
//   VERIFICAR_KEYLOOP=true    "Keyloop" sin distinguir mayúsculas (activar tras mergear T-25)
//   VERIFICAR_PENDIENTE=true  "0000000000" y "Pendiente de activar" (activar tras mergear T-23)
// Ignora nombres internos que no cambian: paquete "keyloop-web", dominio keyloop[-dev].mejsoftware.com,
// clave de localStorage "keyloop.ultimaPrivada", campos de contrato "estadoKeyloop" y "totales.keyloop" y rutas "/api".
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const activa = (nombre) => process.env[nombre] === 'true'

const comprobaciones = [
  { variable: 'VERIFICAR_KEYLOOP', patron: /keyloop/i },
  { variable: 'VERIFICAR_PENDIENTE', patron: /0000000000|Pendiente de activar/ },
].filter((c) => activa(c.variable))

const raiz = process.argv[2] ?? 'dist'

function* archivos(carpeta) {
  for (const nombre of readdirSync(carpeta)) {
    const ruta = join(carpeta, nombre)
    if (statSync(ruta).isDirectory()) yield* archivos(ruta)
    else yield ruta
  }
}

if (comprobaciones.length === 0) {
  console.log('verificar-textos-dist: sin comprobaciones activas (VERIFICAR_KEYLOOP / VERIFICAR_PENDIENTE).')
  process.exit(0)
}

const hallazgos = []
for (const ruta of archivos(raiz)) {
  if (!/\.(html|js|css|json|svg|txt|webmanifest|map)$/i.test(ruta)) continue
  const texto = readFileSync(ruta, 'utf8').replace(/keyloop-web|keyloop(-dev)?\.mejsoftware\.com|keyloop\.ultimaPrivada|estadoKeyloop|totales.keyloop|\/api[\w/.-]*/gi, '')
  for (const { variable, patron } of comprobaciones) {
    const m = texto.match(patron)
    if (m) hallazgos.push(`${ruta}: "${m[0]}" (${variable})`)
  }
}

if (hallazgos.length > 0) {
  console.error('Textos prohibidos en dist/:\n' + hallazgos.join('\n'))
  process.exit(1)
}
console.log(`verificar-textos-dist: limpio (${comprobaciones.map((c) => c.variable).join(', ')}).`)

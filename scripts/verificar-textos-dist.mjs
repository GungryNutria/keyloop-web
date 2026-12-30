// Falla si dist/ contiene textos prohibidos (spec 003: AC-6, AC-UX-9, AC-UX-11).
// Uso: node scripts/verificar-textos-dist.mjs [carpeta]   (por omisión: dist)
//
// Cada comprobación se activa por variable de entorno (por omisión, apagadas):
//   VERIFICAR_KEYLOOP=true    "Keyloop" sin distinguir mayúsculas (activar tras mergear T-25)
//   VERIFICAR_PENDIENTE=true  "0000000000" y "Pendiente de activar" (activar tras mergear T-23)
//   VERIFICAR_ESTADOS=true    textos visibles con los estados de antes de la spec 017 (W-2): "Salen por SUSPENDER",
//                             "queda en AVISAR", "SIN PAGO", "(MOROSO)"… Los códigos del enum (OK, AVISAR, MOROSO, SUSPENDER,
//                             SIN_PAGO) siguen en el bundle porque la app los compara; por eso solo se buscan las frases.
//                             W-3 (D-8): la etiqueta " SACADO", "está SACADO", "pasa a SACADO" y las acciones Sacar/Reintegrar.
//                             El código "SACADO" sigue en Carga.tsx (cargas de antes de la D-8), sin espacio delante.
//                             Solo Moroso (decisión del Chief, 2026-12-18): "Fuera del panel" y "Nace suspendido". La spec 019
//                             trae de vuelta "Suspendido" (suspensión aprobada por un supervisor) y "TAGs suspendidos" (filtro
//                             del Buscador): ya no se buscan. "Por vencer" (spec 019: AVISAR se dice "Al corriente") sí;
//                             "Por pagar" no, porque es el nombre del reporte en pausa.
//   VERIFICAR_EJEMPLO=true    datos de contacto de ejemplo que vería el residente: "ejemplo.com" y "0000 0000" (spec 025).
// Ignora nombres internos que no cambian: paquete "keyloop-web", dominio keyloop[-dev].mejsoftware.com,
// clave de localStorage "keyloop.ultimaPrivada", campos de contrato "estadoKeyloop" y "totales.keyloop" y rutas "/api".
// Y dos cosas de pdf.js que llevan diez ceros y no son el teléfono de relleno: los números hexadecimales (0x20000000000000) y la primera
// línea de la tabla de un PDF (`0000000000 ${Math.min(x.gen+1,65535)…} f`). Se quitan solo con esa forma exacta: en el mismo archivo, un
// "0000000000" suelto sigue fallando.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const activa = (nombre) => process.env[nombre] === 'true'

const comprobaciones = [
  { variable: 'VERIFICAR_KEYLOOP', patron: /keyloop/i },
  { variable: 'VERIFICAR_PENDIENTE', patron: /0000000000|Pendiente de activar/ },
  { variable: 'VERIFICAR_ESTADOS', patron: /Salen por (SUSPENDER|SACADO|CANCELADO)|(queda|quedan|está) en (AVISAR|MOROSO|SUSPENDER)|SIN PAGO|\(MOROSO\)|está CANCELADO|está SACADO|pasa a SACADO| SACADO"|(Sacar|Reintegrar) el TAG|Fuera del panel|Nace suspendido|Por vencer/ },
  { variable: 'VERIFICAR_EJEMPLO', patron: /ejemplo\.com|0000 0000/ },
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
  console.log('verificar-textos-dist: sin comprobaciones activas (VERIFICAR_KEYLOOP / VERIFICAR_PENDIENTE / VERIFICAR_ESTADOS / VERIFICAR_EJEMPLO).')
  process.exit(0)
}

const hallazgos = []
for (const ruta of archivos(raiz)) {
  if (!/\.(html|js|css|json|svg|txt|webmanifest|map)$/i.test(ruta)) continue
  const texto = readFileSync(ruta, 'utf8').replace(/keyloop-web|keyloop(-dev)?\.mejsoftware\.com|keyloop\.ultimaPrivada|estadoKeyloop|totales.keyloop|\/api[\w/.-]*|\b0x[\da-f]+\b|0{10} (?=\$\{Math\.min\(\w+\.gen\+1,65535\))/gi, '')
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

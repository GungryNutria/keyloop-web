// Paridad del aviso de privacidad entre repos (spec 023): la versión y el sha256 de `AVISO_PRIVACIDAD_VIGENTE` de keyloop-api
// (`src/core/aviso-privacidad.ts`) deben ser los de la vigente del manifiesto web (`versiones.ts`). Si divergen, todo residente
// recibe 409 AVISO_DESACTUALIZADO al aceptar.
// Uso: [RAMA_API=<rama>] node scripts/verificar-aviso-api.mjs <aviso-privacidad.ts de la API> [versiones.ts de la web]
//   RAMA_API: rama de keyloop-api de la que salió el archivo (en CI, la base del PR o la rama del push).
//
// Regla del release coordinado ("la api primero"):
//   - API = vigente web, mismo hash ............ pasa.
//   - API = vigente web, otro hash ............. falla (se editó un texto publicado o se copió mal el hash).
//   - API más nueva que la vigente web .......... con RAMA_API=main falla (producción: todos reciben 409 al aceptar); en otra
//                                                 rama pasa con warning (release en curso, la web todavía no agrega esa versión).
//   - API más vieja que la vigente web .......... falla: la web publicaría un aviso que la API rechaza; mergea antes la API.
import { readFileSync } from 'node:fs'

const [archivoApi, archivoWeb = 'src/residente/aviso-privacidad/versiones.ts'] = process.argv.slice(2)
if (!archivoApi) {
  console.error('Uso: node scripts/verificar-aviso-api.mjs <aviso-privacidad.ts de keyloop-api> [versiones.ts]')
  process.exit(2)
}

const fallar = (mensaje) => {
  console.error(`::error::Aviso de privacidad: ${mensaje}`)
  process.exit(1)
}

const bloque = /AVISO_PRIVACIDAD_VIGENTE[^=]*=\s*\{([^}]*)\}/.exec(readFileSync(archivoApi, 'utf8'))?.[1] ?? ''
const api = {
  version: /version:\s*'([^']+)'/.exec(bloque)?.[1],
  sha256: /sha256:\s*'([^']+)'/.exec(bloque)?.[1],
}
if (!api.version || !api.sha256) fallar(`no se encontró la versión y el sha256 de AVISO_PRIVACIDAD_VIGENTE en ${archivoApi} (¿cambió su forma?).`)

const web = [...readFileSync(archivoWeb, 'utf8').matchAll(/\{\s*version:\s*'([^']+)'[^}]*sha256:\s*'([^']+)'/g)].map(([, version, sha256]) => ({ version, sha256 }))
if (web.length === 0) fallar(`no se encontraron versiones en ${archivoWeb}.`)
const vigente = web[web.length - 1]

// `AAAA-MM-DD` con sufijo `-n` opcional: se compara la fecha y luego n (para que `-10` vaya después de `-2`).
const clave = (v) => {
  const [, fecha, n] = /^([0-9]{4}-[0-9]{2}-[0-9]{2})(?:-([0-9]+))?$/.exec(v) ?? []
  if (!fecha) fallar(`versión con formato inválido: '${v}'.`)
  return [fecha, Number(n ?? 0)]
}
const comparar = (a, b) => {
  const [fa, na] = clave(a)
  const [fb, nb] = clave(b)
  return fa === fb ? na - nb : fa < fb ? -1 : 1
}

const orden = comparar(api.version, vigente.version)
if (orden === 0) {
  if (api.sha256 !== vigente.sha256) {
    fallar(`la versión ${api.version} tiene otro sha256 en keyloop-api (${api.sha256}) que en versiones.ts (${vigente.sha256}). ` +
      'Un aviso publicado no se edita: si el texto cambió, es una versión nueva en ambos repos.')
  }
  console.log(`Aviso de privacidad: keyloop-api y la web publican la ${api.version} con el mismo sha256.`)
} else if (orden > 0) {
  const detalle = `keyloop-api ya publica la ${api.version} y la web todavía la ${vigente.version}: agrega versiones/${api.version}.md ` +
    'y su línea en versiones.ts'
  if (process.env.RAMA_API === 'main') fallar(`${detalle}. En main es producción: el residente recibe 409 al aceptar hasta que la web la publique.`)
  console.log(`::warning::Aviso de privacidad: release coordinado en curso. ${detalle} antes de desplegar la web (mientras tanto, 409 al aceptar).`)
} else {
  fallar(`la web publica la ${vigente.version} pero keyloop-api sigue en la ${api.version}. La api va primero: mergea antes el cambio de ` +
    '`AVISO_PRIVACIDAD_VIGENTE` en keyloop-api (misma rama base) y vuelve a correr este check.')
}

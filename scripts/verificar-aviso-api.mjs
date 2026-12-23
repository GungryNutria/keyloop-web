// Paridad del aviso de privacidad entre repos (spec 023): la versión y el sha256 de `AVISO_PRIVACIDAD_VIGENTE` de keyloop-api
// (`src/core/aviso-privacidad.ts`) deben ser los de la vigente del manifiesto web (`versiones.ts`). Si divergen, todo residente
// recibe 409 AVISO_DESACTUALIZADO al aceptar.
// Uso: [RAMA_API=<rama>] [DOCUMENTO=terminos] node scripts/verificar-aviso-api.mjs <archivo de la API> [versiones.ts de la web]
//   RAMA_API: rama de keyloop-api de la que salió el archivo (en CI, la base del PR o la rama del push).
//   DOCUMENTO=terminos (spec 025, T-8): lo mismo para los términos y condiciones del portal, `TERMINOS_VIGENTES` de keyloop-api
//   (`src/core/terminos.ts`) contra `src/residente/terminos/versiones.ts` (409 TERMINOS_DESACTUALIZADOS al registrarse o aceptar).
//
// Regla del release coordinado ("la api primero"):
//   - API = vigente web, mismo hash ............ pasa.
//   - API = vigente web, otro hash ............. falla (se editó un texto publicado o se copió mal el hash).
//   - API más nueva que la vigente web .......... con RAMA_API=main falla (producción: todos reciben 409 al aceptar); en otra
//                                                 rama pasa con warning (release en curso, la web todavía no agrega esa versión).
//   - API más vieja que la vigente web .......... falla: la web publicaría un aviso que la API rechaza; mergea antes la API.
//   - misma versión, distinto `borrador` ........ falla (la web lo mostraría como definitivo y la API no, o al revés).
//   - vigente en borrador (API o web) ........... con RAMA_API=main falla: un borrador no se publica en producción.
import { readFileSync } from 'node:fs'

const DOC = process.env.DOCUMENTO === 'terminos'
  ? { nombre: 'Términos y condiciones', constante: 'TERMINOS_VIGENTES', web: 'src/residente/terminos/versiones.ts' }
  : { nombre: 'Aviso de privacidad', constante: 'AVISO_PRIVACIDAD_VIGENTE', web: 'src/residente/aviso-privacidad/versiones.ts' }

const [archivoApi, archivoWeb = DOC.web] = process.argv.slice(2)
if (!archivoApi) {
  console.error('Uso: [DOCUMENTO=terminos] node scripts/verificar-aviso-api.mjs <aviso-privacidad.ts o terminos.ts de keyloop-api> [versiones.ts]')
  process.exit(2)
}

const fallar = (mensaje) => {
  console.error(`::error::${DOC.nombre}: ${mensaje}`)
  process.exit(1)
}

const fuenteApi = readFileSync(archivoApi, 'utf8')
const bloque = new RegExp(`${DOC.constante}[^=]*=\\s*\\{([^}]*)\\}`).exec(fuenteApi)?.[1] ?? ''
// La versión puede venir de otra constante del mismo archivo (`version: VERSION_TERMINOS_PROVISIONAL` en `core/terminos.ts`).
const constanteDeVersion = /version:\s*([A-Z_][A-Z0-9_]*)\s*,/.exec(bloque)?.[1]
const api = {
  version: /version:\s*'([^']+)'/.exec(bloque)?.[1] ??
    (constanteDeVersion ? new RegExp(`const ${constanteDeVersion}[^=]*=\\s*'([^']+)'`).exec(fuenteApi)?.[1] : undefined),
  sha256: /sha256:\s*'([^']+)'/.exec(bloque)?.[1],
  borrador: /borrador:\s*(true|false)/.exec(bloque)?.[1],
}
if (!api.version || !api.sha256 || !api.borrador) fallar(`no se encontró la versión, el sha256 y \`borrador\` de ${DOC.constante} en ${archivoApi} (¿cambió su forma?).`)

const web = [...readFileSync(archivoWeb, 'utf8').matchAll(/\{\s*version:\s*'([^']+)'[^}]*sha256:\s*'([^']+)'[^}]*/g)]
  .map(([entrada, version, sha256]) => ({ version, sha256, borrador: /borrador:\s*(true|false)/.exec(entrada)?.[1] }))
if (web.length === 0) fallar(`no se encontraron versiones en ${archivoWeb}.`)
const vigente = web[web.length - 1]
if (!vigente.borrador) fallar(`la versión ${vigente.version} de ${archivoWeb} no dice si es \`borrador\`.`)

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

if (process.env.RAMA_API === 'main') {
  for (const [donde, d] of [['keyloop-api', api], ['la web', vigente]]) {
    if (d.borrador === 'true') fallar(`la ${d.version} de ${donde} es un borrador y main es producción. Publica el texto definitivo como versión nueva (\`borrador: false\`) en ambos repos.`)
  }
}

const orden = comparar(api.version, vigente.version)
if (orden === 0) {
  if (api.sha256 !== vigente.sha256) {
    fallar(`la versión ${api.version} tiene otro sha256 en keyloop-api (${api.sha256}) que en versiones.ts (${vigente.sha256}). ` +
      'Un documento publicado no se edita: si el texto cambió, es una versión nueva en ambos repos.')
  }
  if (api.borrador !== vigente.borrador) {
    fallar(`la versión ${api.version} tiene \`borrador\` ${api.borrador} en keyloop-api y ${vigente.borrador} en versiones.ts: deben ser iguales.`)
  }
  console.log(`${DOC.nombre}: keyloop-api y la web publican la ${api.version} con el mismo sha256${api.borrador === 'true' ? ' (borrador)' : ''}.`)
} else if (orden > 0) {
  const detalle = `keyloop-api ya publica la ${api.version} y la web todavía la ${vigente.version}: agrega versiones/${api.version}.md ` +
    'y su línea en versiones.ts'
  if (process.env.RAMA_API === 'main') fallar(`${detalle}. En main es producción: el residente recibe 409 al aceptar hasta que la web la publique.`)
  console.log(`::warning::${DOC.nombre}: release coordinado en curso. ${detalle} antes de desplegar la web (mientras tanto, 409 al aceptar).`)
} else {
  fallar(`la web publica la ${vigente.version} pero keyloop-api sigue en la ${api.version}. La api va primero: mergea antes el cambio de ` +
    `\`${DOC.constante}\` en keyloop-api (misma rama base) y vuelve a correr este check.`)
}

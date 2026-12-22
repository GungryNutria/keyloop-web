// Paridad de los términos y la política de reembolsos del pago en línea entre repos (spec 020 F2, T-2b; mismo patrón que
// verificar-aviso-api.mjs de la 023): la versión y el sha256 de `TERMINOS_PAGO_VIGENTES` de keyloop-api (`src/core/terminos-pago.ts`)
// deben ser los de `TERMINOS_PAGO_VIGENTES` de la web (`src/residente/pagos/legal/terminos.ts`). Si divergen, todo residente recibe 409
// TERMINOS_DESACTUALIZADOS al pagar en línea (o la API guarda como evidencia un hash que no es el del texto que se mostró).
// Uso: [RAMA_API=<rama>] node scripts/verificar-terminos-api.mjs <terminos-pago.ts de la API> [terminos.ts de la web]
//
// Regla del release coordinado ("la api primero"), igual que el aviso:
//   - misma versión y mismo hash .......... pasa.
//   - misma versión y otro hash ........... falla (se editó el texto sin versión nueva o se copió mal el hash).
//   - API más nueva que la web ............ con RAMA_API=main falla (producción: 409 al pagar); en otra rama pasa con warning.
//   - API más vieja que la web ............ falla: mergea antes la API.
import { readFileSync } from 'node:fs'

const [archivoApi, archivoWeb = 'src/residente/pagos/legal/terminos.ts'] = process.argv.slice(2)
if (!archivoApi) {
  console.error('Uso: node scripts/verificar-terminos-api.mjs <terminos-pago.ts de keyloop-api> [terminos.ts]')
  process.exit(2)
}

const fallar = (mensaje) => {
  console.error(`::error::Términos del pago en línea: ${mensaje}`)
  process.exit(1)
}

function leer(archivo, constante) {
  const bloque = new RegExp(`${constante}[^=]*=\\s*\\{([^}]*)\\}`).exec(readFileSync(archivo, 'utf8'))?.[1] ?? ''
  const v = { version: /version:\s*'([^']+)'/.exec(bloque)?.[1], sha256: /sha256:\s*'([^']+)'/.exec(bloque)?.[1] }
  if (!v.version || !v.sha256) fallar(`no se encontró la versión y el sha256 de ${constante} en ${archivo} (¿cambió su forma?).`)
  return v
}

const api = leer(archivoApi, 'TERMINOS_PAGO_VIGENTES')
const web = leer(archivoWeb, 'TERMINOS_PAGO_VIGENTES')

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

const orden = comparar(api.version, web.version)
if (orden === 0) {
  if (api.sha256 !== web.sha256) {
    fallar(`la versión ${api.version} tiene otro sha256 en keyloop-api (${api.sha256}) que en la web (${web.sha256}). ` +
      'Si terminos.md o reembolsos.md cambiaron, es una versión nueva en ambos repos.')
  }
  console.log(`Términos del pago en línea: keyloop-api y la web publican la ${api.version} con el mismo sha256.`)
} else if (orden > 0) {
  const detalle = `keyloop-api ya publica la ${api.version} y la web todavía la ${web.version}: actualiza terminos.md/reembolsos.md y terminos.ts`
  if (process.env.RAMA_API === 'main') fallar(`${detalle}. En main es producción: el residente recibe 409 al pagar hasta que la web la publique.`)
  console.log(`::warning::Términos del pago en línea: release coordinado en curso. ${detalle} antes de desplegar la web.`)
} else {
  fallar(`la web publica la ${web.version} pero keyloop-api sigue en la ${api.version}. La api va primero: mergea antes el cambio de ` +
    '`TERMINOS_PAGO_VIGENTES` en keyloop-api (misma rama base) y vuelve a correr este check.')
}

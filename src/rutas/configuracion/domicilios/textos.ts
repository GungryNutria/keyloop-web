import type { components } from '../../../api/tipos'
import { formatoNumero } from '../../../lib/formato'

// Textos de Configuración › Domicilios (spec 058, E4): conteos, avisos y lo que dice cada paso de mover.

export type Vista = components['schemas']['VistaPreviaMoverDto']
export type Coincidencia = Vista['coincidencias'][number]
export type Repetido = Vista['repetidos'][number]
export type LadoRepetido = Repetido['origen']
export interface Vacios { calles: number; edificios: number; domicilios: number }
export interface Ocupacion { residentes: number; tags: number; altasEnEspera: number }

export const contar = (n: number, uno: string, varios = `${uno}s`) => `${formatoNumero(n)} ${n === 1 ? uno : varios}`
export const residentes = (n: number) => contar(n, 'residente')
export const domicilios = (n: number) => contar(n, 'domicilio')
/** «Torre 1», «Torre 1 y Torre 2», «Torre 1, Torre 2 y Torre 3». */
export const enLista = (x: readonly string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} y ${x[x.length - 1]}`)

/** «2 calles, 3 edificios y 29 departamentos vacíos»; vacío si no tiene nada adentro. */
export function loDeAdentro(v: Vacios, casa: string): string {
  return enLista([
    ...(v.calles ? [contar(v.calles, 'calle')] : []),
    ...(v.edificios ? [contar(v.edificios, 'edificio')] : []),
    ...(v.domicilios ? [`${contar(v.domicilios, casa)} ${casa === 'casa' ? 'vacía' : 'vacío'}${v.domicilios === 1 ? '' : 's'}`] : []),
  ])
}

/** Lo que impide dar de baja: «1 residente», o «2 TAGs sin cancelar» si ya no vive nadie. */
export const quienOcupa = (o: Ocupacion): string => (o.residentes > 0 ? residentes(o.residentes) : enLista([
  ...(o.tags ? [`${contar(o.tags, 'TAG')} sin cancelar`] : []),
  ...(o.altasEnEspera ? [`${contar(o.altasEnEspera, 'alta', 'altas')} o pre-registro en espera`] : []),
]))

const PREFIJO = /^(departamento|depto|dpto|casa|interior|int|numero|número|num|no)\b/i
/** «Departamento 103», «Casa 12». Una casa suelta no tiene edificio en su domicilio («Farol»). */
export function comoSeLlama({ interior, domicilio }: Pick<LadoRepetido, 'interior' | 'domicilio'>): string {
  const x = interior.trim()
  return PREFIJO.test(x) ? x.charAt(0).toUpperCase() + x.slice(1) : `${domicilio.includes(', ') ? 'Departamento' : 'Casa'} ${x}`
}

/** Cómo decir cada lado de un repetido: «Torre 4»; con su calle si los dos se llaman igual; y si hasta la calle es igual, por lo que le pasa. */
export function lados({ origen, destino }: Repetido): { origen: string; destino: string } {
  const corto = (x: LadoRepetido) => x.domicilio.split(', ')[0]!
  if (corto(origen) !== corto(destino)) return { origen: `el de ${corto(origen)}`, destino: `el de ${corto(destino)}` }
  if (origen.domicilio !== destino.domicilio) return { origen: `el de ${origen.domicilio}`, destino: `el de ${destino.domicilio}` }
  return { origen: 'el que se mueve', destino: 'el que ya está' }
}

/** Cuál se puede dar de baja: el vacío; si los dos lo están, el que se mueve. Si solo comparten la clave no son el mismo, y no se ofrece ninguno. */
export function cualSobra(r: Repetido): 'origen' | 'destino' | null {
  if (!r.mismoDomicilio) return null
  return !r.origen.ocupada ? 'origen' : !r.destino.ocupada ? 'destino' : null
}

export const quienVive = (l: LadoRepetido): string => (l.residentes > 0 ? residentes(l.residentes) : l.ocupada ? 'sin residentes, con un TAG o un alta sin cancelar' : 'vacío')

export function queHacer(r: Repetido): string {
  if (!r.mismoDomicilio) return `No son el mismo domicilio, pero los dos quedarían con la clave ${r.clave}. Corrige el número del que se mueve.`
  if (!r.origen.ocupada && !r.destino.ocupada) return 'Los dos están vacíos. Da de baja el que se mueve.'
  const sobra = cualSobra(r)
  if (sobra) {
    const queda = r[sobra === 'origen' ? 'destino' : 'origen']
    if (queda.residentes === 0) return 'Da de baja el vacío. El otro se queda.'
    return `Da de baja el vacío. ${queda.residentes === 1 ? 'El residente se queda' : 'Los residentes se quedan'} con su ${queda.interior}.`
  }
  if (r.origen.residentes > 0 && r.destino.residentes > 0) return 'Viven en los dos. Cambia a unos de domicilio en su ficha y da de baja el que quede vacío.'
  return 'En uno ya no vive nadie, pero le queda un TAG o un alta sin cancelar. Cancélalo y da de baja ese.'
}

const MISMO_LUGAR = { calle: 'las dos calles', edificio: 'los dos edificios' } as const
/** Dónde están los repetidos: «los dos edificios», si el movimiento junta dos; si no, «los dos lados». */
export function losDos(v: Vista): string {
  const m = v.movimientos.length === 1 ? v.movimientos[0]! : null
  return m && m.origen.nivel === m.destino.nivel ? MISMO_LUGAR[m.origen.nivel as 'calle' | 'edificio'] : 'los dos lados'
}

/** «Se movieron 203 domicilios. Farol se dio de baja.» */
export const yaSeMovio = (n: number, baja: string | null, destino: string | null) =>
  `${n === 1 ? 'Se movió' : 'Se movieron'} ${domicilios(n)}${destino ? ` a ${destino}` : ''}.${baja ? ` ${baja} se dio de baja.` : ''}`

/** «Dentro del fraccionamiento» distinto en los dos: gana el del destino. Un renglón por respuesta. */
export function dentroQueda(lista: Vista['dentroDistinto']): string[] {
  return [true, false].flatMap((queda) => {
    const x = lista.filter((d) => d.queda === queda)
    if (!x.length) return []
    const quienes = x.length > 5 ? contar(x.length, 'edificio') : enLista(x.map((d) => d.nombre))
    return [`«Dentro del fraccionamiento»: ${quienes} ${x.length === 1 ? 'queda' : 'quedan'} como en el destino: ${queda ? 'Sí' : 'No'}.`]
  })
}

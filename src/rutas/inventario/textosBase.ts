import type { components } from '../../api/tipos'
import { miles, type Bloque } from './textos'

// Spec 049 (docs/diseno/049/spec): crear el inventario base. Sin React. Qué falta y qué se genera lo decide la API.

export type VistaBase = components['schemas']['VistaPreviaBaseDto']

export const TOPE_SIGUIENTES = 10_000
const ULTIMO_NUMERO = 99_999_999
export const NO_CABEN = 'Con ese número no caben tantos TAGs.'

export interface ErroresDeBase { cuantos?: string; desde?: string }
/** `vacio`: sin TAGs no hay de dónde sugerir el número. Con 0 por generar no hace falta. */
export function erroresDeBase(cuantos: string, desde: string, vacio: boolean): ErroresDeBase {
  const n = Number(cuantos)
  const e: ErroresDeBase = {}
  if (cuantos === '') e.cuantos = 'Escribe cuántos son.'
  else if (n > TOPE_SIGUIENTES) e.cuantos = 'De 0 a 10,000.'
  if (cuantos !== '' && n === 0 && !vacio) return e
  if (desde.length !== 8) e.desde = desde ? 'Faltan dígitos: un TAG tiene 8.' : 'Escribe el primer número.'
  else if (!e.cuantos && Number(desde) + n - 1 > ULTIMO_NUMERO) e.desde = NO_CABEN
  return e
}

export const faltanEntreEllos = (v: VistaBase): string => (v.registrados === 0 ? 'Sin TAGs no hay huecos que rellenar.' : v.rellenados > 0 ? 'Se rellenan los huecos de hasta 100 números.' : 'No hay huecos que rellenar.')

/** Los nuevos del tramo; los que ya estaban no cuentan. */
export function seGeneran(v: VistaBase): { n: number; texto: string | null } {
  const n = v.nuevos - v.rellenados
  if (v.primero === null || v.ultimo === null) return { n, texto: null }
  if (v.yaRegistrados === v.siguientes) return { n, texto: 'Esos números ya están en el inventario.' }
  const ya = v.yaRegistrados === 0 ? '' : v.yaRegistrados === 1 ? ' 1 ya estaba y no cambia.' : ` ${miles(v.yaRegistrados)} ya estaban y no cambian.`
  return { n, texto: `Del ${v.primero} al ${v.ultimo}.${ya}` }
}

export const enOtraPrivada = (n: number): string | null => (n === 0 ? null : n === 1 ? '1 ya está en otra privada y no se crea.' : `${miles(n)} ya están en otra privada y no se crean.`)

export function textoDeResultado({ agregados, rellenados }: Pick<Bloque, 'agregados' | 'rellenados'>, { primero, ultimo }: Pick<VistaBase, 'primero' | 'ultimo'>): string {
  const generados = agregados - rellenados
  if (generados === 0) return rellenados === 1 ? 'El que faltaba.' : `Los ${miles(rellenados)} que faltaban.`
  if (rellenados === 0) return `Del ${primero} al ${ultimo}.`
  return `${miles(rellenados)} que ${rellenados === 1 ? 'faltaba' : 'faltaban'} y ${miles(generados)} del ${primero} al ${ultimo}.`
}

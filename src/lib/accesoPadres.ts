import type { components } from '../api/tipos'
import { formatoFechaHora } from './formato'

// Spec 028: acceso de padres de familia. Lógica pura, sin React. En la API `suspendido: true` es el acceso cerrado; en pantalla el
// interruptor es el **acceso**: encendido = «Abierto» = `suspendido: false`.

export type AccesoPadres = components['schemas']['AccesoPadresDto']

/** `puesto` de un escolar (los valores que acepta la API) y cómo se lee. */
export const RELACIONES = [['padre de familia', 'Padre de familia'], ['docente', 'Personal escolar']] as const
export type Puesto = (typeof RELACIONES)[number][0]

/** La relación con la escuela como se lee; `null` si falta el dato. */
export const textoDeRelacion = (puesto: string | null | undefined): string | null =>
  puesto ? RELACIONES.find(([v]) => v === puesto)?.[1] ?? puesto : null

/** La regla S2: todo escolar que no sea personal cuenta como padre, también sin el dato. */
export const esPadreDeFamilia = (t: { tipo: string; puesto?: string | null }): boolean => t.tipo === 'escolar' && t.puesto !== 'docente'

/** El interruptor muestra el acceso, no la suspensión. */
export const accesoAbierto = (a: Pick<AccesoPadres, 'suspendido'>): boolean => !a.suspendido

/** Lo que sustituye a «entra en la siguiente carga» para un padre con el acceso suspendido. */
export const ENTRA_AL_REABRIR = 'entra al reabrir el acceso de padres'

const contar = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** «Desde cuándo y quién» del panel (frames 01, 02 y 18). */
export function desdeCuando(a: AccesoPadres, zona: string): { estado: string; quien: string | null } {
  const estado = accesoAbierto(a) ? 'Abierto' : 'Suspendido'
  if (!a.cambiadoEn) return { estado, quien: a.suspendido ? null : 'Nunca se ha suspendido.' }
  return {
    estado: `${estado} desde el ${formatoFechaHora(a.cambiadoEn, zona)}`,
    quien: a.cambiadoPor?.nombre ? `Lo ${a.suspendido ? 'suspendió' : 'reabrió'} ${a.cambiadoPor.nombre}.` : null,
  }
}

export interface TextosAfecta { padres: string; tags: string; sinDato: string | null }

/** «Afecta a»: el renglón de los que no tienen el dato se oculta si son 0. */
export function textosAfecta(a: NonNullable<AccesoPadres['afecta']>): TextosAfecta {
  return {
    padres: contar(a.titulares, 'padre de familia', 'padres de familia'),
    tags: contar(a.tags, 'TAG', 'TAGs'),
    sinDato: a.sinPuesto > 0
      ? `${a.sinPuesto} ${a.sinPuesto === 1 ? 'no tiene el dato de padre o personal y cuenta como padre' : 'no tienen el dato de padre o personal y cuentan como padres'}.`
      : null,
  }
}

/** Nombre derivado del ciclo: «2026-2027», o «2027» si inicia y termina el mismo año. */
export function nombreDelCiclo(inicio: string, fin: string): string {
  const [a, b] = [inicio.slice(0, 4), fin.slice(0, 4)]
  return a === b ? a : `${a}-${b}`
}

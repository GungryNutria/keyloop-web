import { ErrorDeApi } from '../../api/errores'

// Textos de "Mover unidades" (SPEC 009, R-5; docs/diseno/009/spec/01-calles-mover-unidades.md).

export const unidadesTexto = (n: number) => `${n} ${n === 1 ? 'unidad' : 'unidades'}`

export const introMover = (n: number, origen: string) =>
  n === 1
    ? `La única unidad de ${origen} pasa a otra calle. Conserva sus titulares, TAGs, pagos y tickets; solo cambia su clave.`
    : `Las ${n} unidades de ${origen} pasan a otra calle. Conservan sus titulares, TAGs, pagos y tickets; solo cambia su clave.`

export function resumenMover(n: number, origen: string, destino: string | null, darDeBaja: boolean): string {
  if (!destino) return n === 1 ? 'Elige la calle a la que pasa la unidad.' : `Elige la calle a la que pasan las ${n} unidades.`
  const base = `${n === 1 ? 'Se moverá' : 'Se moverán'} ${unidadesTexto(n)} de ${origen} a ${destino}`
  return darDeBaja ? `${base} y se eliminará la calle ${origen}.` : `${base}.`
}

export const textoBotonMover = (n: number) => `Mover ${unidadesTexto(n)}`

export function avisoMovidas(n: number, origen: string, destino: { nombre: string; claveCorta: string }, enBaja: boolean): string {
  const base = `${unidadesTexto(n)} ${n === 1 ? 'movida' : 'movidas'} a ${destino.nombre}.`
  return enBaja ? `${base} Calle ${origen} eliminada.` : `${base} Ahora sus claves empiezan con ${destino.claveCorta}-.`
}

export interface Conflicto {
  unidadId: string
  clave: string
  claveDestino: string
}

/** `detalles.conflictos` del 409 UNIDADES_EN_CONFLICTO (puede venir vacío, D-1); `undefined` si el error es otro. */
export function conflictosDe(error: unknown): Conflicto[] | undefined {
  if (!(error instanceof ErrorDeApi) || error.error.codigo !== 'UNIDADES_EN_CONFLICTO') return undefined
  const lista = error.error.detalles?.conflictos
  return Array.isArray(lista) ? (lista as Conflicto[]) : []
}

export const tituloConflicto = (k: number, destino: string) =>
  k === 1
    ? `No se movió nada: 1 unidad choca con una clave que ya existe en ${destino}.`
    : `No se movió nada: ${k} unidades chocan con claves que ya existen en ${destino}.`

export const MAX_CONFLICTOS = 8

/** Las primeras 8 claves que chocan y, si hay más, la línea "y K−8 más.". */
export function lineasConflicto(conflictos: Conflicto[]): { visibles: Conflicto[]; mas: string | null } {
  const resto = conflictos.length - MAX_CONFLICTOS
  return { visibles: conflictos.slice(0, MAX_CONFLICTOS), mas: resto > 0 ? `y ${resto} más.` : null }
}

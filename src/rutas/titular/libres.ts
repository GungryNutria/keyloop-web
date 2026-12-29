import { api } from '../../api/cliente'
import { exigir } from '../../sesion/sesion'

/** Cuántos libres se muestran de una vez en la lupa; con más, se pide afinar. */
export const LIBRES_A_LA_VISTA = 20
/** El tope de `limite` de `GET /tags/libres`. */
const TOPE = 50

/**
 * Los TAGs libres que empiezan con `q`, sin los `excluir` (ya están en otros renglones del cobro). Se piden de más para que, al quitar los
 * excluidos, sigan siendo `LIBRES_A_LA_VISTA`. `hayMas`: coinciden más de los que se muestran.
 */
export async function leerLibres(q: string, excluir: string[]): Promise<{ numeros: string[]; hayMas: boolean }> {
  const limite = Math.min(TOPE, LIBRES_A_LA_VISTA + excluir.length)
  const r = await exigir(api.GET('/api/v1/tags/libres', { params: { query: { ...(q ? { q } : {}), limite } } }))
  return deLaRespuesta(r, excluir)
}

export function deLaRespuesta(r: { items: { numero: string }[]; total: number }, excluir: string[]): { numeros: string[]; hayMas: boolean } {
  const quedan = r.items.map((t) => t.numero).filter((n) => !excluir.includes(n))
  const numeros = quedan.slice(0, LIBRES_A_LA_VISTA)
  // Los excluidos que vinieron cuentan en `total`, pero no se ofrecen.
  const excluidosQueVinieron = r.items.length - quedan.length
  return { numeros, hayMas: r.total - excluidosQueVinieron > numeros.length }
}

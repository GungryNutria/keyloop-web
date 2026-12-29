import type { MetodoPago } from '../configuracion/datos'

// Cada promo acepta solo los métodos de caja que marcó el administrador (Configuración › Promos). La cuenta la hace la API con el
// método del borrador; aquí se elige con qué método calcular antes de que la cajera elija y se dice por qué una promo no aplica.

/** Una promo para la caja: si aplica hoy y con qué métodos. `metodos: null` = una API anterior que no los manda: aplica con todos. */
export interface PromoDeCaja {
  vigente: boolean
  metodos: readonly MetodoPago[] | null
}

export const aceptaMetodo = (p: PromoDeCaja, metodo: MetodoPago): boolean => p.metodos === null || p.metodos.includes(metodo)

/**
 * Con qué método se calcula la vista previa mientras no hay uno elegido: para que se vea la promo como hoy, el de omisión si lo aceptan
 * las promos vigentes; si no, el primero de la caja que las acepte todas; si ninguno, el de omisión. Al elegir se recalcula.
 */
export function metodoParaCalcular(porOmision: MetodoPago, activos: readonly MetodoPago[], promos: readonly PromoDeCaja[]): MetodoPago {
  const vigentes = promos.filter((p) => p.vigente)
  const sirve = (m: MetodoPago) => vigentes.every((p) => aceptaMetodo(p, m))
  if (sirve(porOmision)) return porOmision
  return activos.find(sirve) ?? porOmision
}

const NOMBRE: Record<MetodoPago, string> = { efectivo: 'efectivo', tarjeta: 'tarjeta', transferencia: 'transferencia' }

/**
 * «El mes de regalo no aplica con tarjeta.»: las promos vigentes que el ticket llevaría y que no aceptan el método elegido. `null` sin
 * método elegido o si no hay ninguna. `nombre` va en minúscula («el mes de regalo»).
 */
export function avisoDePromos(metodo: MetodoPago | null, promos: { nombre: string; promo: PromoDeCaja; enElTicket: boolean }[]): string | null {
  if (!metodo) return null
  const fuera = promos.filter((p) => p.enElTicket && p.promo.vigente && !aceptaMetodo(p.promo, metodo)).map((p) => p.nombre)
  if (fuera.length === 0) return null
  const texto = `${fuera.join(' y ')} no ${fuera.length === 1 ? 'aplica' : 'aplican'} con ${NOMBRE[metodo]}.`
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

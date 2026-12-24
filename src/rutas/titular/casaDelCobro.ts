import type { components } from '../../api/tipos'
import { casaDebe } from '../../lib/casa'
import { sumarMeses } from '../../lib/meses'
import type { CasaDelCobro } from './CuotaCasaCobro'
import type { Propuesta } from './datos'

type UnidadFicha = components['schemas']['UnidadFichaDto']

/** Spec 008: la casa desde la propuesta (`cuotaCasa`). `soloSiDebe`: el ticket nació para vender o reponer un TAG; si la casa está al
 * corriente no se cobra cuota por omisión (D-9); desde "Cobrar" se propone como un TAG (al menos 1 mes, REQ-60). */
export function casaDePropuesta(c: NonNullable<Propuesta['cuotaCasa']>, soloSiDebe: boolean): CasaDelCobro {
  return {
    clave: c.clave, pagadoHasta: c.pagadoHasta, estadoActual: c.estadoActual, suspensionActual: c.suspensionActual, desdeMes: c.desdeMes,
    meses: soloSiDebe && !casaDebe(c.estadoActual) ? 0 : c.meses, precioUnitarioCentavos: c.precioUnitarioCentavos, tagsCubiertos: c.tagsCubiertos,
    reanuda: c.reanuda ?? null,
  }
}

/** Spec 008: alta de un residente nuevo en una privada por casa (aún no hay titular ni propuesta): la casa sale de su unidad. */
export function casaDeUnidad(u: UnidadFicha, hoy: string, precio: number): CasaDelCobro | undefined {
  const c = u.casa
  if (!c) return undefined
  return {
    clave: c.clave, pagadoHasta: c.pagadoHasta, estadoActual: c.estadoCobranza, suspensionActual: c.suspension, desdeMes: c.pagadoHasta ? sumarMeses(c.pagadoHasta, 1) : hoy,
    // Lo que debe la casa hasta el periodo en curso (sin pagos: 1 mes, P-6), como la propuesta de la API.
    meses: casaDebe(c.estadoCobranza) ? Math.max(1, c.mesesAtraso) : 0,
    precioUnitarioCentavos: precio,
    tagsCubiertos: u.titulares.flatMap((t) => t.tags.filter((g) => g.cubiertoPorCasa).map((g) => ({ tagId: g.id, numero: g.numero, titularId: t.id, titular: t.nombre, vehiculo: g.vehiculo }))),
    reanuda: null,
  }
}

import { ErrorDeApi } from '../../api/errores'
import { formatoMoneda } from '../../lib/formato'
import { mensajeDe } from '../configuracion/datos'
import type { CierreDia, CierreHecho } from './cierre'
import { piezasMovidas } from './correccion'
import type { CuerpoAjuste } from './datos'
import { calcularPiezas, filasDe, mismasPiezas, piezasDe, sumaDe, TODAS, type Denominacion, type Piezas } from './denominaciones'

// Meter o quitar dinero hoy, sin DOM. La persona dice cuánto se mueve; a la API va el ajuste acumulado del último corte (`core/cierre.ts` de keyloop-api).

export type Sentido = 'meter' | 'quitar'

/** «$500» o «$45.50». */
export const pesos = (centavos: number): string => formatoMoneda(centavos).replace(/\.00$/, '')

/** «Meter $500» o «Quitar $500». En 0 solo se cambiaron unas piezas por otras: «Cambiar 1 billete de $500 por 5 billetes de $100». */
export function accionDe(centavos: number, desglose?: Parameters<typeof piezasDe>[0]): string {
  if (centavos) return `${centavos > 0 ? 'Meter' : 'Quitar'} ${pesos(Math.abs(centavos))}`
  const p = piezasDe(desglose)
  const [salen, entran] = [-1, 1].map((signo) => piezasMovidas(calcularPiezas((d) => Math.max(0, p[d] * signo!))))
  return salen && entran ? `Cambiar ${salen} por ${entran}` : 'Cambiar billetes por el mismo total'
}

/**
 * Lo que se movió en efectivo en los días que siguen al corte, hasta hoy: con eso y el saldo del corte sale lo que hay en la caja, la misma cuenta que
 * `efectivoEnCaja` de keyloop-api. `hoy` es el corte de hoy. Nulo si `c` ya no es el último corte.
 */
export function netoDespuesDelCorte(c: Pick<CierreHecho, 'id' | 'fecha'>, hoy: CierreDia): number | null {
  if (hoy.cierre) return hoy.cierre.id === c.id ? 0 : null
  if (hoy.estado !== 'abierto' || hoy.saldoInicial?.desdeCierre !== c.fecha) return null
  return hoy.saldoInicial.diasSinCerrar.reduce((t, x) => t + x.netoCentavos, 0) + hoy.efectivoCobradoCentavos - hoy.gastosEfectivoCentavos - hoy.reembolsosEfectivoCentavos
}

/** Las piezas de las que se quitan más de las que hay. `hay` nulo: el corte no guarda los billetes y no se puede revisar. */
export const piezasDeMas = (sentido: Sentido, mueve: Piezas, hay: Piezas | null): Denominacion[] =>
  (sentido === 'quitar' && hay ? TODAS.filter((d) => mueve[d] > hay[d]) : [])

/** Lo que se mueve se suma al ajuste que el corte ya tenía, en pesos y en piezas: la API guarda el total, no el movimiento. */
export function cuerpoDelMovimiento(c: CierreHecho, sentido: Sentido, mueve: Piezas, motivo: string): CuerpoAjuste {
  const signo = sentido === 'meter' ? 1 : -1
  const antes = piezasDe(c.ajusteDesglose)
  return {
    ajusteCentavos: (c.ajusteSaldoCentavos ?? 0) + signo * sumaDe(mueve),
    ...(c.contadoDesglose ? { ajusteDesglose: filasDe(calcularPiezas((d) => antes[d] + signo * mueve[d])) } : {}),
    motivo: motivo.trim(),
    versionVista: c.version,
  }
}

const mismoAjuste = (a: { ajusteCentavos?: number | null; ajusteDesglose?: CuerpoAjuste['ajusteDesglose'] | null }, cuerpo: CuerpoAjuste) =>
  a.ajusteCentavos === cuerpo.ajusteCentavos && mismasPiezas(piezasDe(a.ajusteDesglose), piezasDe(cuerpo.ajusteDesglose))

/** Se perdió la respuesta: ¿el corte de ahora ya trae lo que mandó esta persona? `visto` es el corte contra el que se mandó. */
export function seGuardo({ cierre, ajustePendiente }: Pick<CierreDia, 'cierre' | 'ajustePendiente'>, visto: CierreHecho, cuerpo: CuerpoAjuste, usuarioId: string): boolean {
  if (cierre?.id !== visto.id) return false
  if (ajustePendiente && mismoAjuste(ajustePendiente, cuerpo)) return true
  const a = cierre.ajuste
  return !!a && a.en !== visto.ajuste?.en && a.solicitadoPor.id === usuarioId && a.motivo === cuerpo.motivo
    && mismoAjuste({ ajusteCentavos: cierre.ajusteSaldoCentavos, ajusteDesglose: cierre.ajusteDesglose }, cuerpo)
}

/** `cifra`: el error de lo que se mueve. */
export interface ErroresDelMovimiento { sentido?: string; cifra?: string; motivo?: string; general?: string }

export function errorAlMover(e: unknown): ErroresDelMovimiento {
  const mensaje = mensajeDe(e)!
  if (!(e instanceof ErrorDeApi)) return { general: mensaje }
  const { codigo, detalles } = e.error
  if (codigo === 'MOTIVO_REQUERIDO') return { motivo: mensaje }
  if (codigo === 'EFECTIVO_INSUFICIENTE' && typeof detalles?.maximoCentavos === 'number') return { cifra: soloHay(detalles.maximoCentavos) }
  if (codigo === 'AJUSTE_MAYOR_QUE_SALDO' || codigo === 'EFECTIVO_INSUFICIENTE') return { cifra: mensaje }
  return { general: mensaje }
}

export const soloHay = (centavos: number): string =>
  (centavos > 0 ? `Solo hay ${pesos(centavos)} en la caja: no se puede quitar más.` : 'No hay dinero en la caja para quitar.')

import type { components } from '../../api/tipos'
import { formatoMoneda } from '../../lib/formato'

// Spec 053: el catálogo y las cuentas por billetes y monedas, en centavos enteros. Copia de `core/denominaciones.ts` de keyloop-api, que es
// quien valida. No hay moneda de $20 (D4).

type PiezasDto = components['schemas']['PiezasDto']
export type Denominacion = PiezasDto['denominacionCentavos']

export const BILLETES: readonly Denominacion[] = [100_000, 50_000, 20_000, 10_000, 5_000, 2_000]
export const MONEDAS: readonly Denominacion[] = [1_000, 500, 200, 100, 50]
export const TODAS: readonly Denominacion[] = [...BILLETES, ...MONEDAS]

/** Piezas de cada denominación; negativas solo en un ajuste. */
export type Piezas = Record<Denominacion, number>
/** Lo escrito en cada casilla. Vacía es «sin contar», no cero. */
export type Captura = Record<Denominacion, string>

const deTodas = <T>(valor: (d: Denominacion) => T) => Object.fromEntries(TODAS.map((d) => [d, valor(d)])) as Record<Denominacion, T>

export const SIN_CONTAR: Captura = deTodas(() => '')
export const calcularPiezas: (cuantas: (d: Denominacion) => number) => Piezas = deTodas
export const calcularCaptura: (texto: (d: Denominacion) => string) => Captura = deTodas

/** La lista de la API trae solo las que no son 0. */
export const piezasDe = (filas: readonly { denominacionCentavos: number; cantidad: number }[] | null | undefined): Piezas =>
  deTodas((d) => filas?.find((f) => f.denominacionCentavos === d)?.cantidad ?? 0)
export const piezasEscritas = (c: Captura): Piezas => deTodas((d) => Number(c[d] || 0))
export const filasDe = (p: Piezas): PiezasDto[] => TODAS.filter((d) => p[d] !== 0).map((d) => ({ denominacionCentavos: d, cantidad: p[d] }))
export const sumaDe = (p: Piezas, lista: readonly Denominacion[] = TODAS): number => lista.reduce((t, d) => t + p[d] * d, 0)
export const mismasPiezas = (a: Piezas, b: Piezas): boolean => TODAS.every((d) => a[d] === b[d])

/** «$1,000», «$5», «50¢». */
export const cara = (d: Denominacion): string => (d < 100 ? `${d}¢` : formatoMoneda(d).replace(/\.00$/, ''))

/** Para el lector de pantalla: «Billetes de 1,000 pesos», «Monedas de 50 centavos». */
export const nombreDe = (d: Denominacion): string =>
  `${BILLETES.includes(d) ? 'Billetes' : 'Monedas'} de ${d < 100 ? `${d} centavos` : `${cara(d).slice(1)} ${d === 100 ? 'peso' : 'pesos'}`}`

/** «$1,000, $20 y 50¢». */
export const enLista = (xs: readonly string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`)

/** «+1», «−2» o «0». */
export const cantidadConSigno = (n: number): string => (n === 0 ? '0' : `${n > 0 ? '+' : '−'}${Math.abs(n)}`)

/** «+1 billete de $50 y −2 monedas de $10». */
export const textoDePiezas = (p: Piezas): string =>
  enLista(TODAS.filter((d) => p[d] !== 0).map((d) => `${cantidadConSigno(p[d])} ${BILLETES.includes(d) ? 'billete' : 'moneda'}${Math.abs(p[d]) === 1 ? '' : 's'} de ${cara(d)}`))

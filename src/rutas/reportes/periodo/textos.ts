import { formatoFecha, formatoFechaConDia, formatoMes, formatoMoneda, formatoMonedaConSigno, formatoNumero } from '../../../lib/formato'
import { sumarMeses } from '../../../lib/meses'
import type { components } from '../../../api/tipos'
import { mesLargo } from '../../corte/reporte/textos'

// Spec 054 (diseño docs/diseno/reportes-mes-anio): textos de los reportes de Mes y Año, sin DOM. La API manda todas las cifras; aquí no se
// suma ni se resta ninguna. El PDF de keyloop-api (`periodo-imprimible.ts`) repite estas frases.

export type ReportePeriodo = components['schemas']['ReportePeriodoDto']
export type TipoDePeriodo = ReportePeriodo['tipo']
export type FilaDePeriodo = ReportePeriodo['filas'][number]
export type CortesDePeriodo = ReportePeriodo['cortes']

export const RAYA = '—'
export const QUIEN = 'del supervisor y el administrador'

interface TextosDePeriodo {
  nombre: string
  titulo: string
  enCurso: string
  anterior: string
  siguiente: string
  /** "dic 2026" · "2026" */
  corto: (periodo: string) => string
  /** "Diciembre 2026" · "2026" */
  largo: (periodo: string) => string
  mover: (periodo: string, n: number) => string
  valido: RegExp
  /** Los renglones: días en Mes, meses en Año. */
  unidad: string
  renglones: string
  toca: string
}

export const PERIODO: Record<TipoDePeriodo, TextosDePeriodo> = {
  mes: {
    nombre: 'Mes', titulo: 'Reporte del mes', enCurso: 'Mes en curso', anterior: 'Mes anterior', siguiente: 'Mes siguiente',
    corto: formatoMes, largo: (p) => `${mesLargo(p)} ${p.slice(0, 4)}`, mover: sumarMeses, valido: /^[1-9]\d{3}-(0[1-9]|1[0-2])$/,
    unidad: 'Día', renglones: 'Día por día', toca: 'Toca un día para abrir su reporte.',
  },
  anio: {
    nombre: 'Año', titulo: 'Reporte del año', enCurso: 'Año en curso', anterior: 'Año anterior', siguiente: 'Año siguiente',
    corto: (p) => p, largo: (p) => p, mover: (p, n) => String(Number(p) + n), valido: /^[1-9]\d{3}$/,
    unidad: 'Mes', renglones: 'Mes por mes', toca: 'Toca un mes para abrir su reporte.',
  },
}

/** Con el signo menos tipográfico (U+2212) si es negativo, como `montoNegativo`. */
export const monto = (centavos: number): string => formatoMoneda(centavos).replace('-', '−')
export const montoORaya = (centavos: number | null): string => (centavos === null ? RAYA : monto(centavos))

export const cuantosTickets = (n: number): string => `${formatoNumero(n)} ${n === 1 ? 'ticket' : 'tickets'}`
const dias = (n: number): string => `${formatoNumero(n)} ${n === 1 ? 'día' : 'días'}`
export const cerrados = (n: number): string => `${formatoNumero(n)} ${n === 1 ? 'cerrado' : 'cerrados'}`
export const diasCerrados = (n: number): string => `${dias(n)} ${n === 1 ? 'cerrado' : 'cerrados'}`
/** «Con efectivo»: la API no cuenta un día que solo cobró con tarjeta, transferencia o en línea. */
export const diasSinCerrar = (n: number): string => `${dias(n)} con efectivo sin cerrar`
export const diasConCambios = (n: number): string => `${dias(n)} con cambios después del cierre`
export const efectoDeLosCambios = (centavos: number, corregido = false): string =>
  `: ${formatoMonedaConSigno(centavos).replace('-', '−')} en efectivo. El neto ya los incluye; el retiro y las diferencias ${corregido ? 'no cambian por esto' : 'siguen como se guardaron'}.`
type Correcciones = Pick<CortesDePeriodo, 'cortesCorregidos' | 'cambioDesdeAntes'>
/** Spec 057: hay cifras que ya no son las de cuando se cerró. Con una API anterior, nunca. */
export const conCorrecciones = (c: Correcciones): boolean => !!c.cortesCorregidos || !!c.cambioDesdeAntes
export const loGuardado = (c: Pick<CortesDePeriodo, 'diasCerrados'> & Correcciones): string => {
  if (c.diasCerrados === 0) return 'Sin días cerrados: no hay retiros ni diferencias que mostrar.'
  const cuantos = c.diasCerrados === 1 ? 'un día' : dias(c.diasCerrados)
  return conCorrecciones(c) ? `Retiros y diferencias de ${cuantos}, ya con las correcciones.` : `Lo que se guardó al cerrar ${cuantos}.`
}
/** «1 corte corregido.» y, si cambió por uno de antes del periodo, de dónde viene. */
export const queSeCorrigio = (c: Correcciones, tipo: TipoDePeriodo): string => [
  c.cortesCorregidos ? `${formatoNumero(c.cortesCorregidos)} ${c.cortesCorregidos === 1 ? 'corte corregido' : 'cortes corregidos'}.` : '',
  c.cambioDesdeAntes ? `Cambió por una corrección de un corte anterior a este ${tipo === 'mes' ? 'mes' : 'año'}.` : '',
].filter(Boolean).join(' ')
/** «Al cerrar, los faltantes eran $550.00 y los sobrantes eran $20.00.»; solo lo que cambió. */
export function comoEran(c: Pick<CortesDePeriodo, 'faltantesCentavos' | 'sobrantesCentavos' | 'faltantesAlCerrarCentavos' | 'sobrantesAlCerrarCentavos'>): string | null {
  const partes = ([['los faltantes', c.faltantesAlCerrarCentavos, c.faltantesCentavos], ['los sobrantes', c.sobrantesAlCerrarCentavos, c.sobrantesCentavos]] as const)
    .filter(([, antes, ahora]) => typeof antes === 'number' && antes !== ahora).map(([que, antes]) => `${que} eran ${monto(antes!)}`)
  return partes.length ? `Al cerrar, ${partes.join(' y ')}.` : null
}
export const notaDeRetiros = (tipo: TipoDePeriodo): string => `Un retiro puede llevar efectivo de ${tipo === 'mes' ? 'meses' : 'años'} anteriores: no se resta del neto.`
export const notaDeIva = (tipo: TipoDePeriodo): string => `IVA de los tickets vigentes con factura; puede no coincidir con lo que entró en el ${tipo === 'mes' ? 'mes' : 'año'}.`

/** "1 al 14 dic 2026" · "1 ene al 14 dic 2026" · "1 dic 2026" el primer día. */
export const rango = (r: Pick<ReportePeriodo, 'tipo' | 'desde' | 'hasta'>): string =>
  r.desde === r.hasta ? formatoFecha(r.hasta) : `1 ${r.tipo === 'mes' ? '' : 'ene '}al ${formatoFecha(r.hasta)}`

/** Ni movimientos ni corte: sus cifras van con «—». */
export const sinMovimiento = (f: FilaDePeriodo): boolean =>
  [f.tickets, f.cobradoCentavos, f.gastosCentavos, f.devolucionesCentavos, f.cortes, f.diasSinCerrar].every((v) => v === 0)

const sinDatos = (r: Pick<ReportePeriodo, 'datosDesde'>, clave: string) => r.datosDesde === null || clave < r.datosDesde.slice(0, clave.length)
/** Un día o mes del eje que aún no llega o es anterior a los datos. */
export const apagada = (r: Pick<ReportePeriodo, 'datosDesde'>, f: FilaDePeriodo | undefined): boolean => !f || sinDatos(r, f.clave)

/** "mar 1" · "Octubre" */
export const nombreDeFila = (tipo: TipoDePeriodo, clave: string): string => (tipo === 'mes' ? formatoFechaConDia(clave).split(' ').slice(0, 2).join(' ') : mesLargo(clave))
export const enlaceDeFila = (tipo: TipoDePeriodo, clave: string): string =>
  tipo === 'mes' ? `${formatoFechaConDia(clave)}, ver el día` : `${mesLargo(clave)} ${clave.slice(0, 4)}, ver el mes`
export const destinoDeFila = (tipo: TipoDePeriodo, clave: string): string => (tipo === 'mes' ? `/reportes/dia?fecha=${clave}` : `/reportes/mes?mes=${clave}`)

/** Lo anterior a los datos se junta en un solo renglón ("1 al 4", "Enero a septiembre"), `antes`; las demás filas quedan iguales. */
export function separarFilas(r: Pick<ReportePeriodo, 'tipo' | 'datosDesde' | 'filas'>): { antes: string | null; filas: FilaDePeriodo[] } {
  const primera = r.filas.findIndex((f) => !(sinDatos(r, f.clave) && sinMovimiento(f)))
  const n = primera === -1 ? r.filas.length : primera
  if (n === 0) return { antes: null, filas: r.filas }
  const nombre = (i: number) => nombreDeFila(r.tipo, r.filas[i]!.clave)
  const antes = n === 1 ? nombre(0) : r.tipo === 'mes' ? `1 al ${n}` : `${nombre(0)} a ${nombre(n - 1).toLowerCase()}`
  return { antes, filas: r.filas.slice(n) }
}

/** La marca de un día. «Sin cerrar» sale solo de `diasSinCerrar`: los montos no alcanzan para saberlo (una devolución en efectivo también cuenta). */
export function corteDelDia(f: FilaDePeriodo, hoy: string): 'Cerrado' | 'Sin cerrar' | 'En curso' | null {
  if (f.cortes > 0) return 'Cerrado'
  if (f.diasSinCerrar > 0) return 'Sin cerrar'
  return f.clave === hoy ? 'En curso' : null
}

/** El renglón con más cobro; con empate, el primero. */
export const conMasCobro = (filas: readonly FilaDePeriodo[]): FilaDePeriodo | undefined =>
  filas.reduce<FilaDePeriodo | undefined>((a, f) => (a && a.cobradoCentavos >= f.cobradoCentavos ? a : f), undefined)

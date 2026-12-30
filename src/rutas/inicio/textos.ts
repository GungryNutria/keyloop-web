import type { components } from '../../api/tipos'
import { formatoFechaConDia } from '../../lib/formato'
import { etiquetaDeMetodo } from '../../lib/metodoPago'
import { rutaDelCorte, type CierreDia } from '../corte/cierre'
import type { ReportePeriodo } from '../reportes/periodo/textos'
import { hace, type Solicitud } from '../solicitudes/datos'

// Spec 056 (E2a y E3): textos y cifras de Inicio, sin DOM. Todas las cifras son de la API; aquí no se suma ni se resta ninguna.

const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const diasSinCerrar = (n: number) => cuantos(n, 'día sin cerrar', 'días sin cerrar')

export const notaDelSaldo = (d: Pick<CierreDia, 'saldoInicial'>): string => {
  const n = d.saldoInicial?.diasSinCerrar.length ?? 0
  const [solo, conDias] = d.saldoInicial?.origen === 'configuracion' ? ['Lo que se contó en Configuración', 'Lo que se contó en Configuración'] : ['Lo que quedó del último corte', 'Último corte']
  return n ? `${conDias} más ${diasSinCerrar(n)}` : solo
}

export interface Pendiente { a: string; titulo: string; detalle: string }

/** Solo con el corte de hoy abierto: al cerrarlo, esos días ya quedaron dentro y no se pueden cerrar aparte. Se abre el más antiguo: van en orden. */
export function pendienteDeCorte(d: Pick<CierreDia, 'estado' | 'saldoInicial'> | undefined): Pendiente | null {
  const dias = d?.estado === 'abierto' ? d.saldoInicial?.diasSinCerrar ?? [] : []
  if (!dias[0]) return null
  return { a: rutaDelCorte(dias[0].fecha), titulo: diasSinCerrar(dias.length), detalle: dias.map((x) => formatoFechaConDia(x.fecha)).join(', ') }
}

/** Las que este usuario puede autorizar, lo mismo que cuenta el menú. */
export function pendienteDeSolicitudes(items: readonly Pick<Solicitud, 'autorizable' | 'creadaEn'>[] | undefined, ahora?: number): Pendiente | null {
  const fechas = (items ?? []).filter((s) => s.autorizable).map((s) => s.creadaEn).sort()
  if (!fechas[0]) return null
  const antiguedad = hace(fechas[0], ahora)
  return { a: '/solicitudes', titulo: cuantos(fechas.length, 'solicitud por autorizar', 'solicitudes por autorizar'), detalle: fechas.length === 1 ? `Es de ${antiguedad}` : `La más antigua es de ${antiguedad}` }
}

export const pendienteDeAlertas = (n: number | undefined): Pendiente | null =>
  n ? { a: '/pagos-en-linea', titulo: cuantos(n, 'alerta de pagos en línea', 'alertas de pagos en línea'), detalle: n === 1 ? 'Falta resolverla' : 'Falta resolverlas' } : null

export interface Cifras { cobrado: number; gastos: number; devoluciones: number; neto: number; tickets: number }

/** Las mismas cifras que `/reportes/mes`: sus totales y la fila de hoy (`null` si el reporte ya no es del mes en curso). */
export function cifrasDelResumen(r: ReportePeriodo): { hoy: Cifras | null; mes: Cifras } {
  const { reembolsos, totalesColumna: [, gastos = 0], granTotal } = r.resultados
  const fila = r.filas.find((f) => f.clave === r.hoy)
  return {
    hoy: fila ? { cobrado: fila.cobradoCentavos, gastos: fila.gastosCentavos, devoluciones: fila.devolucionesCentavos, neto: fila.netoCentavos, tickets: fila.tickets } : null,
    mes: { cobrado: r.formaDePago.granTotalCentavos, gastos: Math.abs(gastos), devoluciones: Math.abs(reembolsos?.totalCentavos ?? 0), neto: granTotal, tickets: r.tickets },
  }
}

// --- E3: Mis tickets y Mi ritmo ---

export type MisTicketsVista = components['schemas']['MisTicketsDto']
export type Ritmo = components['schemas']['MiRitmoDto']

/** Un renglón por método y, al final, «Sin cobro», solo si hubo: juntos son todos sus tickets. */
export const filasDeMisTickets = (t: MisTicketsVista): { nombre: string; tickets: number; centavos: number }[] => [
  ...t.metodos.map((m) => ({ nombre: etiquetaDeMetodo(m.metodo), tickets: m.tickets, centavos: m.entroCentavos })),
  ...(t.sinCobro > 0 ? [{ nombre: 'Sin cobro', tickets: t.sinCobro, centavos: 0 }] : []),
]

/** Solo para decirlo: si hay promedio o no, lo decide la API. */
export const DIAS_PARA_PROMEDIO = 5
const DIAS_EN_LA_GRAFICA = 9

export const cuantasAtenciones = (n: number) => cuantos(n, 'atención', 'atenciones')

/** Los últimos 9 días con actividad y hoy, que va siempre al final aunque todavía esté en cero. */
export const barrasDelRitmo = (r: Ritmo, hoy: string | undefined): { fecha: string | undefined; atenciones: number; esHoy: boolean }[] => [
  ...r.dias.slice(-DIAS_EN_LA_GRAFICA).map((d) => ({ ...d, esHoy: false })),
  { fecha: hoy, atenciones: r.hoy, esHoy: true },
]

export const notaDelRitmo = (r: Ritmo) =>
  `Anular y cobrar de nuevo cuenta como una sola atención. ${r.promedio === null ? 'Hoy no cuenta para el promedio.' : `Promedio de los ${r.diasDelPromedio} días con actividad en los 30 anteriores a hoy.`} Es solo tuyo: no te compara con nadie.`

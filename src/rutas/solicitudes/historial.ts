import type { components, operations } from '../../api/tipos'
import { textoDeAprobada } from '../../lib/anulacion'
import { totalReembolsado } from '../../lib/devolucion'
import { formatoFecha, formatoMoneda, formatoMonedaConSigno } from '../../lib/formato'
import { accionDe } from '../corte/movimiento'

// Spec 035 (R6, docs/diseno/035/spec): el Historial de Solicitudes. Lógica pura, sin React.

type Solicitud = components['schemas']['SolicitudDto']
type Consulta = NonNullable<operations['SolicitudesController_historial_v1']['parameters']['query']>
export type TipoSolicitud = Solicitud['tipo']
export type Resultado = 'aprobada' | 'rechazada'

export const TAMANO_HISTORIAL = 25

export const TIPOS: { valor: TipoSolicitud; etiqueta: string }[] = [
  { valor: 'descuento_libre', etiqueta: 'Descuentos' },
  { valor: 'anulacion', etiqueta: 'Anulaciones' },
  { valor: 'suspension', etiqueta: 'Suspensiones' },
  { valor: 'gasto_cancelacion', etiqueta: 'Cancelaciones de gasto' },
  { valor: 'cierre_ajuste', etiqueta: 'Ajustes del corte' },
  { valor: 'activacion_reposicion', etiqueta: 'Activaciones de TAG' },
]
export const RESULTADOS: { valor: Resultado; etiqueta: string }[] = [
  { valor: 'aprobada', etiqueta: 'Aprobadas' },
  { valor: 'rechazada', etiqueta: 'Rechazadas' },
]

// --- Estado en la URL: ?vista=historial&tipo=&resultado=&desde=&hasta=&auto=1&pagina= ---

export interface Filtros {
  tipo: TipoSolicitud | ''
  resultado: Resultado | ''
  /** Días de la privada ("AAAA-MM-DD") en que se resolvió; '' sin límite. */
  desde: string
  hasta: string
  /** Solo las aprobadas automáticamente. */
  auto: boolean
}

/** Un día que existe, `AAAA-MM-DD`: 2026-99-99 y 2026-02-30 no. */
export function esDia(x: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x)) return false
  const d = new Date(`${x}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(x)
}
const dia = (x: string | null) => (x && esDia(x) ? x : '')

/** Lo que pide la URL; un valor que no existe se ignora. Las automáticas siempre están aprobadas: con `rechazada`, la marca no cuenta. */
export function filtrosDe(p: URLSearchParams): Filtros {
  const resultado = RESULTADOS.find((r) => r.valor === p.get('resultado'))?.valor ?? ''
  return {
    tipo: TIPOS.find((t) => t.valor === p.get('tipo'))?.valor ?? '',
    resultado,
    desde: dia(p.get('desde')),
    hasta: dia(p.get('hasta')),
    auto: p.get('auto') === '1' && resultado !== 'rechazada',
  }
}

/** Cambia filtros y vuelve a la página 1. Marcar las automáticas pone Aprobadas; elegir Rechazadas las desmarca (decisión 8). */
export function conFiltros(p: URLSearchParams, cambio: Partial<Filtros>): URLSearchParams {
  const f = { ...filtrosDe(p), ...cambio }
  if (cambio.auto) f.resultado = 'aprobada'
  if (cambio.resultado === 'rechazada') f.auto = false
  const n = new URLSearchParams(p)
  n.delete('pagina')
  for (const [k, v] of Object.entries({ tipo: f.tipo, resultado: f.resultado, desde: f.desde, hasta: f.hasta, auto: f.auto ? '1' : '' })) {
    if (v) n.set(k, v)
    else n.delete(k)
  }
  return n
}

export const hayFiltros = (f: Filtros) => !!(f.tipo || f.resultado || f.desde || f.hasta || f.auto)
export const fechasAlReves = (f: Filtros) => !!f.desde && !!f.hasta && f.desde > f.hasta

/** La consulta de `GET /solicitudes/historial`: solo lo que lleva valor. */
export const consultaDeHistorial = (f: Filtros, pagina: number): Consulta => ({
  ...(f.tipo ? { tipo: f.tipo } : {}),
  ...(f.resultado ? { resultado: f.resultado } : {}),
  ...(f.desde ? { desde: f.desde } : {}),
  ...(f.hasta ? { hasta: f.hasta } : {}),
  ...(f.auto ? { autoaprobada: 'true' as const } : {}),
  pagina,
  tamano: TAMANO_HISTORIAL,
})

const solicitudes = (n: number) => `${n} ${n === 1 ? 'solicitud' : 'solicitudes'}`

/** "1–25 de 132 solicitudes" o, con una sola página, "3 solicitudes". */
export function textoConteo(pagina: number, total: number): string {
  if (total <= TAMANO_HISTORIAL) return solicitudes(total)
  return `${(pagina - 1) * TAMANO_HISTORIAL + 1}–${Math.min(pagina * TAMANO_HISTORIAL, total)} de ${solicitudes(total)}`
}

/** A 360: "Página 1 de 6 · 132 solicitudes". */
export const textoPagina = (pagina: number, paginas: number, total: number) => (paginas > 1 ? `Página ${pagina} de ${paginas} · ${solicitudes(total)}` : solicitudes(total))

// --- Cada fila ---

/** «Meter $400 · corte del 20 dic 2026». Las solicitudes de antes no guardaron su movimiento, solo el ajuste acumulado del corte: `siNo` lo dice. */
export const tituloDelAjuste = (a: Solicitud['cierreAjuste'], siNo: string): string =>
  `${a?.movimientoCentavos == null ? siNo : accionDe(a.movimientoCentavos, a.movimientoDesglose)}${a ? ` · corte del ${formatoFecha(a.cierreFecha)}` : ''}`

/** Qué se pidió, sin el monto (va en su columna). `switch` exhaustivo: un tipo nuevo no compila hasta tener su texto. */
export function tituloEnHistorial(s: Solicitud): string {
  switch (s.tipo) {
    case 'descuento_libre': return `Descuento · ticket ${s.ticketFolio ?? '—'}`
    case 'anulacion': return `Anulación del ticket ${s.ticketFolio ?? '—'}`
    case 'suspension': return s.suspension?.objetivo === 'casa' ? `Suspensión de la casa ${s.suspension.unidadClave ?? '—'}` : `Suspensión del TAG ${s.suspension?.tagNumero ?? s.tagNumero ?? '—'}`
    case 'gasto_cancelacion': return `Cancelación del gasto ${s.gasto?.folio ?? '—'}`
    case 'cierre_ajuste': return tituloDelAjuste(s.cierreAjuste, 'Ajuste acumulado')
    case 'activacion_reposicion': return `Activación del TAG repuesto ${s.tagNumero ?? '—'}`
    default: {
      const nuevo: never = s.tipo
      return nuevo
    }
  }
}

/** El monto por tipo (decisión 9); «—» si no tiene. */
export function montoEnHistorial(s: Solicitud): string {
  const pesos = (c: number | null | undefined) => (c === null || c === undefined ? '—' : formatoMoneda(c))
  switch (s.tipo) {
    case 'descuento_libre': return pesos(s.montoCentavos)
    case 'anulacion': return pesos(s.ticketTotalCentavos)
    case 'suspension': return pesos(totalReembolsado(s.reembolso?.montoCentavos ?? 0, s.devolucionesEnLinea) || null)
    case 'gasto_cancelacion': return pesos(s.gasto?.montoCentavos)
    case 'cierre_ajuste': {
      const a = s.cierreAjuste
      // En 0 se cambiaron unas piezas por otras, y el título dice cuáles.
      return !a || a.movimientoCentavos === 0 ? '—' : formatoMonedaConSigno(a.movimientoCentavos ?? a.ajusteCentavos).replace('-', '−')
    }
    default: return '—'
  }
}

/** Lo que sigue a la fecha en «Resultado»: el motivo del rechazo, lo que se devolvió al anular o cómo se reembolsó la suspensión. */
export function detalleDelResultado(s: Solicitud): string | null {
  if (s.estado === 'rechazada') return s.motivoRechazo ? `Motivo del rechazo: ${s.motivoRechazo}` : null
  if (s.tipo === 'anulacion') return s.devolucionAprobada ? textoDeAprobada(s.devolucionAprobada) : null
  if (s.tipo !== 'suspension') return null
  const formas = [
    s.reembolso && s.reembolso.montoCentavos > 0 ? (s.reembolso.metodo === 'efectivo' ? 'en efectivo' : 'por transferencia') : null,
    s.devolucionesEnLinea.length > 0 ? 'de lo pagado en línea' : null,
  ].filter(Boolean)
  return formas.length > 0 ? `Reembolso ${formas.join(' y ')}` : 'Sin reembolso'
}

import { formatoFechaConDia, formatoFechaHora, formatoHora, formatoMoneda } from '../../lib/formato'
import { sumarMeses } from '../../lib/meses'
import { mesesDelConcepto, numeroDeTag } from '../textos'
import type { APagar, ConceptoPago, PagoEnLinea, RenglonAPagar } from './pago'

// Lógica pura del pago por SPEI del portal (spec 025, T-8; diseño 025, frames 01 a 14). La API decide montos, meses, la división y la
// numeración de los pagos; aquí solo se agrupa por TAG lo que manda `GET /residente/pagos/a-pagar` y se arma lo que se pinta.

/** El cargo por servicio en línea de un pago SPEI ($6.00, IVA incluido): copia de `cargoServicio('spei')` de keyloop-api, solo para textos fijos. */
export const CARGO_SERVICIO_CENTAVOS = 600
/** El tope por transferencia SPEI ($30,000.00): copia de `TOPES_PAGO.spei.porPago` de keyloop-api, solo para el texto de la división (frame 06). */
export const TOPE_SPEI_POR_PAGO_CENTAVOS = 3_000_000

export type OpcionAnual = NonNullable<RenglonAPagar['opcionAnual']>

/** Lo que el Pagar ofrece de un TAG (frame 02/03, D-2): sus vencidas aparte y, si tiene `opcionAnual`, la mensualidad o la anualidad. */
export interface TagDelPagar {
  tagId: string
  numero: string
  estadoCobranza: RenglonAPagar['estadoCobranza']
  /** Lo vencido, que va en las dos opciones: «Debes oct y nov 2026», «2 × $500.00», $1,000.00. */
  vencidas: { meses: string; detalle: string; centavos: number } | null
  /** La mensualidad: el mes que toca y su monto (`null` mientras no se sabe: el TAG llegó en anualidad y falta la vista sin anualidad). */
  mensual: { meses: string; centavos: number | null; fechaLimite: string | null }
  /** La anualidad (`null`: el TAG no la tiene en línea, Q-5): lo que cubre y su monto, sin lo vencido. */
  anual: { desde: string; hasta: string; centavos: number } | null
  elegida: 'mensual' | 'anual'
}

const deTag = (renglones: readonly RenglonAPagar[], tagId: string) => renglones.filter((r) => r.tipo !== 'cuota_unidad' && r.tagId === tagId)
const opcionDe = (renglones: readonly RenglonAPagar[]) => renglones.find((r) => r.opcionAnual)?.opcionAnual ?? null
const suma = (renglones: readonly { importeCentavos: number }[]) => renglones.reduce((n, r) => n + r.importeCentavos, 0)

/**
 * La mensualidad de un TAG en una vista donde va en mensualidad: sus mensuales menos lo vencido. `null` si en esa vista el TAG solo trae
 * vencidas (va en anualidad): la mensualidad no se puede saber de ahí.
 */
function mensualDe(renglones: readonly RenglonAPagar[]): TagDelPagar['mensual'] | null {
  const mensuales = renglones.filter((r) => r.tipo === 'mensual')
  const o = opcionDe(renglones)
  const desdeMes = o?.vencidas ? sumarMeses(o.vencidas.desde, o.vencidas.meses) : mensuales.map((r) => r.desdeMes).sort()[0]
  const hastaMes = mensuales.map((r) => r.hastaMes).sort().at(-1)
  if (!desdeMes || !hastaMes || hastaMes < desdeMes) return null
  return { meses: mesesDelConcepto({ desdeMes, hastaMes }), centavos: suma(mensuales) - (o?.vencidasCentavos ?? 0), fechaLimite: mensuales.at(-1)!.fechaLimite }
}

/**
 * Los TAGs del Pagar en el orden en que llegan. `sinAnual`: la vista previa sin anualidad (`?sinAnual=true`), de donde sale el monto de la
 * mensualidad de un TAG que en `a` va en anualidad (en esa vista el TAG ya no trae su mensualidad).
 */
export function tagsDelPagar(a: Pick<APagar, 'renglones'>, sinAnual?: Pick<APagar, 'renglones'>): TagDelPagar[] {
  const ids = [...new Set(a.renglones.flatMap((r) => (r.tipo !== 'cuota_unidad' && r.tagId ? [r.tagId] : [])))]
  return ids.map((tagId) => {
    const rs = deTag(a.renglones, tagId)
    const o = opcionDe(rs)
    const elegida = o?.elegida ? 'anual' : 'mensual'
    const mensual = (elegida === 'mensual' ? mensualDe(rs) : sinAnual ? mensualDe(deTag(sinAnual.renglones, tagId)) : null)
      ?? { meses: o ? mesesDelConcepto({ desdeMes: o.desde, hastaMes: o.desde }) : '', centavos: null, fechaLimite: null }
    const vencidas = o?.vencidas && o.vencidasCentavos > 0
      ? {
        meses: mesesDelConcepto({ desdeMes: o.vencidas.desde, hastaMes: sumarMeses(o.vencidas.desde, o.vencidas.meses - 1) }),
        detalle: `${o.vencidas.meses} × ${formatoMoneda(Math.round(o.vencidasCentavos / o.vencidas.meses))}`,
        centavos: o.vencidasCentavos,
      }
      : null
    return {
      tagId, numero: rs[0]!.numero ?? '', estadoCobranza: rs[0]!.estadoCobranza, vencidas, mensual,
      anual: o ? { desde: o.desde, hasta: o.hasta, centavos: o.importeCentavos - o.vencidasCentavos } : null, elegida,
    }
  })
}

/** ¿El Pagar ofrece la anualidad en algún TAG? (D-1 y D-4: la frase de Inicio y la línea de promociones). */
export const ofreceAnualidad = (a: Pick<APagar, 'renglones'>): boolean => a.renglones.some((r) => r.opcionAnual !== null)

/** Los TAGs que van en anualidad según la API (la selección con que calculó: la pedida o la de una división pendiente, Q-3 B). */
export const seleccionDe = (a: Pick<APagar, 'renglones'>): string[] =>
  a.renglones.flatMap((r) => (r.tagId && r.opcionAnual?.elegida ? [r.tagId] : [])).sort()

/** La selección con un TAG cambiado de opción. */
export function cambiarOpcion(seleccion: readonly string[], tagId: string, anual: boolean): string[] {
  const s = new Set(seleccion)
  if (anual) s.add(tagId)
  else s.delete(tagId)
  return [...s].sort()
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** Un renglón del resumen (D-3): concepto, su línea gris y el monto. */
export interface LineaResumen {
  concepto: string
  detalle: string | null
  centavos: number
}

/**
 * Los renglones del resumen de un pago que no se divide (frames 02 a 05): «Mensualidades» (o «Cuota de la casa») y «Anualidad»; el cargo y
 * el total los pone la tarjeta. Con un solo TAG en anualidad, su línea dice cuál y qué cubre.
 */
export function lineasDelResumen(a: Pick<APagar, 'renglones'>): LineaResumen[] {
  const mensuales = a.renglones.filter((r) => r.tipo === 'mensual')
  const anuales = a.renglones.filter((r) => r.tipo === 'anual')
  const casa = a.renglones.filter((r) => r.tipo === 'cuota_unidad')
  const lineas: LineaResumen[] = []
  if (casa.length > 0) {
    lineas.push({ concepto: 'Cuota de la casa', detalle: casa.map((c) => mesesDelConcepto(c)).join(', '), centavos: suma(casa) })
  }
  if (mensuales.length > 0) {
    const meses = mensuales.reduce((n, r) => n + r.meses, 0)
    const tags = new Set(mensuales.map((r) => r.tagId)).size
    lineas.push({ concepto: 'Mensualidades', detalle: `${plural(meses, 'mes', 'meses')} · ${plural(tags, 'TAG', 'TAGs')}`, centavos: suma(mensuales) })
  }
  if (anuales.length > 0) {
    const tags = [...new Set(anuales.map((r) => r.tagId))]
    const una = anuales[0]!
    const detalle = tags.length === 1 ? `TAG ${numeroDeTag(una.numero ?? '')} · ${cubre(una.desdeMes, una.hastaMes)}` : plural(tags.length, 'TAG', 'TAGs')
    lineas.push({ concepto: 'Anualidad', detalle, centavos: suma(anuales) })
  }
  return lineas
}

/** «dic 2026 – nov 2027»: lo que cubre una anualidad. */
export function cubre(desdeMes: string, hastaMes: string): string {
  return `${mesesDelConcepto({ desdeMes, hastaMes: desdeMes })} – ${mesesDelConcepto({ desdeMes: hastaMes, hastaMes })}`
}

/** Un pago de la división (frame 06, D-6): qué lleva y cuánto. */
export interface PagoDeLaDivision {
  numero: number
  de: number
  /** «TAG 0002 7781 · oct y nov 2026 + anualidad», «TAG 0004 2210, 0005 1290 y 0006 4418 · anualidad». */
  lineas: string[]
  cuotasCentavos: number
  cargoCentavos: number
  importeCentavos: number
}

const lista = (xs: readonly string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`)

function queLleva(renglones: readonly RenglonAPagar[], conPeriodo: boolean): string {
  const mensuales = renglones.filter((r) => r.tipo === 'mensual')
  const anualidad = renglones.find((r) => r.tipo === 'anual')
  const anual = anualidad !== undefined
  const meses = mensuales.length > 0
    ? mesesDelConcepto({ desdeMes: mensuales.map((r) => r.desdeMes).sort()[0]!, hastaMes: mensuales.map((r) => r.hastaMes).sort().at(-1)! })
    : null
  // Frame 11: el pago que falta dice qué cubre su anualidad; en la división (frame 06) basta «anualidad».
  const queAnual = anualidad && conPeriodo ? `anualidad ${cubre(anualidad.desdeMes, anualidad.hastaMes)}` : 'anualidad'
  if (meses && anual) return `${meses} + ${queAnual}`
  return anual ? queAnual : meses ?? ''
}

/**
 * Los pagos en que la API dividió la selección (`division`, Q1-A). Cada uno con sus TAGs (los que llevan lo mismo, juntos) y, si va, la
 * cuota de la casa. El «de» es el número del último: la API numera siguiendo los pagos ya hechos de una división pendiente (Q-3 B).
 */
export function pagosDeLaDivision(a: Pick<APagar, 'renglones' | 'division'>, { conPeriodo = false } = {}): PagoDeLaDivision[] {
  const de = a.division.at(-1)?.numero ?? 1
  return a.division.map((g) => {
    const enEste = a.renglones.filter((r) => r.pago === g.numero)
    const porTexto = new Map<string, string[]>()
    for (const tagId of g.tagIds) {
      const rs = deTag(enEste, tagId)
      if (rs.length === 0) continue
      const texto = queLleva(rs, conPeriodo)
      porTexto.set(texto, [...(porTexto.get(texto) ?? []), numeroDeTag(rs[0]!.numero ?? '')])
    }
    const lineas = [...porTexto].map(([texto, numeros]) => `TAG ${lista(numeros)} · ${texto}`)
    if (g.cuotaCasa) lineas.unshift('Cuota de la casa')
    return { numero: g.numero, de, lineas, cuotasCentavos: g.totalCentavos, cargoCentavos: g.cargoServicioCentavos, importeCentavos: g.importeCentavos }
  })
}

/** ¿El Pagar es un pago de varios (se divide ahora, o sigue una división pendiente: el primero no es el 1)? */
export const esPagoDeVarios = (a: Pick<APagar, 'division'>): boolean => a.division.length > 1 || (a.division[0]?.numero ?? 1) > 1

// --- La referencia SPEI (frame 07) ---

/** «012180000123456789» → «0121 8000 0123 4567 89»: la CLABE y la referencia se leen en grupos de 4 (D-7). */
export const enGrupos = (s: string): string => s.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ')

/** Lo que va al portapapeles: sin espacios (la CLABE y la referencia) y el monto como `2506.00`. */
export const paraCopiar = (s: string): string => s.replace(/\s+/g, '')
export const montoParaCopiar = (centavos: number): string => (centavos / 100).toFixed(2)

/** El día en la zona de la privada (`AAAA-MM-DD`), para el día de la semana. */
function diaEnZona(instante: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Monterrey', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(instante))
}

/** «mar 22 dic 2026 a las 18:40»: el vencimiento de la referencia (`venceEn`, 24 h) en la hora de la privada, nunca el reloj del navegador. */
export const vencimiento = (instante: string): string => `${formatoFechaConDia(diaEnZona(instante))} a las ${formatoHora(instante)}`

/** «mar 22 dic a las 18:40» (Inicio y las tarjetas de resultado: sin el año). */
export const vencimientoCorto = (instante: string): string => vencimiento(instante).replace(/ \d{4} a las /, ' a las ')

/** El bloque «¿Tu banco es BBVA?» (Q-2): solo si la API manda el convenio. */
export const esBbva = (spei: Pick<NonNullable<PagoEnLinea['spei']>, 'convenio'>): spei is { convenio: string } => Boolean(spei.convenio)

/**
 * «8100000031» → «81 •••• ••31» (frame 14): el celular al que llamará la oficina, sin mostrarlo completo. Falla cerrado: otro formato se
 * enmascara entero (nunca se devuelve tal cual).
 */
export function celularEnmascarado(celular: string): string {
  return /^\d{10}$/.test(celular) ? `${celular.slice(0, 2)} •••• ••${celular.slice(8)}` : celular.replace(/[0-9A-Za-z]/g, '•')
}

/** Qué paga, en el resumen de la referencia (frame 07): las cuotas sin desglose de montos (el pago trae el total congelado). */
export function conceptoDelPago(conceptos: readonly Pick<ConceptoPago, 'tipo' | 'tagId' | 'meses'>[]): { concepto: string; detalle: string } {
  const tipos = new Set(conceptos.map((c) => c.tipo))
  const concepto = tipos.has('cuota_unidad') && tipos.size === 1 ? 'Cuota de la casa'
    : tipos.has('anual') && !tipos.has('mensual') ? 'Anualidad'
      : tipos.has('anual') ? 'Mensualidades y anualidad' : 'Mensualidades'
  const meses = conceptos.reduce((n, c) => n + c.meses, 0)
  const tags = new Set(conceptos.filter((c) => c.tipo !== 'cuota_unidad').map((c) => c.tagId)).size
  return { concepto, detalle: [plural(meses, 'mes', 'meses'), tags > 0 ? plural(tags, 'TAG', 'TAGs') : null].filter(Boolean).join(' · ') }
}

// --- Los desenlaces de un pago SPEI (frames 07 y 10 a 14) ---

export type DesenlaceSpei =
  | 'preparando' // `creando`: todavía no hay CLABE ni referencia
  | 'esperando' // `pendiente` y vigente: la referencia (frame 07)
  | 'aplicado' // frames 10 y 11
  | 'vencida' // frame 12
  | 'cancelada' // frame 13 (Q-1: `expirado` con motivo `CANCELADO`)
  | 'devolviendo' // frame 14 (`por_reembolsar`: devolución manual)
  | 'devuelta' // `reembolsado`: la oficina registró la transferencia
  | 'rechazado'

export function desenlaceSpei(pago: Pick<PagoEnLinea, 'estado' | 'motivo' | 'spei' | 'expiraEn'>, ahora: Date = new Date()): DesenlaceSpei {
  switch (pago.estado) {
    case 'creando': return 'preparando'
    // Sin datos de la referencia, un pendiente ya pasó su vigencia (la API no los manda): se ve como vencida hasta que el barrido la cierre.
    case 'pendiente': return pago.spei ? 'esperando' : new Date(pago.expiraEn).getTime() <= ahora.getTime() ? 'vencida' : 'preparando'
    case 'aplicado': return 'aplicado'
    case 'expirado': return pago.motivo === 'CANCELADO' ? 'cancelada' : 'vencida'
    case 'por_reembolsar': return 'devolviendo'
    case 'reembolsado': return 'devuelta'
    case 'rechazado': return 'rechazado'
  }
}

/** La referencia se consulta cada 30 s mientras la página está visible (D-7: con SPEI la espera dura horas); preparándola, cada 3 s. */
export const CONSULTA_SPEI_MS = 30_000
export function siguienteConsultaSpei(d: DesenlaceSpei | undefined): number | false {
  if (d === 'preparando') return 3_000
  return d === 'esperando' ? CONSULTA_SPEI_MS : false
}

/** «21 dic 2026, 19:20» → «lun 21 dic, 19:20» (la línea de tiempo de la devolución). */
export function fechaDeLinea(instante: string): string {
  return `${formatoFechaConDia(diaEnZona(instante)).replace(/ \d{4}$/, '')}, ${formatoFechaHora(instante).split(', ')[1]}`
}

/** «Pagaste» del aplicado (frames 10 y 11, D-13): «Mensualidades oct, nov y dic 2026 · 3 TAGs», «Oct y nov 2026 + anualidad · 4 TAGs». */
export function pagasteSpei(conceptos: readonly Pick<ConceptoPago, 'tipo' | 'tagId' | 'desdeMes' | 'hastaMes'>[]): string | null {
  if (conceptos.length === 0) return null
  const rango = (cs: readonly Pick<ConceptoPago, 'desdeMes' | 'hastaMes'>[]) =>
    mesesDelConcepto({ desdeMes: cs.map((c) => c.desdeMes).sort()[0]!, hastaMes: cs.map((c) => c.hastaMes).sort().at(-1)! })
  const mensuales = conceptos.filter((c) => c.tipo === 'mensual')
  const anuales = conceptos.filter((c) => c.tipo === 'anual')
  const casa = conceptos.filter((c) => c.tipo === 'cuota_unidad')
  const tags = new Set(conceptos.filter((c) => c.tipo !== 'cuota_unidad').map((c) => c.tagId)).size
  const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
  const que = anuales.length > 0
    ? mensuales.length > 0 ? `${mayuscula(rango(mensuales))} + anualidad` : `Anualidad ${cubre(anuales[0]!.desdeMes, anuales[0]!.hastaMes)}`
    : mensuales.length > 0 ? `Mensualidades ${rango(mensuales)}` : null
  return [casa.length > 0 ? `Cuota de la casa ${rango(casa)}` : null, que, tags > 0 ? plural(tags, 'TAG', 'TAGs') : null].filter(Boolean).join(' · ')
}

/** Hasta cuándo quedó pagado cada TAG del pago (su último mes), agrupados: [«nov 2027», ['0002 7781', '0004 2210']]. */
export function pagadosHasta(conceptos: readonly Pick<ConceptoPago, 'tipo' | 'tagId' | 'numero' | 'hastaMes'>[]): [string, string[]][] {
  const ultimo = new Map<string, { numero: string; hasta: string }>()
  for (const c of conceptos) {
    if (c.tipo === 'cuota_unidad' || !c.tagId) continue
    const previo = ultimo.get(c.tagId)
    if (!previo || c.hastaMes > previo.hasta) ultimo.set(c.tagId, { numero: numeroDeTag(c.numero ?? ''), hasta: c.hastaMes })
  }
  const grupos = new Map<string, string[]>()
  for (const { numero, hasta } of ultimo.values()) grupos.set(hasta, [...(grupos.get(hasta) ?? []), numero])
  return [...grupos].map(([hasta, numeros]) => [mesesDelConcepto({ desdeMes: hasta, hastaMes: hasta }), numeros])
}

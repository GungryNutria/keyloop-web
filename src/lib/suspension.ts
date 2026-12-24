import { ENTRA_AL_REABRIR } from './accesoPadres'
import { formatoAdeudo, formatoMes, formatoMoneda } from './formato'
import { aIndice, sumarMeses } from './meses'

// Spec 019 (T-0 complementario y diseño rev. 2): reglas y textos sin DOM de la solicitud de suspensión, Reanudar y el reembolso.
// La regla del adeudo es la de keyloop-api (`core/suspendido.ts#tieneAdeudo`); la web solo la usa para deshabilitar el botón: la API
// la vuelve a validar (422 `TIENE_ADEUDO`).

/**
 * Tiene algo vencido: nunca pagó, está en SUSPENDER (Moroso, también "pasado el corte sin pagar el mes") o debe meses anteriores al
 * periodo en curso. Deber solo el periodo en curso antes del corte no es adeudo.
 */
export const tieneAdeudo = (x: { pagadoHasta: string | null; estadoCobranza: string }, periodoEnCurso: string): boolean =>
  x.pagadoHasta === null || x.estadoCobranza === 'SUSPENDER' || aIndice(x.pagadoHasta) < aIndice(periodoEnCurso) - 1

export type RazonNoSuspende = 'TIENE_ADEUDO' | 'PENDIENTE'

/**
 * Por qué no se puede pedir la suspensión, o `null` si sí. Pendiente primero (ya hay una solicitud). Deber solo el periodo en curso antes
 * del corte sí permite pedirla (`tieneAdeudo`).
 */
export function razonNoSuspende(x: { pagadoHasta: string | null; estadoCobranza: string }, periodoEnCurso: string, pendiente: boolean): RazonNoSuspende | null {
  if (pendiente) return 'PENDIENTE'
  if (tieneAdeudo(x, periodoEnCurso)) return 'TIENE_ADEUDO'
  return null
}

/** Los meses pagados por adelantado que no se usarían (H, P]; el periodo en curso cuenta como usado. `null` si no hay. */
export function mesesNoUsados(pagadoHasta: string | null, periodoEnCurso: string): { desde: string; hasta: string; n: number } | null {
  if (!pagadoHasta) return null
  const n = aIndice(pagadoHasta) - aIndice(periodoEnCurso)
  return n > 0 ? { desde: sumarMeses(periodoEnCurso, 1), hasta: pagadoHasta, n } : null
}

/** "ene–abr 2027" (sin el conteo de `formatoAdeudo`). */
export const rangoSinConteo = (desde: string, hasta: string): string =>
  formatoAdeudo({ desde, hasta, meses: aIndice(hasta) - aIndice(desde) + 1 }).replace(/ \(\d+ mes(es)?\)$/, '')

export type Objetivo = { tipo: 'tag'; numero: string } | { tipo: 'casa'; clave: string; tags: number }

const nombreDe = (o: Objetivo) => (o.tipo === 'tag' ? `el TAG ${o.numero}` : `la casa ${o.clave}`)
const delObjetivo = (o: Objetivo) => (o.tipo === 'tag' ? `del TAG ${o.numero}` : `de la casa ${o.clave}`)

/** UX-4: título, párrafo y nota del diálogo "Solicitar la suspensión". */
export function textoSolicitar(o: Objetivo, pagadoHasta: string | null, periodoEnCurso: string) {
  const efecto = o.tipo === 'tag'
    ? 'el TAG se suspende ese mismo día, desde el periodo en curso (' + formatoMes(periodoEnCurso) + '), y deja de generar cobro.'
    : `la casa se suspende ese mismo día, desde el periodo en curso (${formatoMes(periodoEnCurso)}), y sus ${o.tags} ${o.tags === 1 ? 'TAG sale' : 'TAGs salen'} de la siguiente carga al panel.`
  const sobrantes = mesesNoUsados(pagadoHasta, periodoEnCurso)
  return {
    titulo: `Solicitar la suspensión ${delObjetivo(o)}`,
    parrafo: `La revisa un supervisor o un administrador en Solicitudes. Si la aprueba, ${efecto}`,
    nota: sobrantes
      ? { fuerte: `Está pagado hasta ${formatoMes(pagadoHasta!)}.`, resto: `Quien aprueba decide si se le reembolsan los meses no usados (${rangoSinConteo(sobrantes.desde, sobrantes.hasta)}). Si no hay reembolso, esos meses se pierden.` }
      : { fuerte: 'Mientras esté suspendido no genera cobro.', resto: '' },
  }
}

/** UX-4: título, párrafo y nota del diálogo "Reanudar" (borrón y cuenta nueva). `sinAcceso` (spec 028): padre con el acceso suspendido. */
export function textoReanudar(o: Objetivo, desde: string, periodoEnCurso: string, sinAcceso = false) {
  return {
    titulo: `Reanudar ${nombreDe(o)}`,
    desde: `Está suspendid${o.tipo === 'tag' ? 'o' : 'a'} desde ${formatoMes(desde)}. Al reanudar es `,
    resto: ': no debe los meses suspendidos ni lo que pagó antes cuenta a su favor.',
    nota: { fuerte: `Se le cobra ${formatoMes(periodoEnCurso)}, el periodo en curso, al reanudar.`, resto: `Queda Al corriente y ${sinAcceso ? ENTRA_AL_REABRIR : 'entra en la siguiente carga al panel'}, aunque ya haya pasado el día 25: no queda Moroso.` },
  }
}

export type MetodoReembolso = 'efectivo' | 'transferencia'
export const METODO_REEMBOLSO: Record<MetodoReembolso, string> = { efectivo: 'Efectivo', transferencia: 'Transferencia' }

// ---------- T-0 019: el sugerido partido en caja y a la tarjeta (keyloop-api `core/reembolso.ts`, diseño 019-devoluciones) ----------

export type MetodoDePago = 'efectivo' | 'tarjeta' | 'transferencia' | 'en_linea'
export type MotivoRetenido = 'contracargo' | 'reembolsado_fuera' | 'devolucion_retenida' | 'pago_no_aplicado'

/** Un renglón del desglose (`DesgloseReembolsoDto`), con lo que la lógica necesita. */
export interface RenglonSugerido {
  ticketId: string
  folio: number | null
  hasta: string
  subtotalCentavos: number
  metodo: MetodoDePago
  retenido: boolean
  motivoRetenido: MotivoRetenido | null
}

/** El sugerido partido (`SugeridoReembolsoDto`): `centavos` = `cajaCentavos` + `enLineaCentavos`. */
export interface SugeridoPartido {
  centavos: number
  cajaCentavos: number
  enLineaCentavos: number
  desglose: RenglonSugerido[]
}

/**
 * Corrección 1 del Chief: el método por omisión de la parte en caja sigue a cómo se pagó en la caja (los tickets del desglose que no
 * son en línea). Todo en efectivo → Efectivo; transferencia o tarjeta de terminal, sin efectivo → Transferencia; mezcla de efectivo con
 * otro → ninguno (quien aprueba elige). Sin parte en caja, no hay método.
 */
export function metodoPorOmision(desglose: readonly Pick<RenglonSugerido, 'metodo'>[]): MetodoReembolso | null {
  const pagos = new Set(desglose.map((d) => d.metodo).filter((m) => m !== 'en_linea'))
  if (pagos.size === 0) return null
  if (!pagos.has('efectivo')) return 'transferencia'
  return pagos.size === 1 ? 'efectivo' : null
}

/** Lo que decide quien aprueba: `caja` + `metodo` (la parte en caja) y `enLinea` (lo que vuelve a la tarjeta), en centavos. */
export interface DecisionReembolso {
  reembolsar: boolean
  caja: number | null
  metodo: MetodoReembolso | null
  enLinea: number | null
}

/** Por omisión, Reembolsar con cada parte en su tope (si el total es mayor que 0) y el método según cómo se pagó en la caja. */
export function decisionInicial(s: SugeridoPartido | null | undefined): DecisionReembolso {
  if (!s) return { reembolsar: false, caja: 0, metodo: null, enLinea: 0 }
  return { reembolsar: s.centavos > 0, caja: s.cajaCentavos, metodo: s.cajaCentavos > 0 ? metodoPorOmision(s.desglose) : null, enLinea: s.enLineaCentavos }
}

/** Una parte: de $0.00 a su tope (se puede bajar, no subir); `null` si vale. */
export function errorDeParte(monto: number | null, tope: number): string | null {
  if (monto === null || monto < 0) return 'Escribe el monto; $0.00 si no se devuelve nada aquí.'
  if (monto > tope) return `No puede pasar de ${formatoMoneda(tope)}.`
  return null
}

export interface ErroresDeReembolso { caja: string | null; metodo: string | null; enLinea: string | null }

/** Los errores de la decisión antes de aprobar. «Sin reembolso» nunca tiene; un monto en caja mayor que 0 exige método. */
export function erroresDeDecision(d: DecisionReembolso, s: SugeridoPartido | null | undefined): ErroresDeReembolso {
  const ninguno = { caja: null, metodo: null, enLinea: null }
  if (!d.reembolsar || !s) return ninguno
  const caja = s.cajaCentavos > 0 ? errorDeParte(d.caja, s.cajaCentavos) : null
  const enLinea = s.enLineaCentavos > 0 ? errorDeParte(d.enLinea, s.enLineaCentavos) : null
  const metodo = !caja && (d.caja ?? 0) > 0 && !d.metodo ? 'Elige cómo se devuelve: efectivo o transferencia.' : null
  return { caja, metodo, enLinea }
}

/** Lo que pasa del tope: se dice mientras se escribe, sin esperar a que se confirme. */
export function excesosDeDecision(d: DecisionReembolso, s: SugeridoPartido | null | undefined): ErroresDeReembolso {
  const e = erroresDeDecision(d, s)
  const caja = (d.caja ?? 0) > (s?.cajaCentavos ?? 0) ? e.caja : null
  const enLinea = (d.enLinea ?? 0) > (s?.enLineaCentavos ?? 0) ? e.enLinea : null
  return { caja, metodo: null, enLinea }
}

export const SIN_ERRORES: ErroresDeReembolso = { caja: null, metodo: null, enLinea: null }

export const hayErrores = (e: ErroresDeReembolso): boolean => !!(e.caja || e.metodo || e.enLinea)

/** Con estos códigos el sugerido (o su reparto entre caja y tarjeta) ya es otro: se vuelve a pedir y la decisión arranca de nuevo. */
export const CAMBIO_DEL_SUGERIDO: ReadonlySet<string> = new Set(['SUGERIDO_CAMBIO', 'REEMBOLSO_REQUERIDO', 'REEMBOLSO_EXCEDE'])

/** Los montos que se mandan: «Sin reembolso» = las dos partes en 0; una parte sin sugerido siempre va en 0. */
export function montosDeDecision(d: DecisionReembolso, s: SugeridoPartido | null | undefined): { caja: number; enLinea: number; total: number } {
  if (!d.reembolsar || !s) return { caja: 0, enLinea: 0, total: 0 }
  const caja = s.cajaCentavos > 0 ? d.caja ?? 0 : 0
  const enLinea = s.enLineaCentavos > 0 ? d.enLinea ?? 0 : 0
  return { caja, enLinea, total: caja + enLinea }
}

/**
 * El `reembolso` de `POST /solicitudes/:id/aprobar`: aprobar SIEMPRE manda la decisión. `montoCentavos` + `metodo` son la parte en caja
 * (el método solo si es mayor que 0), `enLineaCentavos` la que vuelve a la tarjeta y `sugeridoCentavos` el total que se vio, para que la
 * API detecte si cambió (409 `SUGERIDO_CAMBIO`).
 */
export function decisionDeReembolso(d: DecisionReembolso, s: SugeridoPartido | null | undefined) {
  const m = montosDeDecision(d, s)
  const sugeridoCentavos = s?.centavos ?? 0
  return m.caja > 0 && d.metodo
    ? { montoCentavos: m.caja, metodo: d.metodo, sugeridoCentavos, enLineaCentavos: m.enLinea }
    : { montoCentavos: m.caja, sugeridoCentavos, enLineaCentavos: m.enLinea }
}

/**
 * Cuántos cobros en línea reciben algo si se devuelve `monto`: como `repartirEnLinea` de la API, LIFO por mes (primero el último mes
 * no usado, hacia atrás), cada renglón hasta su subtotal; los retenidos no cuentan.
 */
export function cobrosQueReciben(desglose: readonly RenglonSugerido[], monto: number): number {
  const filas = desglose.filter((d) => d.metodo === 'en_linea' && !d.retenido).sort((a, b) => b.hasta.localeCompare(a.hasta))
  const reciben = new Set<string>()
  let falta = monto
  for (const d of filas) {
    if (falta <= 0) break
    const toma = Math.min(d.subtotalCentavos, falta)
    if (toma <= 0) continue
    reciben.add(d.ticketId)
    falta -= toma
  }
  return reciben.size
}

/**
 * ¿El conteo de `cobrosQueReciben` es exacto? Solo si ningún cargo quedó topado: la API topa cada cargo en min(sus renglones, total del
 * pago − lo ya devuelto), pero el DTO no trae el tope por cargo. Si la suma de los renglones en línea no retenidos es el sugerido en
 * línea, cada cargo vale lo de sus renglones y el reparto LIFO de la web es el de la API; si no, la web no sabe cuántos cobros reciben.
 */
export function topeExacto(s: Pick<SugeridoPartido, 'enLineaCentavos' | 'desglose'>): boolean {
  return s.desglose.filter((d) => d.metodo === 'en_linea' && !d.retenido).reduce((t, d) => t + d.subtotalCentavos, 0) === s.enLineaCentavos
}

/** El último mes pagado en línea que se devolvería (por ahí empieza si se baja el monto), o `null`. */
export function ultimoMesEnLinea(desglose: readonly RenglonSugerido[]): string | null {
  const meses = desglose.filter((d) => d.metodo === 'en_linea' && !d.retenido).map((d) => d.hasta).sort()
  return meses.at(-1) ?? null
}

/** Los cobros en línea retenidos, uno por ticket, con su subtotal y el motivo (corrección 2: `motivoRetenido`). */
export function cobrosRetenidos(desglose: readonly RenglonSugerido[]): { ticketId: string; folio: number | null; centavos: number; motivo: MotivoRetenido }[] {
  const r = new Map<string, { ticketId: string; folio: number | null; centavos: number; motivo: MotivoRetenido }>()
  for (const d of desglose) {
    if (d.metodo !== 'en_linea' || !d.retenido) continue
    const x = r.get(d.ticketId) ?? { ticketId: d.ticketId, folio: d.folio, centavos: 0, motivo: d.motivoRetenido ?? 'pago_no_aplicado' }
    x.centavos += d.subtotalCentavos
    r.set(d.ticketId, x)
  }
  return [...r.values()]
}

/** Corrección 2: por qué el cobro en línea está retenido (`_generar.py`, `MOTIVO_RETENIDO`). */
export const MOTIVO_RETENIDO: Record<MotivoRetenido, string> = {
  contracargo: 'Tiene un contracargo del banco',
  // El frame dice «que no hizo keyloop», pero la marca no puede salir en la UI (spec 003, AC-6; `verificar-textos-dist`).
  reembolsado_fuera: 'Openpay muestra una devolución que no hizo el sistema',
  devolucion_retenida: 'Una devolución anterior de este cobro quedó retenida',
  pago_no_aplicado: 'El pago no está aplicado',
}

/** Título del aviso de un cobro retenido: «El cobro en línea del ticket 1360 ($300.00) está retenido». */
export const tituloDeRetenido = (r: { folio: number | null; centavos: number }): string =>
  `El cobro en línea del ticket ${r.folio ?? '—'} (${formatoMoneda(r.centavos)}) está retenido`

/** Ayuda bajo «Método» (`_generar.py`, `AYUDA_METODO`). «Se pagó por transferencia…» solo si Transferencia es el método por omisión. */
export function ayudaDeMetodo(elegido: MetodoReembolso | null, porOmision: MetodoReembolso | null): string {
  if (elegido === 'efectivo') return 'El efectivo sale hoy de la caja: aparece en el corte como «Reembolsos en efectivo».'
  if (elegido === 'transferencia') {
    return porOmision === 'transferencia'
      ? 'Se pagó en la caja por transferencia o con tarjeta de terminal. No sale efectivo de la caja; se registra como reembolso por transferencia.'
      : 'No sale de la caja; se registra como reembolso por transferencia.'
  }
  return 'Elige cómo se devuelve: se pagó en la caja de varias formas.'
}

const EN_RESUMEN: Record<MetodoReembolso | 'ninguno', string> = {
  efectivo: 'sale hoy de la caja en efectivo', transferencia: 'se devuelve por transferencia', ninguno: 'se devuelve desde la caja',
}

export type Trozo = string | { fuerte: string }

/**
 * El resumen gris bajo «Al aprobar»: qué sale de la caja y qué vuelve a la tarjeta. Con el cobro en línea retenido y nada que devolver a
 * la tarjeta: «A la tarjeta: $0.00 (retenido, se resuelve fuera).». `null` con «Sin reembolso».
 */
export function resumenDeReembolso(d: DecisionReembolso, s: SugeridoPartido | null | undefined): Trozo[] | null {
  if (!d.reembolsar || !s) return null
  const { caja, enLinea } = montosDeDecision(d, s)
  const t: Trozo[] = []
  if (caja > 0) t.push({ fuerte: formatoMoneda(caja) }, ` ${EN_RESUMEN[d.metodo ?? 'ninguno']}`)
  if (enLinea > 0) {
    const n = topeExacto(s) ? cobrosQueReciben(s.desglose, enLinea) : null
    const cobros = n === null ? 'de los cobros en línea' : `${n} ${n === 1 ? 'cobro' : 'cobros'} en línea`
    if (t.length > 0) t.push(' · ')
    t.push({ fuerte: formatoMoneda(enLinea) }, ` vuelve a la tarjeta (${cobros}; el sistema la pide a Openpay en los siguientes minutos)`)
  }
  if (s.enLineaCentavos === 0 && cobrosRetenidos(s.desglose).length > 0) {
    if (t.length > 0) t.push('. ')
    t.push('A la tarjeta: ', { fuerte: formatoMoneda(0) }, ' (retenido, se resuelve fuera).')
    return t
  }
  if (t.length === 0) return ['No se devuelve nada.']
  t.push('.')
  return t
}

/** El texto del botón: «Aprobar y reembolsar $1,200.00» (el total de las dos partes) o «Aprobar sin reembolso». */
export const textoDeAprobar = (total: number): string => (total > 0 ? `Aprobar y reembolsar ${formatoMoneda(total)}` : 'Aprobar sin reembolso')

/** El aviso al aprobar o rechazar una suspensión (UX-6), con la parte en caja y la que vuelve a la tarjeta. */
export function avisoDeResolucion(r: { aprobada: boolean; montoCentavos: number; metodo?: MetodoReembolso | null; enLineaCentavos?: number }): string {
  if (!r.aprobada) return 'Solicitud rechazada.'
  const caja = r.montoCentavos > 0 && r.metodo ? `${formatoMoneda(r.montoCentavos)} en ${METODO_REEMBOLSO[r.metodo].toLowerCase()}` : null
  const tarjeta = (r.enLineaCentavos ?? 0) > 0 ? `${formatoMoneda(r.enLineaCentavos!)} a la tarjeta` : null
  if (caja && tarjeta) return `Suspensión aprobada · reembolso ${caja} y ${tarjeta}.`
  if (caja) return `Suspensión aprobada · reembolso ${caja}.`
  if (tarjeta) return `Suspensión aprobada · ${tarjeta} por Openpay.`
  return 'Suspensión aprobada sin reembolso.'
}

// ---------- Spec 035: la suspensión de un administrador, que se aplica al enviarla ----------

/** Título y efecto del formulario "Suspender" (el del administrador). */
export function textoSuspender(o: Objetivo, periodoEnCurso: string) {
  const desde = formatoMes(periodoEnCurso)
  return {
    titulo: `Suspender ${nombreDe(o)}`,
    efecto: o.tipo === 'tag'
      ? `El TAG se suspende hoy (desde ${desde}), deja de generar cobro y sale de la siguiente carga.`
      : `La casa se suspende hoy (desde ${desde}) y sus TAGs salen de la siguiente carga.`,
  }
}

/** «Suspender y reembolsar $1,050.00» o «Suspender sin reembolso». */
export const textoDeSuspender = (total: number): string => (total > 0 ? `Suspender y reembolsar ${formatoMoneda(total)}` : 'Suspender sin reembolso')

/** Lo que de verdad se devolvió, según la solicitud guardada. */
export interface ReembolsoHecho { caja: number; metodo: MetodoReembolso | null; enLinea: number }

/** El aviso al terminar: «TAG 0005 1147 suspendido · reembolso $1,050.00 en efectivo.». `null`: no se pudo leer qué se reembolsó, y se dice. */
export function avisoDeSuspendido(o: Objetivo, r: ReembolsoHecho | null): string {
  const base = o.tipo === 'tag' ? `TAG ${o.numero} suspendido` : `Casa ${o.clave} suspendida`
  if (!r) return `${base}. Consulta el reembolso en el Historial de Solicitudes.`
  const partes = [
    r.caja > 0 ? `${formatoMoneda(r.caja)} ${r.metodo === 'transferencia' ? 'por transferencia' : 'en efectivo'}` : null,
    r.enLinea > 0 ? `${formatoMoneda(r.enLinea)} a la tarjeta` : null,
  ].filter(Boolean)
  return partes.length > 0 ? `${base} · reembolso ${partes.join(' y ')}.` : `${base} sin reembolso.`
}

/** "1 reembolso · suspensión del TAG 0005 1290" o "3 reembolsos" (fila del flujo en /corte, UX-7). */
export function textoDeReembolsosDelDia(conceptos: string[]): string {
  if (conceptos.length === 0) return 'Sin reembolsos'
  if (conceptos.length > 1) return `${conceptos.length} reembolsos`
  const c = conceptos[0]!
  return `1 reembolso · ${c.charAt(0).toLowerCase()}${c.slice(1)}`
}

/** "Aprobó Luis Medina · tickets 1301 y 1342" (Reembolsos del día, UX-7). Sin folios, solo quién aprobó. */
export function textoDeAprobacion(aprobo: string, folios: number[]): string {
  if (folios.length === 0) return `Aprobó ${aprobo}`
  const lista = folios.length === 1 ? String(folios[0]) : `${folios.slice(0, -1).join(', ')} y ${folios.at(-1)}`
  return `Aprobó ${aprobo} · ${folios.length === 1 ? 'ticket' : 'tickets'} ${lista}`
}

/**
 * Cuerpo de `POST /solicitudes/{id}/aprobar` (UX-6): una suspensión SIEMPRE lleva `reembolso` (las dos partes en 0 = sin reembolso; sin
 * él la API responde 422 `REEMBOLSO_REQUERIDO` si el sugerido es mayor que 0); los demás tipos van vacíos.
 */
export function cuerpoDeAprobar(tipo: string, d: DecisionReembolso, s: SugeridoPartido | null | undefined) {
  return tipo === 'suspension' ? { reembolso: decisionDeReembolso(d, s) } : {}
}

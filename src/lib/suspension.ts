import { formatoAdeudo, formatoMes, formatoMoneda } from './formato'
import { aIndice, sumarMeses } from './meses'

// Spec 019 (T-0 complementario y diseño rev. 2): reglas y textos sin DOM de la solicitud de suspensión, Reanudar y el reembolso.
// La regla del adeudo es la de keyloop-api (`core/suspendido.ts#tieneAdeudo`); la web solo la usa para deshabilitar el botón: la API
// la vuelve a validar (422 `TIENE_ADEUDO`).

export type RazonNoSuspende = 'TIENE_ADEUDO' | 'PENDIENTE'

/**
 * Por qué no se puede pedir la suspensión, o `null` si sí. Pendiente primero (ya hay una solicitud). Adeudo: nunca pagó, está en
 * SUSPENDER (Moroso, también "pasado el corte sin pagar el mes") o debe meses anteriores al periodo en curso. Deber solo el periodo
 * en curso antes del corte sí permite pedirla.
 */
export function razonNoSuspende(x: { pagadoHasta: string | null; estadoCobranza: string }, periodoEnCurso: string, pendiente: boolean): RazonNoSuspende | null {
  if (pendiente) return 'PENDIENTE'
  if (x.pagadoHasta === null || x.estadoCobranza === 'SUSPENDER' || aIndice(x.pagadoHasta) < aIndice(periodoEnCurso) - 1) return 'TIENE_ADEUDO'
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

/** UX-4: título, párrafo y nota del diálogo "Reanudar" (borrón y cuenta nueva). */
export function textoReanudar(o: Objetivo, desde: string, periodoEnCurso: string) {
  return {
    titulo: `Reanudar ${nombreDe(o)}`,
    desde: `Está suspendid${o.tipo === 'tag' ? 'o' : 'a'} desde ${formatoMes(desde)}. Al reanudar es `,
    resto: ': no debe los meses suspendidos ni lo que pagó antes cuenta a su favor.',
    nota: { fuerte: `Se le cobra ${formatoMes(periodoEnCurso)}, el periodo en curso, al reanudar.`, resto: 'Queda Al corriente y entra en la siguiente carga al panel, aunque ya haya pasado el día 25: no queda Moroso.' },
  }
}

export type MetodoReembolso = 'efectivo' | 'transferencia'
export const METODO_REEMBOLSO: Record<MetodoReembolso, string> = { efectivo: 'Efectivo', transferencia: 'Transferencia' }

/** UX-6: el monto a reembolsar es mayor que 0 y no pasa del sugerido; `null` si vale. */
export function errorDeMonto(monto: number | null, sugerido: number): string | null {
  if (monto === null || monto <= 0) return 'Escribe un monto mayor que $0.00.'
  if (monto > sugerido) return `No puede pasar de ${formatoMoneda(sugerido)}.`
  return null
}

/**
 * El `reembolso` de `POST /solicitudes/:id/aprobar`: aprobar SIEMPRE manda la decisión (monto 0 = sin reembolso), con el sugerido que
 * se vio para que la API detecte si cambió (409 `SUGERIDO_CAMBIO`).
 */
export function decisionDeReembolso(d: { reembolsar: boolean; monto: number | null; metodo: MetodoReembolso; sugerido: number }) {
  return d.reembolsar && d.monto
    ? { montoCentavos: d.monto, metodo: d.metodo, sugeridoCentavos: d.sugerido }
    : { montoCentavos: 0, sugeridoCentavos: d.sugerido }
}

/** El aviso al aprobar o rechazar una suspensión (UX-6). */
export function avisoDeResolucion(r: { aprobada: boolean; montoCentavos: number; metodo?: MetodoReembolso }): string {
  if (!r.aprobada) return 'Solicitud rechazada.'
  return r.montoCentavos > 0 && r.metodo
    ? `Suspensión aprobada · reembolso ${formatoMoneda(r.montoCentavos)} en ${METODO_REEMBOLSO[r.metodo].toLowerCase()}.`
    : 'Suspensión aprobada sin reembolso.'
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
 * Cuerpo de `POST /solicitudes/{id}/aprobar` (UX-6): una suspensión SIEMPRE lleva `reembolso` (monto 0 = sin reembolso; sin él la
 * API responde 422 `REEMBOLSO_REQUERIDO` si el sugerido es mayor que 0); los demás tipos van vacíos.
 */
export function cuerpoDeAprobar(tipo: string, d: { reembolsar: boolean; monto: number | null; metodo: MetodoReembolso; sugerido: number }) {
  return tipo === 'suspension' ? { reembolso: decisionDeReembolso(d) } : {}
}

import { formatoMes } from './formato'

// Spec 008 (cobro por casa): textos y reglas sin DOM que comparten Cobranza, Cobro, Confirmación y las fichas.

export type Modalidad = 'por_tag' | 'por_unidad'

/** La privada cobra por casa (`GET /configuracion.modalidadCobro`); sin el dato, por TAG como siempre. */
export const esPorCasa = (config: { modalidadCobro?: Modalidad } | undefined): boolean => config?.modalidadCobro === 'por_unidad'

/** La casa debe: la caja propone su cuota (MOROSO, SUSPENDER o SIN PAGO), como los TAGs que deben (REQ-60). */
export const casaDebe = (estado: string): boolean => estado === 'MOROSO' || estado === 'SUSPENDER' || estado === 'SIN_PAGO'

/** Entra a la carga al panel con ese estado (como `entraEnLaCarga` de un TAG activo). */
export const entraConEstado = (estado: string): boolean => estado === 'OK' || estado === 'AVISAR' || estado === 'MOROSO'

const tags = (n: number) => `${n} ${n === 1 ? 'TAG' : 'TAGs'}`

/**
 * "Cubre 3 TAGs: 2 de Laura y 1 de Jorge." · "Cubre 2 TAGs de Laura." · "Todavía no cubre ningún TAG."
 * `titulares`: el nombre del titular de cada TAG cubierto, en el orden en que se muestran.
 */
export function textoDeCobertura(titulares: string[]): string {
  if (titulares.length === 0) return 'Todavía no cubre ningún TAG.'
  const porTitular = new Map<string, number>()
  for (const t of titulares) porTitular.set(t, (porTitular.get(t) ?? 0) + 1)
  if (porTitular.size === 1) return `Cubre ${tags(titulares.length)} de ${titulares[0]}.`
  const partes = [...porTitular].map(([t, n]) => `${n} de ${t}`)
  return `Cubre ${tags(titulares.length)}: ${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}.`
}

/** Advertencia de la confirmación a Por casa (P-13) según el conteo de `GET /configuracion/modalidad/impacto`. */
export function advertenciaPorCasa(disparejas: number | 'contando' | null): { titulo: string; cuerpo: string } {
  const cuerpo = (atrasados: boolean) =>
    `Al guardar, cada casa queda pagada hasta el mes más reciente entre los TAGs de sus residentes y todos esos TAGs toman esa fecha${atrasados ? ': los que iban atrasados quedan al corriente con su casa' : ''}. Desde ese momento la caja cobra la cuota de la casa y los TAGs de residentes ya no pagan mensualidad propia.`
  if (disparejas === 'contando') return { titulo: 'Contando las casas con TAGs disparejos…', cuerpo: cuerpo(true) }
  if (disparejas === null) return { titulo: 'Algunas casas pueden tener TAGs con pagos distintos; cada casa arrancará con el más reciente.', cuerpo: cuerpo(true) }
  if (disparejas === 0) return { titulo: 'Cada casa arranca pagada hasta el mes de sus TAGs.', cuerpo: cuerpo(false) }
  if (disparejas === 1) return { titulo: '1 casa tiene TAGs con pagos distintos; arrancará con el más reciente.', cuerpo: cuerpo(true) }
  return { titulo: `${disparejas} casas tienen TAGs con pagos distintos; cada casa arrancará con el más reciente.`, cuerpo: cuerpo(true) }
}

/** Pie de la tarjeta "TAG nuevo" en una casa (P-4, P-7): cómo nace según la casa después del ticket. */
export function textoDeTagNuevoEnCasa(estadoNuevo: string, pagadoHastaNuevo: string | null): string {
  if (estadoNuevo === 'SUSPENDER') return 'Se cobra solo el plástico. Nace como Moroso, igual que su casa, y no entra en la carga hasta que se pague la cuota.'
  if (estadoNuevo === 'MOROSO') return 'Se cobra solo el plástico. Nace con el estado de su casa (Al corriente) y entra en la siguiente carga.'
  if (pagadoHastaNuevo === null) return 'Se cobra solo el plástico. Nace sin pagos como su casa y no entra en la carga hasta que se pague la cuota.'
  return `Se cobra solo el plástico. Nace pagado hasta ${formatoMes(pagadoHastaNuevo)} con su casa y entra en la siguiente carga.`
}

/**
 * "Pagado hasta feb 2027 · sigue en la carga" de cada TAG de la casa en la Confirmación (spec 008, pantalla 5). Spec 036: si el ticket
 * reactivó la casa (`reanudada`), sus TAGs estaban fuera de la carga aunque no debieran; y al reabrir un ticket (`reabierto`) la carga ya
 * no se menciona, porque pudo cambiar.
 */
export function textoDeTagEnConfirmacion(estadoAntes: string | null, estadoAhora: string, pagadoHasta: string | null, { reanudada = false, reabierto = false } = {}): string {
  const hasta = pagadoHasta ? `Pagado hasta ${formatoMes(pagadoHasta)}` : 'Sin pagos'
  if (reabierto) return hasta
  const entra = entraConEstado(estadoAhora)
  const carga = estadoAntes === null
    ? (entra ? 'entra en la siguiente carga' : 'no entra en la siguiente carga')
    : entra ? (entraConEstado(estadoAntes) && !reanudada ? 'sigue en la carga' : 'vuelve a la siguiente carga') : 'sale en la siguiente carga'
  return `${hasta} · ${carga}`
}

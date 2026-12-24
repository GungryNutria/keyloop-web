import { sumarMeses } from '../../lib/meses'
import { tieneAdeudo } from '../../lib/suspension'
import type { Ficha, Propuesta } from './datos'

/**
 * Spec 026 (R1): a quien tiene algo vencido solo se le vende otro TAG si lo paga en el mismo cobro (422 `ADEUDO_VENCIDO`), así que
 * "Agregar TAG" trae esos renglones de la propuesta, los mismos que "Cobrar". No cuenta quien está dentro de su plazo (R2) ni el TAG
 * que nunca ha pagado (decisión del Chief). Los suspendidos, cancelados, sin cobro y cubiertos por su casa no vienen en la propuesta.
 */
export const renglonesVencidos = (renglones: Propuesta['renglones'], tags: Pick<Ficha['tags'][number], 'id' | 'pagadoHasta'>[], periodoEnCurso: string): Propuesta['renglones'] =>
  renglones.filter((r) => {
    // El ciclo escolar no trae el mes en que empieza: su pagado hasta sale de la ficha.
    const pagadoHasta = r.estadoActual === 'SIN_PAGO' ? null : r.desdeMes ? sumarMeses(r.desdeMes, -1) : tags.find((t) => t.id === r.tagId)?.pagadoHasta ?? null
    return pagadoHasta !== null && tieneAdeudo({ pagadoHasta, estadoCobranza: r.estadoActual }, periodoEnCurso)
  })

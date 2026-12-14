import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { formatoMoneda } from '../../lib/formato'

// Descuento libre del cobro (spec 006, R-2/R-3): del total o por TAG, en centavos y con justificación. La cuenta y los
// topes los hace la API; aquí solo se arma el cuerpo, se valida lo obligatorio y se reparten los errores 422 por campo.

export type DescuentoBorrador = components['schemas']['DescuentoBorradorDto']
export type Alcance = DescuentoBorrador['alcance']
export const LARGO_JUSTIFICACION = 300

/** Un TAG del ticket que puede llevar descuento: tiene renglón mensual, anual o ciclo (la reposición no cuenta). */
export interface TagElegible {
  /** Clave estable de la fila del cobro. */
  clave: string
  numero: string
  /** Cómo lo nombra la API: id del TAG o su posición entre los TAGs nuevos. */
  ref: { tagId: string } | { tagIndiceAlta: number }
  /** "Mensualidad, 3 meses", "Anualidad", "Ciclo escolar". */
  detalle: string
  /** Lo que cobra el TAG antes del descuento, si ya hay vista previa. */
  importeCentavos: number | null
}

/** El descuento ya aplicado al cobro: por TAG se guarda por clave de fila para sobrevivir a cambios de meses. */
export interface DescuentoAplicado {
  alcance: Alcance
  montoCentavos: number
  tags: { clave: string; montoCentavos: number }[]
  motivo: string
}

export interface ErroresDescuento {
  monto?: string
  tags?: string
  porTag?: Record<string, string>
  motivo?: string
  general?: string
}

/** El TAG al que apunta `detalles` de un 422: `tagId` si ya existe, `tagIndiceAlta` si es del alta. */
function tagDeDetalles(detalles: Record<string, unknown> | undefined, elegibles: TagElegible[]): TagElegible | undefined {
  const { tagId, tagIndiceAlta } = detalles ?? {}
  if (typeof tagId === 'string') return elegibles.find((t) => 'tagId' in t.ref && t.ref.tagId === tagId)
  if (typeof tagIndiceAlta === 'number') return elegibles.find((t) => 'tagIndiceAlta' in t.ref && t.ref.tagIndiceAlta === tagIndiceAlta)
  return undefined
}

/** Los TAGs del descuento que siguen en el ticket; si ya no queda ninguno, no hay descuento por TAG. */
export function tagsVigentes(d: DescuentoAplicado, elegibles: TagElegible[]) {
  return d.tags.flatMap((x) => {
    const t = elegibles.find((e) => e.clave === x.clave)
    return t ? [{ ...t, montoCentavos: x.montoCentavos }] : []
  })
}

export function totalDeDescuento(d: DescuentoAplicado, elegibles: TagElegible[]): number {
  return d.alcance === 'total' ? d.montoCentavos : tagsVigentes(d, elegibles).reduce((s, t) => s + t.montoCentavos, 0)
}

/** El `descuento` del borrador de cobro, o `undefined` si no hay (o si sus TAGs ya no están en el ticket). */
export function cuerpoDeDescuento(d: DescuentoAplicado | null, elegibles: TagElegible[]): DescuentoBorrador | undefined {
  if (!d) return undefined
  if (d.alcance === 'total') return { alcance: 'total', montoCentavos: d.montoCentavos, motivo: d.motivo }
  const tags = tagsVigentes(d, elegibles)
  if (tags.length === 0) return undefined
  return { alcance: 'tags', tags: tags.map((t) => ({ ...t.ref, montoCentavos: t.montoCentavos })), motivo: d.motivo }
}

const sinErrores = (e: ErroresDescuento) => !e.monto && !e.tags && !e.motivo && !e.general && Object.keys(e.porTag ?? {}).length === 0
export const hayErrores = (e: ErroresDescuento) => !sinErrores(e)

/** Lo obligatorio antes de preguntar a la API: monto > 0, al menos un TAG y la justificación. */
export function validarDescuento(d: DescuentoAplicado, elegibles: TagElegible[]): ErroresDescuento {
  const e: ErroresDescuento = {}
  if (d.alcance === 'total' && !(d.montoCentavos > 0)) e.monto = 'Escribe el monto del descuento.'
  if (d.alcance === 'tags') {
    if (d.tags.length === 0) e.tags = 'Elige al menos un TAG.'
    const porTag: Record<string, string> = {}
    for (const x of d.tags) {
      if (!(x.montoCentavos > 0)) porTag[x.clave] = `Escribe el descuento para ${elegibles.find((t) => t.clave === x.clave)?.numero ?? 'este TAG'}.`
    }
    if (Object.keys(porTag).length) e.porTag = porTag
  }
  if (!d.motivo.trim()) e.motivo = 'Escribe la justificación del descuento.'
  return e
}

/** Mensaje de la API cuando falta la justificación del descuento; el MOTIVO_REQUERIDO del ajuste trae otro y sale antes. */
const MOTIVO_DEL_DESCUENTO = 'El descuento necesita una justificación.'
const EXCEDE_TOTAL = 'El descuento no puede pasar de lo que se cobra antes de IVA ni dejar el total en $0.'

/** Reparte un 422 de la vista previa en el campo que lo causó (mockup 04); `null` si el error no es del descuento. */
export function erroresDeApi(error: unknown, alcance: Alcance, elegibles: TagElegible[]): ErroresDescuento | null {
  if (!(error instanceof ErrorDeApi)) return null
  const { codigo, mensaje, detalles } = error.error
  const maximo = typeof detalles?.maximoCentavos === 'number' ? detalles.maximoCentavos : null
  const tag = tagDeDetalles(detalles, elegibles)
  if (codigo === 'MOTIVO_REQUERIDO') return mensaje === MOTIVO_DEL_DESCUENTO ? { motivo: 'Escribe la justificación del descuento.' } : { general: mensaje }
  if (codigo === 'DESCUENTO_TAG_INVALIDO') return tag ? { porTag: { [tag.clave]: mensaje } } : { general: mensaje }
  if (codigo === 'DESCUENTO_EXCEDE') {
    const prefijo = maximo !== null ? `Máximo ${formatoMoneda(maximo)}. ` : ''
    if (tag) return { porTag: { [tag.clave]: `${prefijo}${mensaje}` } }
    const texto = `${prefijo}${EXCEDE_TOTAL}`
    return alcance === 'total' ? { monto: texto } : { general: texto }
  }
  return null
}

/** Aviso del talón cuando un cambio posterior del cobro deja el descuento arriba del tope (mockup 06). */
export function avisoDeExceso(error: unknown): string | null {
  if (!(error instanceof ErrorDeApi) || !['DESCUENTO_EXCEDE', 'DESCUENTO_TAG_INVALIDO'].includes(error.error.codigo)) return null
  const maximo = error.error.detalles?.maximoCentavos
  return typeof maximo === 'number'
    ? `El descuento ya pasa del máximo (${formatoMoneda(maximo)}) con los cambios del cobro. Edita o quita el descuento.`
    : `${error.error.mensaje} Edita o quita el descuento.`
}

import { ErrorDeApi } from '../../api/errores'
import { DOCUMENTO, ORDEN, type Clase, type Documento, type DocumentosAlta, type Requerido } from '../documentos/textos'

// Spec 050 (F1), paso 4 «Documentos» del alta (docs/diseno/050/spec, secciones 3, 5, 7 y 8). Sin DOM.

/** Enmienda A4: hasta 5 adicionales, cada uno con su descripción. */
export const TOPE_ADICIONALES = 5
export const MAX_DESCRIPCION = 40

/** «la INE, el comprobante y el contrato» */
const enLista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`)
const nombres = (cs: readonly Clase[]) => enLista(cs.map((c) => DOCUMENTO[c].el))

/** `vencio`: estaba subido y la API lo borró a las 24 horas; `sobra`: ya no se pide (dejó de ser inquilino), no pasa a la ficha. */
export type EstadoDelRenglon = 'falta' | 'vencio' | 'listo' | 'sobra'
export interface RenglonDelAlta { clase: Requerido; doc: Documento | null; estado: EstadoDelRenglon }

/** Los que se piden, en su orden, y al final lo subido que ya no se pide. `vencidos`: lo que marcó la API en la ancla que venció. */
export function renglonesDelAlta(d: DocumentosAlta, vencidos: readonly Clase[]): RenglonDelAlta[] {
  const suyo = (c: Requerido) => d.documentos.find((x) => x.clase === c) ?? null
  const pedidos = ORDEN.filter((c) => d.requeridos.includes(c)).map((clase): RenglonDelAlta => {
    const doc = suyo(clase)
    return { clase, doc, estado: doc ? 'listo' : vencidos.includes(clase) ? 'vencio' : 'falta' }
  })
  const sobran = ORDEN.filter((c) => !d.requeridos.includes(c)).flatMap((clase): RenglonDelAlta[] => {
    const doc = suyo(clase)
    return doc ? [{ clase, doc, estado: 'sobra' }] : []
  })
  return [...pedidos, ...sobran]
}

export const adicionalesDe = (d: DocumentosAlta): Documento[] => d.documentos.filter((x) => x.clase === 'adicional')
export const nombreDelAdicional = (x: Documento): string => x.descripcion?.trim() || DOCUMENTO.adicional.titulo

/** Para el Resumen: lo que pasa a la ficha al confirmar. A quien no es residente no se le liga lo pedido a un residente. */
export function vanALaFicha(d: DocumentosAlta, residente: boolean): string[] {
  const pedidos = residente ? ORDEN.filter((c) => d.requeridos.includes(c) && d.documentos.some((x) => x.clase === c)).map((c) => DOCUMENTO[c].titulo) : []
  return [...pedidos, ...adicionalesDe(d).map(nombreDelAdicional)]
}

/** La ancla ya es de un alta que sí se guardó (409 `ALTA_YA_REGISTRADA`): no se estrena otra, que daría un segundo titular. Texto aprobado por el Chief. */
export const YA_SE_GUARDO = 'Esta alta ya se guardó.'
export const VER_AL_TITULAR = 'Ver al titular'

/** La ancla venció con adicionales: la API dice que había (`vencidos`), no cuántos. */
export const ADICIONALES_VENCIDOS = 'Los adicionales que se subieron vencieron a las 24 horas y se borraron. Súbelos otra vez si hacen falta.'

export const ESPERA_SUBIDA = 'Espera a que termine de subir.'
export const NO_SE_GUARDAN = 'No se puede seguir: los documentos no se pueden guardar ahora.'

/** Lo que dice junto a Siguiente cuando no se puede seguir; `null` si se puede. Primero lo que se sube, luego el almacén, luego lo que falta. */
export function motivoDeBloqueo({ subiendo, caido, residente, faltan }: { subiendo: boolean; caido: boolean; residente: boolean; faltan: readonly Clase[] }): string | null {
  if (subiendo) return ESPERA_SUBIDA
  if (!residente) return null
  if (caido) return NO_SE_GUARDAN
  return faltan.length > 0 ? `Para seguir, sube ${nombres(faltan)}.` : null
}

/** 503 de la API: no hay dónde guardar. Es de toda la privada, no de un renglón. */
export const esAlmacenCaido = (e: unknown): boolean => e instanceof ErrorDeApi && e.error.codigo === 'ALMACEN_NO_DISPONIBLE'

/** 422 `DOCUMENTOS_REQUERIDOS` al dar de alta: lo que falta (`detalles.faltan`); `null` si es otro error. */
export function faltanAlDarDeAlta(e: unknown): Clase[] | null {
  if (!(e instanceof ErrorDeApi) || e.error.codigo !== 'DOCUMENTOS_REQUERIDOS') return null
  const f = e.error.detalles?.faltan
  return Array.isArray(f) ? f.filter((c): c is Clase => typeof c === 'string' && c in DOCUMENTO) : []
}

const queFalta = (faltan: readonly Clase[]) => {
  const varios = faltan.length !== 1
  return `${varios ? 'faltan' : 'falta'} ${faltan.length ? nombres(faltan) : 'documentos'}. Lo subido se guarda 24 horas. Vuelve a Documentos para ${varios ? 'subirlos' : 'subirlo'}.`
}
/** En el cobro (frame 13). */
export const rechazoDelCobro = (faltan: readonly Clase[]) => `No se guardó el alta y no se cobró nada: ${queFalta(faltan)}`
/** En el Resumen de un alta sin TAG (frame 15), bajo «No se guardó el alta.». */
export const rechazoSinTag = (faltan: readonly Clase[]) => {
  const t = queFalta(faltan)
  return t.charAt(0).toUpperCase() + t.slice(1)
}

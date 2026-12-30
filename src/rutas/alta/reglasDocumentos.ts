import { ErrorDeApi } from '../../api/errores'
import { enLista, FIRMA, type ClaseFirma, type Pendiente } from '../firmas/textos'
import { adicionalesDe, DOCUMENTO, nombreDelAdicional, ORDEN, type Clase, type Documento, type DocumentosAlta, type Requerido } from '../documentos/textos'

// Spec 050, pasos «Documentos» (F1, docs/diseno/050/spec, secciones 3, 5, 7 y 8) y «Firmas» (F2, docs/diseno/050-f2/spec) del alta. Sin DOM.

/** Cuánto se guarda lo que no se termina: por caja y en un pre-registro (spec 051). */
export const HORAS_ALTA = 24
export const HORAS_PRE_REGISTRO = 48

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

/** A quién se le piden firmas, como `firmaDocumentos` de keyloop-api. Solo para contar los pasos antes de leer la lista; después manda ella. */
const FIRMAN: readonly string[] = ['residente', 'proveedor', 'escolar']
export const firmaEnElAlta = (tipo: string): boolean => FIRMAN.includes(tipo)

const porFirmar = (cs: readonly { clase: ClaseFirma }[]) => `falta firmar ${enLista(cs.map((c) => FIRMA[c.clase].el))}.`
/** Junto a Siguiente en «Firmas»; `null` si se puede seguir. */
export const motivoSinFirmas = (caido: boolean, pendientes: readonly Pick<Pendiente, 'clase'>[]): string | null =>
  (caido ? 'No se puede seguir: las firmas no se pueden guardar ahora.' : pendientes.length > 0 ? `Para seguir, ${porFirmar(pendientes)}` : null)

/** Lo que faltó al dar de alta: por subir y por firmar. */
export interface Faltantes { documentos: Clase[]; firmas: { clase: ClaseFirma }[] }

/** 422 `DOCUMENTOS_REQUERIDOS` al dar de alta: `detalles.faltan` y `detalles.firmas`; `null` si es otro error. */
export function faltanAlDarDeAlta(e: unknown): Faltantes | null {
  if (!(e instanceof ErrorDeApi) || e.error.codigo !== 'DOCUMENTOS_REQUERIDOS') return null
  const { faltan, firmas } = e.error.detalles ?? {}
  return {
    documentos: Array.isArray(faltan) ? faltan.filter((c): c is Clase => typeof c === 'string' && c in DOCUMENTO) : [],
    firmas: Array.isArray(firmas) ? (firmas as ({ clase?: unknown } | null)[]).filter((f): f is { clase: ClaseFirma } => typeof f?.clase === 'string' && f.clase in FIRMA) : [],
  }
}
/** A dónde se regresa: si también faltan documentos, ganan; al llegar a «Firmas» se pide lo suyo. */
export const pasoQueFalta = (f: Faltantes): 'Documentos' | 'Firmas' => (f.documentos.length === 0 && f.firmas.length > 0 ? 'Firmas' : 'Documentos')

const queFalta = (f: Faltantes, horas: number) => {
  if (pasoQueFalta(f) === 'Firmas') return `${porFirmar(f.firmas)} Vuelve a Firmas.`
  const faltan = f.documentos
  const varios = faltan.length !== 1
  return `${varios ? 'faltan' : 'falta'} ${faltan.length ? nombres(faltan) : 'documentos'}. Lo subido se guarda ${horas} horas. Vuelve a Documentos para ${varios ? 'subirlos' : 'subirlo'}.`
}
/** En el cobro (frame 13). */
export const rechazoDelCobro = (faltan: Faltantes, horas = HORAS_ALTA) => `No se guardó el alta y no se cobró nada: ${queFalta(faltan, horas)}`
/** En el Resumen de un alta sin TAG (frame 15), bajo «No se guardó el alta.». */
export const rechazoSinTag = (faltan: Faltantes, horas = HORAS_ALTA) => {
  const t = queFalta(faltan, horas)
  return t.charAt(0).toUpperCase() + t.slice(1)
}

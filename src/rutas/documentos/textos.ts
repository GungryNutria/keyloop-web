import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { formatoFechaHora } from '../../lib/formato'

// Spec 045 (docs/diseno/045, secciones 3, 4 y 8). Sin DOM.

type Lista = components['schemas']['DocumentosTitularDto']
type Pendiente = Lista['firmasPendientes'][number]
/** Lo que falta en una API anterior: `enlaceFirma` sin la firma en el celular (ahí no se ofrece) y `motivo` sin las firmas del alta (spec 050, F2). */
export type ListaDeDocumentos = Omit<Lista, 'enlaceFirma' | 'firmasPendientes'> & Partial<Pick<Lista, 'enlaceFirma'>> & { firmasPendientes: (Omit<Pendiente, 'motivo'> & Partial<Pick<Pendiente, 'motivo'>>)[] }
export type Documento = ListaDeDocumentos['documentos'][number]
export type Clase = Documento['clase']
/** Spec 050: la lista del alta, antes de que exista el titular. */
export type DocumentosAlta = components['schemas']['DocumentosAltaDto']
/** Los que se pueden pedir; el adicional nunca se pide (enmienda A4). */
export type Requerido = Lista['requeridos'][number]

export const MAX_FOTOS = 20
export const MAX_PDF = 10 * 1024 * 1024

interface Textos { titulo: string; ayuda: string; /** «la INE»: para decir qué se sube, se abre o se elimina. */ el: string; /** «Fotos de la INE». */ del: string }
export const DOCUMENTO: Record<Clase, Textos> = {
  ine: { titulo: 'INE', ayuda: 'Por los dos lados', el: 'la INE', del: 'de la INE' },
  comprobante_domicilio: { titulo: 'Comprobante de domicilio', ayuda: 'Agua, luz, predial o escritura', el: 'el comprobante', del: 'del comprobante de domicilio' },
  contrato_arrendamiento: { titulo: 'Contrato de arrendamiento', ayuda: 'Completo y firmado', el: 'el contrato', del: 'del contrato de arrendamiento' },
  // Spec 050 (A4): cada uno se nombra con su descripción; esto solo es por si llega sin ella.
  adicional: { titulo: 'Archivo adicional', ayuda: 'Opcional', el: 'el archivo', del: 'del archivo' },
}
/** Los que se piden, en su orden. Los adicionales van en su propia sección. */
export const ORDEN: Requerido[] = ['ine', 'comprobante_domicilio', 'contrato_arrendamiento']

export interface Renglon { clase: Clase; doc: Documento | null; falta: boolean }

/** Spec 050 (enmienda A4): hasta 5 adicionales por persona, en el alta y en la ficha, cada uno con su descripción. */
export const TOPE_ADICIONALES = 5
export const MAX_DESCRIPCION = 40
export const adicionalesDe = (d: { documentos: Documento[] }): Documento[] => d.documentos.filter((x) => x.clase === 'adicional')
export const nombreDelAdicional = (x: Documento): string => x.descripcion?.trim() || DOCUMENTO.adicional.titulo
/** Lo que se le pide y lo que ya tiene, aunque hoy no se le pida (p. ej. el contrato de quien dejó de rentar). */
export const renglones = (d: ListaDeDocumentos): Renglon[] => ORDEN.flatMap((clase) => {
  const doc = d.documentos.find((x) => x.clase === clase) ?? null
  return doc || d.requeridos.includes(clase) ? [{ clase, doc, falta: d.faltan.includes(clase) }] : []
})

/** Lo que falta subir y lo que falta firmar. */
export const cuantosFaltan = (d: ListaDeDocumentos): number => d.faltan.length + d.firmasPendientes.length

const cuanto = (d: Documento) => (d.paginas === null ? 'PDF' : `${d.paginas} ${d.paginas === 1 ? 'foto' : 'fotos'}`)
/** «2 fotos · 27 dic 2026, 11:28» */
export const textoDelSubidoSinQuien = (d: Documento, zona?: string): string => `${cuanto(d)} · ${formatoFechaHora(d.subidoEn, zona)}`
/** Lo que la persona subió en su celular (spec 051) trae en `subidoPor` a quien hizo el QR: no se dice, porque no fue esa persona. */
export const quienLoSubio = (d: Documento): string => (d.enSuCelular ? 'en su celular' : d.subidoPor.nombre)
/** Los renglones del visor. */
export const filasDelSubido = (d: Documento, zona?: string): [string, string][] => [
  ['Subido', formatoFechaHora(d.subidoEn, zona)], d.enSuCelular ? ['Dónde', 'En su celular'] : ['Lo subió', d.subidoPor.nombre], ...(d.paginas !== null ? [['Fotos', String(d.paginas)] as [string, string]] : []),
]
/** «2 fotos · 27 dic 2026, 11:28 · caja.norte» */
export const textoDelSubido = (d: Documento, zona?: string): string => `${textoDelSubidoSinQuien(d, zona)} · ${quienLoSubio(d)}`
/** «27 dic 2026» */
export const diaDe = (iso: string, zona?: string): string => formatoFechaHora(iso, zona).split(',')[0]!

/** 503 de la API: no hay dónde guardar. Es de toda la privada, no de un renglón. */
export const esAlmacenCaido = (e: unknown): boolean => e instanceof ErrorDeApi && e.error.codigo === 'ALMACEN_NO_DISPONIBLE'

export interface Fallo { texto: string; /** Volver a mandar lo mismo puede servir. */ reintenta: boolean; /** Cuál no se puede leer, contando desde 1. */ foto: number | null; /** Se perdió la respuesta: pudo guardarse. Repetir lo mismo no lo duplica. */ dudoso: boolean }
export const DEMASIADAS = `Son más de ${MAX_FOTOS} fotos. Quita algunas o sube un PDF.`
const PRUEBA = 'Prueba con «Tomar fotos».'
const DE_CODIGO: Record<string, string> = {
  ARCHIVO_DEMASIADO_GRANDE: `El archivo pesa más de 10 MB. ${PRUEBA}`,
  PDF_CON_CONTRASENA: `El PDF está protegido con contraseña. ${PRUEBA}`,
  PDF_INVALIDO: `El archivo no se puede leer. ${PRUEBA}`,
  DEMASIADAS_FOTOS: DEMASIADAS,
  DOCUMENTO_YA_EXISTE: 'Otra persona ya lo subió. La lista está al día.',
  DOCUMENTO_CAMBIO: 'El que ibas a reemplazar ya no está. La lista está al día.',
}
/** Un HEIC solo lo lee Safari: en otro navegador, repetirlo no sirve. */
export const fotoIlegible = (n: number, heic = false) => (heic ? `La foto ${n} es HEIC y este navegador no la lee. Usa un JPG o sube un PDF.` : `La foto ${n} no se puede leer. Repítela para poder subir.`)
/** «No se subió la INE.», solo si se sabe. */
export const tituloDelFallo = (f: Fallo, el: string): string => (f.dudoso ? `No sabemos si se subió ${el}.` : `No se subió ${el}.`)

/** Por qué no se subió y qué hacer. */
export function falloDeSubida(e: unknown, que: 'pdf' | 'fotos'): Fallo {
  const fijo = (texto: string): Fallo => ({ texto, reintenta: false, foto: null, dudoso: false })
  if (e instanceof ErrorDeApi && e.estado > 0 && e.estado < 500) {
    const { codigo, detalles } = e.error
    if (codigo === 'SUBIDAS_OCUPADAS') return { texto: 'Se están subiendo otros documentos. Intenta en un momento.', reintenta: true, foto: null, dudoso: false }
    if (codigo === 'FOTO_INVALIDA' && typeof detalles?.foto === 'number') return { ...fijo(fotoIlegible(detalles.foto)), foto: detalles.foto }
    // El proxy también corta por tamaño, sin el formato de la API.
    return fijo(DE_CODIGO[e.estado === 413 ? 'ARCHIVO_DEMASIADO_GRANDE' : codigo] ?? e.message)
  }
  const siguen = que === 'fotos' ? 'Tus fotos siguen aquí.' : ''
  // Sin almacén no se guarda nada. Con cualquier otra falla, la respuesta pudo perderse después de guardar.
  const dudoso = !esAlmacenCaido(e)
  return { texto: (dudoso ? [siguen, 'Reintenta: no se sube dos veces.'] : ['No se pudo subir.', siguen]).filter(Boolean).join(' '), reintenta: true, foto: null, dudoso }
}

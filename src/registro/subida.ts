import { ErrorDeApi } from '../api/errores'
import type { Archivos } from '../lib/enviarFormulario'
import type { Seguimiento } from '../rutas/documentos/datos'
import { falloDeSubida, type Fallo } from '../rutas/documentos/textos'
import { subir, type ClaseDocumento, type Vista } from './api'
import { textoDeEspera } from './textos'

// Spec 051: subir un documento desde el celular, donde la red se corta y la API recibe de uno en uno.

/** Cada cuánto se vuelve a pedir lugar, y cuántas veces antes de decirlo. */
export const ESPERA_MS = 10_000
export const VUELTAS = 6
const OCUPADAS = 'Hay muchas personas subiendo. Espera un momento'

const codigoDe = (e: unknown): string => (e instanceof ErrorDeApi ? e.error.codigo : '')
export const esTope = (e: unknown): boolean => codigoDe(e instanceof NoSeSubio ? e.causa : e) === 'SUBIDAS_AGOTADAS'
/** Ya se leyó la lista: es seguro que no quedó guardado. */
export class NoSeSubio extends Error {
  readonly causa: unknown
  constructor(causa: unknown) { super('No se subió'); this.causa = causa }
}

/** Con estos el archivo pudo quedar guardado, o la lista de la pantalla ya no es la de ahora. */
const POR_REVISAR = new Set(['SOLICITUD_CORTADA', 'DOCUMENTO_YA_EXISTE', 'DOCUMENTO_CAMBIO', 'SUBIDAS_AGOTADAS', 'REGISTRO_TERMINADO'])
const hayQueRevisar = (e: unknown): boolean => e instanceof ErrorDeApi && codigoDe(e) !== 'ALMACEN_NO_DISPONIBLE' && (e.estado === 0 || e.estado >= 500 || POR_REVISAR.has(codigoDe(e)))

const esperar = (ms: number, senal?: AbortSignal) => new Promise<void>((listo, mal) => {
  const cancelar = () => { clearTimeout(t); mal(new DOMException('Se canceló la subida.', 'AbortError')) }
  const t = setTimeout(() => { senal?.removeEventListener('abort', cancelar); listo() }, ms)
  senal?.addEventListener('abort', cancelar, { once: true })
})

/**
 * Sube y contesta cómo quedó el registro. Sin lugar, conserva el archivo y vuelve a intentar cada 10 segundos, con límite. Si la respuesta se perdió,
 * pregunta antes de decir que falló (`releer`).
 */
export async function subirConCuidado(token: string, campos: { clase: ClaseDocumento; reemplaza?: string }, archivos: Archivos, x: Seguimiento, releer: () => Promise<Vista>): Promise<Vista> {
  for (let vuelta = 0; ; vuelta++) {
    try {
      return await subir(token, campos, archivos, x)
    } catch (e) {
      if (x.senal?.aborted) throw e
      if (codigoDe(e) === 'SUBIDAS_OCUPADAS' && vuelta < VUELTAS) {
        x.onEspera?.(`${OCUPADAS}: lo volvemos a intentar solos.`)
        const pide = (e as ErrorDeApi).error.detalles?.reintentarEn
        await esperar(Math.max(ESPERA_MS, typeof pide === 'number' ? pide * 1000 : 0), x.senal)
        x.onEspera?.(null)
        continue
      }
      if (!hayQueRevisar(e)) throw e
      const v = await releer().catch((y: unknown) => { throw y instanceof ErrorDeApi ? e : y })
      const doc = v.documentos.subidos.find((d) => d.clase === campos.clase)
      // Con estos dos, el que está es otro archivo.
      const esOtro = codigoDe(e) === 'DOCUMENTO_YA_EXISTE' || codigoDe(e) === 'DOCUMENTO_CAMBIO'
      if (v.estado === 'terminado' || (!esOtro && doc && doc.id !== campos.reemplaza)) return v
      throw new NoSeSubio(e)
    }
  }
}

/** Por qué no se subió y qué hacer, para quien lo hace desde su casa. */
export function falloDelRegistro(x: unknown, que: 'pdf' | 'fotos'): Fallo {
  const e = x instanceof NoSeSubio ? x.causa : x
  const fijo = (texto: string, reintenta: boolean): Fallo => ({ texto, reintenta, foto: null, dudoso: false })
  const codigo = codigoDe(e)
  if (codigo === 'SUBIDAS_OCUPADAS') return fijo(`${OCUPADAS} y reintenta.`, true)
  if (codigo === 'DEMASIADOS_INTENTOS') return fijo(`Demasiados intentos. ${textoDeEspera(e)}`, true)
  if (codigo === 'DOCUMENTO_YA_EXISTE') return fijo('Ya habías subido uno. Si quieres cambiarlo, toca Reemplazar.', false)
  if (codigo === 'DOCUMENTO_CAMBIO') return fijo('Ya lo habías cambiado. Si quieres cambiarlo otra vez, toca Reemplazar.', false)
  if (codigo === 'SUBIDAS_AGOTADAS') return fijo('Ya no se pueden subir más archivos con este enlace. Pide ayuda en la caja.', false)
  if (codigo === 'DOCUMENTO_NO_APLICA') return fijo('Ya no hace falta este documento.', false)
  if (x instanceof NoSeSubio) return fijo(que === 'fotos' ? 'Tus fotos siguen aquí. Revisa tu internet y reintenta.' : 'Revisa tu internet y reintenta. Si vuelve a fallar, prueba con «Tomar fotos»: pesan menos.', true)
  return falloDeSubida(e, que)
}

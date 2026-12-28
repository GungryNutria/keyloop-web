import { ELEGIR_PRIVADA, eventosApi, NO_AUTENTICADO } from '../api/cliente'
import { comoErrorDeApi, errorDeRed } from '../api/errores'

const cancelado = () => new DOMException('Se canceló la subida.', 'AbortError')

/**
 * Sube un formulario con archivos. Con XMLHttpRequest y no `fetch`, que no dice cuánto va subido. `onAvance`: de 0 a 1. Al cancelar rechaza con un
 * `AbortError`; quien llama vuelve a leer, porque la API pudo guardarlo antes de enterarse.
 */
export function subirFormulario(ruta: string, cuerpo: FormData, { onAvance, senal }: { onAvance?: (parte: number) => void; senal?: AbortSignal } = {}): Promise<unknown> {
  return new Promise((listo, mal) => {
    if (senal?.aborted) { mal(cancelado()); return }
    const x = new XMLHttpRequest()
    const abortar = () => x.abort()
    const fin = (f: () => void) => { senal?.removeEventListener('abort', abortar); f() }
    x.upload.onprogress = (e) => { if (e.lengthComputable && e.total > 0) onAvance?.(e.loaded / e.total) }
    x.onerror = () => fin(() => mal(errorDeRed()))
    x.onabort = () => fin(() => mal(cancelado()))
    x.onload = () => fin(() => {
      let r: unknown
      try { r = JSON.parse(x.responseText) } catch { r = undefined }
      if (x.status >= 200 && x.status < 300 && r !== undefined) { listo(r); return }
      const e = comoErrorDeApi(x.status, r)
      // Lo mismo que hace `cliente.ts` con las demás llamadas.
      if (x.status === 401) eventosApi.dispatchEvent(new Event(NO_AUTENTICADO))
      else if (e.error.codigo === 'ELEGIR_PRIVADA') eventosApi.dispatchEvent(new Event(ELEGIR_PRIVADA))
      mal(e)
    })
    senal?.addEventListener('abort', abortar)
    x.open('POST', ruta)
    x.send(cuerpo)
  })
}

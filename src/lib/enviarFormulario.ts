import { comoErrorDeApi, errorDeRed } from '../api/errores'

const cancelado = () => new DOMException('Se canceló la subida.', 'AbortError')
export interface OpcionesDeEnvio { /** De 0 a 1. */ onAvance?: (parte: number) => void; senal?: AbortSignal; cabeceras?: Record<string, string>; /** Colgada más de esto, es como quedarse sin red. */ topeMs?: number }

/**
 * Manda un formulario con archivos. Con XMLHttpRequest y no `fetch`, que no dice cuánto va subido. Al cancelar rechaza con un `AbortError`; quien llama
 * vuelve a leer, porque la API pudo guardarlo antes de enterarse. No sabe nada de la sesión: la caja usa `subirFormulario`.
 * XMLHttpRequest manda las cookies del mismo origen y no se puede evitar (`credentials: 'omit'` solo existe en `fetch`); en las rutas públicas la API las ignora.
 */
export function enviarFormulario(ruta: string, cuerpo: FormData, { onAvance, senal, cabeceras = {}, topeMs = 0 }: OpcionesDeEnvio = {}): Promise<unknown> {
  return new Promise((listo, mal) => {
    if (senal?.aborted) { mal(cancelado()); return }
    const x = new XMLHttpRequest()
    const abortar = () => x.abort()
    const fin = (f: () => void) => { senal?.removeEventListener('abort', abortar); f() }
    x.upload.onprogress = (e) => { if (e.lengthComputable && e.total > 0) onAvance?.(e.loaded / e.total) }
    x.onerror = x.ontimeout = () => fin(() => mal(errorDeRed()))
    x.onabort = () => fin(() => mal(cancelado()))
    x.onload = () => fin(() => {
      let r: unknown
      try { r = JSON.parse(x.responseText) } catch { r = undefined }
      if (x.status >= 200 && x.status < 300 && r !== undefined) listo(r)
      else mal(comoErrorDeApi(x.status, r))
    })
    senal?.addEventListener('abort', abortar)
    x.open('POST', ruta)
    x.timeout = topeMs
    for (const [k, v] of Object.entries(cabeceras)) x.setRequestHeader(k, v)
    x.send(cuerpo)
  })
}

export type Archivos = { pdf: Blob } | { fotos: Blob[] }
/** Un PDF o las fotos de un documento. El archivo va con un nombre fijo: el original puede traer el de la persona. */
export function armarFormulario(campos: Record<string, string | undefined>, archivos: Archivos): FormData {
  const f = new FormData()
  // Los campos van antes que los archivos.
  for (const [k, v] of Object.entries(campos)) if (v) f.append(k, v)
  if ('pdf' in archivos) f.append('archivo', archivos.pdf, 'documento.pdf')
  else archivos.fotos.forEach((b, i) => f.append('fotos', b, `foto-${i + 1}.jpg`))
  return f
}

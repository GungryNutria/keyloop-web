import jsQR from 'jsqr'

// Este módulo se carga con `import()` al escanear. La imagen se lee en memoria: ni se sube ni se guarda.

const lienzo = (ancho: number, alto: number) => Object.assign(document.createElement('canvas'), { width: ancho, height: alto })

/** El texto del QR que se ve en `fuente`, reducida para que su lado mayor no pase de `lado`. */
function leer(c: HTMLCanvasElement, fuente: CanvasImageSource, ancho: number, alto: number, lado: number, invertido: boolean): string | null {
  const escala = Math.min(1, lado / Math.max(ancho, alto))
  c.width = Math.max(1, Math.round(ancho * escala))
  c.height = Math.max(1, Math.round(alto * escala))
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(fuente, 0, 0, c.width, c.height)
  const { data } = ctx.getImageData(0, 0, c.width, c.height)
  return jsQR(data, c.width, c.height, { inversionAttempts: invertido ? 'attemptBoth' : 'dontInvert' })?.data || null
}

/**
 * El texto del QR de una foto, o `null` si no se encuentra. Primero en chico, que es rápido; si el QR es una parte de la hoja, en grande.
 * Hasta 2,000 px: más arriba, un equipo lento se queda trabado varios segundos y casi nunca encuentra algo nuevo.
 */
export async function leerFoto(archivo: File): Promise<string | null> {
  let foto: ImageBitmap
  try { foto = await createImageBitmap(archivo) } catch { return null }
  try {
    const c = lienzo(1, 1)
    for (const lado of [1000, 2000]) {
      const texto = leer(c, foto, foto.width, foto.height, lado, true)
      if (texto) return texto
      if (Math.max(foto.width, foto.height) <= lado) break
    }
    return null
  } finally {
    foto.close()
  }
}

/** Lee cuadros de la cámara reusando el mismo lienzo. */
export function lectorDeVideo(): (video: HTMLVideoElement) => string | null {
  const c = lienzo(1, 1)
  return (video) => (video.videoWidth ? leer(c, video, video.videoWidth, video.videoHeight, 800, false) : null)
}

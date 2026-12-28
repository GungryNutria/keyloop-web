// Spec 045: cada foto se reduce y se guarda como JPEG normal en el navegador antes de subirla. Así pesa menos, pierde la ubicación y los datos de la
// cámara, y la API no recibe un HEIC ni un JPEG progresivo grande, que no acepta. Un HEIC lo lee el navegador que sabe (Safari); los demás no pueden.

/** Un poco más que los 2,000 px que guarda la API. */
const LADO = 2_500
const LADO_MINIATURA = 360
const CALIDAD = 0.85

export interface FotoConvertida { foto: Blob; /** Chica: enseñar 20 fotos completas agota la memoria de un iPad. */ miniatura: Blob }

function reducir(destino: HTMLCanvasElement, fuente: CanvasImageSource, ancho: number, alto: number, lado: number): Promise<Blob | null> {
  const escala = Math.min(1, lado / Math.max(ancho, alto))
  destino.width = Math.max(1, Math.round(ancho * escala))
  destino.height = Math.max(1, Math.round(alto * escala))
  const c = destino.getContext('2d')
  if (!c) return Promise.resolve(null)
  // Lo transparente saldría negro en un JPEG.
  c.fillStyle = '#ffffff'
  c.fillRect(0, 0, destino.width, destino.height)
  c.imageSmoothingQuality = 'high'
  c.drawImage(fuente, 0, 0, destino.width, destino.height)
  return new Promise((listo) => destino.toBlob(listo, 'image/jpeg', CALIDAD))
}

/** La foto lista para subir, derecha; `null` si no se puede leer. Llámala de una en una: cada foto original ocupa mucha memoria mientras se convierte. */
export async function convertirFoto(archivo: Blob): Promise<FotoConvertida | null> {
  const url = URL.createObjectURL(archivo)
  const imagen = new Image()
  const [grande, chica] = [document.createElement('canvas'), document.createElement('canvas')]
  try {
    await new Promise((listo, mal) => { imagen.onload = listo; imagen.onerror = mal; imagen.src = url })
    const { naturalWidth: ancho, naturalHeight: alto } = imagen
    if (!ancho || !alto) return null
    const foto = await reducir(grande, imagen, ancho, alto, LADO)
    const miniatura = foto && await reducir(chica, grande, grande.width, grande.height, LADO_MINIATURA)
    return foto?.type === 'image/jpeg' && miniatura ? { foto, miniatura } : null
  } catch {
    return null
  } finally {
    // Safari tarda en soltar un lienzo grande si no se vacía.
    for (const c of [grande, chica]) c.width = c.height = 0
    imagen.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
}

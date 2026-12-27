import { getDocument, PDFWorker, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs'
import Trabajador from 'pdfjs-dist/legacy/build/pdf.worker.mjs?worker'
import { leerConstancia, renglonesDe, type LeidoDeConstancia, type Trozo } from './constancia'

// Este módulo se carga con `import()` al elegir un PDF: pdf.js pesa más que toda la caja. Es la versión `legacy` porque la otra pide un Safari
// más nuevo que el de muchos iPad. El trabajador sale como `.js` de nuestro propio origen: la CSP no cambia.

const PESO_MAXIMO = 15 * 1024 * 1024
/** Una constancia tiene de 2 a 4 páginas. */
const PAGINAS_MAXIMAS = 12

/** Lee el PDF en el navegador. `null`: no es una constancia, o es un escaneo (no trae texto). El archivo no sale de aquí. */
export async function leerPdf(archivo: File): Promise<LeidoDeConstancia | null> {
  if (archivo.size > PESO_MAXIMO) return null
  const puerto = new Trabajador()
  const trabajador = PDFWorker.create({ port: puerto, verbosity: VerbosityLevel.ERRORS })
  const tarea = getDocument({
    data: new Uint8Array(await archivo.arrayBuffer()), worker: trabajador, verbosity: VerbosityLevel.ERRORS,
    // Solo se quiere el texto: sin fuentes, sin WebAssembly (la CSP no lo permite) y sin pedir nada a la red.
    disableFontFace: true, useWasm: false, useWorkerFetch: false, stopAtErrors: false,
  })
  try {
    const doc = await tarea.promise
    const renglones: string[] = []
    for (let n = 1; n <= Math.min(doc.numPages, PAGINAS_MAXIMAS); n++) {
      const { items } = await (await doc.getPage(n)).getTextContent()
      const trozos = items.flatMap((i): Trozo[] => {
        if (!('str' in i)) return []
        const [, , , , x, y] = i.transform as number[]
        return [{ texto: i.str, x: x!, fin: x! + i.width, y: y!, alto: i.height || 10 }]
      })
      renglones.push(...renglonesDe(trozos))
    }
    return leerConstancia(renglones)
  } catch {
    // Dañado, con contraseña o que no es un PDF.
    return null
  } finally {
    await tarea.destroy().catch(() => {})
    trabajador.destroy()
    puerto.terminate()
  }
}

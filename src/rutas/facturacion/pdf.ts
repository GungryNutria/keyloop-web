import { getDocument, PDFWorker, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs'
import Trabajador from 'pdfjs-dist/legacy/build/pdf.worker.mjs?worker'
import { leerConstancia, renglonesDe, type LeidoDeConstancia, type Trozo } from './constancia'

// Este módulo se carga con `import()` al elegir un PDF: pdf.js pesa más que toda la caja. Es la versión `legacy` porque la otra pide un Safari
// más nuevo que el de muchos iPad. El trabajador sale como `.js` de nuestro propio origen: la CSP no cambia.

const PESO_MAXIMO = 15 * 1024 * 1024
/** Una constancia tiene de 2 a 4 páginas. */
const PAGINAS_MAXIMAS = 12

/** Una constancia se lee en uno o dos segundos; esto es para el equipo más lento. */
const TIEMPO_MAXIMO_MS = 30_000

/** El lector no arrancó, no contestó a tiempo o se canceló: no es culpa del archivo. */
export class LectorCaido extends Error {}

/**
 * Lee el PDF en el navegador. `null`: no es una constancia, o es un escaneo (no trae texto). Rechaza con `LectorCaido`. El archivo no sale de aquí.
 * pdf.js no escucha el error de un trabajador que se le da por `port`: si no carga, su promesa no termina nunca. Por eso se escucha aquí.
 */
export async function leerPdf(archivo: Blob, senal?: AbortSignal): Promise<LeidoDeConstancia | null> {
  if (archivo.size > PESO_MAXIMO) return null
  let puerto: Worker | undefined
  let soltar = () => {}
  let reloj: ReturnType<typeof setTimeout> | undefined
  let cancelar = () => {}
  try {
    try { puerto = new Trabajador() } catch { throw new LectorCaido() }
    const p = puerto
    const caido = new Promise<never>((_, mal) => {
      cancelar = () => mal(new LectorCaido())
      for (const que of ['error', 'messageerror']) p.addEventListener(que, cancelar)
      reloj = setTimeout(cancelar, TIEMPO_MAXIMO_MS)
      if (senal?.aborted) cancelar()
      senal?.addEventListener('abort', cancelar)
    })
    return await Promise.race([leer(archivo, p, (f) => { soltar = f }), caido])
  } catch (e) {
    if (e instanceof LectorCaido) throw e
    // Dañado, con contraseña o que no es un PDF.
    return null
  } finally {
    clearTimeout(reloj)
    senal?.removeEventListener('abort', cancelar)
    soltar()
    puerto?.terminate()
  }
}

async function leer(archivo: Blob, puerto: Worker, alSoltar: (f: () => void) => void): Promise<LeidoDeConstancia | null> {
  const data = new Uint8Array(await archivo.arrayBuffer())
  const trabajador = PDFWorker.create({ port: puerto, verbosity: VerbosityLevel.ERRORS })
  const tarea = getDocument({
    data, worker: trabajador, verbosity: VerbosityLevel.ERRORS,
    // Solo se quiere el texto: sin fuentes, sin WebAssembly (la CSP no lo permite) y sin pedir nada a la red.
    disableFontFace: true, useWasm: false, useWorkerFetch: false, stopAtErrors: false,
  })
  // No se espera: con el trabajador caído, tampoco contesta.
  alSoltar(() => { tarea.destroy().catch(() => {}); trabajador.destroy() })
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
}

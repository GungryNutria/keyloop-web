import { comoErrorDeApi, errorDeRed } from '../api/errores'

// Impresión, opción (a) de plan.md: el PDF del ticket se carga en un iframe oculto y se llama a
// print(). Con Chrome o Edge abiertos con --kiosk-printing sale sin diálogo. Si después hace falta
// un agente local (opción b), solo cambia el cuerpo de imprimirTicket; la firma queda igual.

const ESPERA_CARGA_MS = 15_000
const LIMPIEZA_MS = 60_000

/** Manda un PDF a imprimir. Resuelve cuando se pidió la impresión; rechaza si el PDF no cargó. */
export function imprimirPdf(pdf: Blob, doc: Document = document): Promise<void> {
  return new Promise((resolver, rechazar) => {
    const url = URL.createObjectURL(pdf)
    const marco = doc.createElement('iframe')
    marco.setAttribute('aria-hidden', 'true')
    marco.tabIndex = -1
    marco.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden'

    const limpiar = () => {
      marco.remove()
      URL.revokeObjectURL(url)
    }
    const abandono = setTimeout(() => {
      limpiar()
      rechazar(new Error('El PDF del ticket no cargó para imprimir.'))
    }, ESPERA_CARGA_MS)

    marco.addEventListener('load', () => {
      clearTimeout(abandono)
      try {
        marco.contentWindow?.focus()
        marco.contentWindow?.print()
        resolver()
      } catch (e) {
        limpiar()
        rechazar(e)
        return
      }
      // El navegador imprime en segundo plano: se deja el iframe un rato antes de quitarlo.
      setTimeout(limpiar, LIMPIEZA_MS)
    })
    marco.src = url
    doc.body.appendChild(marco)
  })
}

/** Imprime el ticket ya registrado. Nunca bloquea el siguiente cobro: quien llama no la espera. */
export async function imprimirTicket(ticketId: string): Promise<void> {
  let respuesta: Response
  try {
    respuesta = await fetch(`/api/v1/tickets/${encodeURIComponent(ticketId)}/pdf`, { credentials: 'same-origin' })
  } catch {
    throw errorDeRed()
  }
  if (!respuesta.ok) throw comoErrorDeApi(respuesta.status, await respuesta.json().catch(() => null))
  await imprimirPdf(await respuesta.blob())
}

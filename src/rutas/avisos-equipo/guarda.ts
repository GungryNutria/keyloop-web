import { useEffect, type RefObject } from 'react'

/** Un toque, un clic o una tecla que ya venían en camino: ni cierran un aviso que nadie leyó, ni llegan a la pantalla cuando el aviso se va. */
export const ESPERA_MS = 700

// La regla (AC-9): si el foco estaba en el aviso y lo pierde sin que la persona lo haya llevado a otra parte, por lo que sea (lo cerró, lo retiraron, venció,
// ya no cabe, cambió de diseño o de pantalla), Enter, Espacio y Esc no llegan a la pantalla en `ESPERA_MS`: en el cobro lo confirmarían o lo cancelarían.
// Vive fuera de React para que sobreviva a la ventana.
const TECLAS = ['Enter', ' ', 'Escape']
const ahora = () => new Event('ahora').timeStamp
let hasta = 0
function tragar(e: KeyboardEvent) {
  if (!TECLAS.includes(e.key)) return
  // Una que se dejó oprimida desde antes tampoco, aunque ya haya pasado el tiempo.
  if (e.timeStamp >= hasta && !e.repeat) { window.removeEventListener('keydown', tragar, true); return }
  e.preventDefault()
  e.stopImmediatePropagation()
}
function guardar() {
  hasta = ahora() + ESPERA_MS
  window.addEventListener('keydown', tragar, true)
}

/** `region`: lo que envuelve al aviso y está montado aunque no haya ninguno. Si el foco se quedó sin lugar, regresa a donde estaba antes de entrar. */
export function useGuardaDelFoco(region: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const caja = region.current
    if (!caja) return
    const estaAqui = () => caja.contains(document.activeElement)
    let dentro = estaAqui()
    let origen: HTMLElement | null = null
    /** La persona lo está llevando a otra parte: con Tab, con un atajo o con el ratón. */
    let loLleva = false
    let reloj = 0
    const seFue = () => {
      if (!dentro || estaAqui()) return false
      dentro = false
      guardar()
      if (document.activeElement === document.body) origen?.focus({ preventScroll: true })
      return true
    }
    const alEnfocar = (e: FocusEvent) => {
      if (caja.contains(e.target as Node)) {
        if (!dentro) origen = e.relatedTarget as HTMLElement | null
        dentro = true
      } else if (loLleva) dentro = false
      else seFue()
    }
    const alMover = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        // Se fue justo antes, sin que nada lo dijera todavía: con cualquier tecla queda la guarda puesta, pero solo se detienen las `TECLAS`.
        const recien = seFue()
        if (TECLAS.includes(e.key)) { if (recien) tragar(e); return }
      }
      loLleva = true
      clearTimeout(reloj)
      const raton = e.type === 'pointerdown'
      // Un clic en el fondo quita el foco sin ponerlo en nada; un atajo lo pone hasta que React pinta.
      reloj = window.setTimeout(() => { loLleva = false; if (raton) dentro = estaAqui() }, raton ? 0 : 100)
    }
    // Quitar o esconder lo que tiene el foco no siempre avisa, y el navegador lo suelta hasta el siguiente cuadro. Nunca en el momento: al pasar con Tab
    // de un control a otro, hay un instante sin foco.
    const cambios = new MutationObserver(() => { if (dentro) requestAnimationFrame(() => requestAnimationFrame(seFue)) })
    cambios.observe(caja, { childList: true, subtree: true, attributes: true, characterData: true })
    document.addEventListener('focusin', alEnfocar, true)
    window.addEventListener('keydown', alMover, true)
    window.addEventListener('pointerdown', alMover, true)
    return () => {
      if (dentro) guardar()
      clearTimeout(reloj)
      cambios.disconnect()
      document.removeEventListener('focusin', alEnfocar, true)
      window.removeEventListener('keydown', alMover, true)
      window.removeEventListener('pointerdown', alMover, true)
    }
  }, [region])
}

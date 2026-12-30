import { useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useBajoMd } from '../../lib/medidas'
import { estaEscribiendo } from '../../lib/atajos'

// Dónde sale la ventana del aviso, o si espera. Nunca tapa un cobro ni un conteo, no sale con un diálogo abierto (la firma lo es) ni encima del
// campo donde se escribe.

export interface Caja { top: number; right: number; bottom: number; left: number }
export interface Lugar { derecha: number; abajo: number }

const MARGEN = 24
const MARGEN_COMPACTO = 12
const ANCHO = 400

/** Aquí se cobra o se cuenta: la ventana solo sale en el hueco que queda bajo el panel que confirma. */
export const esDelicada = (pathname: string) => /^\/(alta|titular\/[^/]+)\/cobrar\/?$|^\/corte\/contar\/?$|^\/configuracion\/caja\/?$/.test(pathname)

/** Lo que abarcan varias cajas; `null` si no hay ninguna. */
const union = (cajas: readonly Caja[]): Caja | null => (!cajas.length ? null : {
  top: Math.min(...cajas.map((c) => c.top)), right: Math.max(...cajas.map((c) => c.right)), bottom: Math.max(...cajas.map((c) => c.bottom)), left: Math.min(...cajas.map((c) => c.left)),
})

const seTocan = (a: Caja, b: Caja) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** `null`: no hay dónde sin estorbar, espera. */
export function lugarPara({ ventana, ancho, alto, compacto, delicada, panel, barra, botones = null, campo }: {
  ventana: { ancho: number; alto: number }
  /** Lo que mide el aviso. */
  ancho: number; alto: number
  compacto: boolean; delicada: boolean
  /** El panel que confirma, a la derecha del cobro o del conteo. */
  panel: Caja | null
  /** La barra de acción de abajo, si la hay. */
  barra: Caja | null
  /** «Cancelar» y «Siguiente» de un formulario a todo el ancho: la ventana se pone a su izquierda, o encima si es angosto. */
  botones?: Caja | null
  /** El campo donde se está escribiendo. */
  campo: Caja | null
}): Lugar | null {
  let lugar: Lugar
  if (delicada) {
    if (compacto || !panel) return null
    lugar = { derecha: ventana.ancho - panel.right, abajo: MARGEN }
    if (ventana.alto - MARGEN - alto < panel.bottom + MARGEN_COMPACTO) return null
  } else if (compacto) {
    lugar = { derecha: ventana.ancho < 600 ? MARGEN_COMPACTO : MARGEN, abajo: MARGEN_COMPACTO + (barra ? Math.max(0, ventana.alto - barra.top) : 0) }
  } else lugar = { derecha: MARGEN, abajo: MARGEN }
  const ocupa = (l: Lugar): Caja => {
    const right = ventana.ancho - l.derecha
    const bottom = ventana.alto - l.abajo
    return { right, bottom, left: right - ancho, top: bottom - alto }
  }
  if (!delicada && botones && seTocan(ocupa(lugar), botones)) {
    lugar = compacto ? { ...lugar, abajo: ventana.alto - botones.top + MARGEN_COMPACTO } : { ...lugar, derecha: ventana.ancho - botones.left + MARGEN_COMPACTO }
  }
  return campo && seTocan(ocupa(lugar), campo) ? null : lugar
}

const cajaDe = (selector: string) => document.querySelector(selector)?.getBoundingClientRect() ?? null

/** Acomoda lo que lleve `caja` y dice si está a la vista. Escribe el estilo directo: lo que mide depende del ancho que se le da. */
export function useLugar(id: string | undefined) {
  const caja = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  const compacto = useBajoMd()
  const [aLaVista, setALaVista] = useState<string | null>(null)
  useLayoutEffect(() => {
    const e = caja.current
    if (!id || !e) return
    let cuadro = 0
    const medir = () => {
      cuadro = 0
      // En Configuración › Caja solo mientras se cuenta: ya guardada no hay casillas ni panel.
      const delicada = esDelicada(pathname) && (!pathname.startsWith('/configuracion') || !!document.querySelector('main [data-cuenta]'))
      const ventana = { ancho: document.documentElement.clientWidth, alto: window.innerHeight }
      const panel = delicada ? cajaDe('main section[aria-label="Vista previa del cobro"], main [aria-label="Cuenta del corte"], main [aria-label="Total contado"]') : null
      const ancho = compacto ? (ventana.ancho < 600 ? ventana.ancho - 2 * MARGEN_COMPACTO : ANCHO) : panel ? Math.min(ANCHO, panel.right - panel.left) : ventana.ancho < 1280 ? 360 : ANCHO
      e.style.width = `${ancho}px`
      const foco = document.activeElement
      const lugar = document.querySelector('[role="dialog"]') ? null : lugarPara({
        ventana, ancho, alto: e.offsetHeight, compacto, delicada, panel,
        barra: cajaDe('main [data-barra-de-accion]'),
        botones: union(Array.from(document.querySelectorAll('main [data-sin-tapar] button'), (b) => b.getBoundingClientRect())),
        campo: estaEscribiendo(foco) ? foco!.getBoundingClientRect() : null,
      })
      // Con el foco dentro no se esconde: caería al fondo, y ahí el siguiente Enter confirma el cobro.
      if (!lugar && e.contains(foco) && !document.querySelector('[role="dialog"]')) { setALaVista(id); return }
      if (lugar) Object.assign(e.style, { right: `${lugar.derecha}px`, bottom: `calc(${lugar.abajo}px + env(safe-area-inset-bottom))` })
      e.style.visibility = lugar ? 'visible' : 'hidden'
      setALaVista(lugar ? id : null)
    }
    const pronto = () => { cuadro ||= requestAnimationFrame(medir) }
    medir()
    // Lo que cambia el lugar: se abre un diálogo, llega o crece el panel, se desplaza la pantalla, cambia el foco o el tamaño.
    const cambios = new MutationObserver(pronto)
    cambios.observe(document.body, { childList: true, subtree: true, characterData: true })
    const eventos = ['scroll', 'focusin', 'focusout'] as const
    for (const x of eventos) document.addEventListener(x, pronto, true)
    window.addEventListener('resize', pronto)
    return () => {
      cancelAnimationFrame(cuadro)
      cambios.disconnect()
      for (const x of eventos) document.removeEventListener(x, pronto, true)
      window.removeEventListener('resize', pronto)
    }
  }, [id, pathname, compacto])
  return { caja, aLaVista: !!id && aLaVista === id }
}

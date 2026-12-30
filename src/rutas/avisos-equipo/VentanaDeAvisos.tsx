import Box from '@mui/material/Box'
import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent } from 'react'
import { useBajoMd } from '../../lib/medidas'
import type { SesionVista } from '../../sesion/sesion'
import { AvisoCompacto, CuerpoDelAviso } from './Cuerpo'
import { useEntendidos, useMisAvisos } from './datos'
import { useLugar } from './lugar'
import { porLeer } from './textos'

/** Un toque o un clic que ya venía en camino no cierra un aviso que nadie leyó. */
export const ESPERA_MS = 700

/**
 * Los avisos al equipo, en cualquier pantalla del panel (spec 056, E4; diseño 056, §5). No es un diálogo: no toma el foco ni bloquea lo de atrás, y mientras el
 * foco no esté aquí, los atajos y Enter siguen siendo de la pantalla. Va con `key` por privada (y el Shell por persona): al cambiar, no queda nada del anterior.
 */
export function VentanaDeAvisos({ sesion }: { sesion: SesionVista }) {
  const mios = useMisAvisos(sesion, { sondea: true })
  const { vistos, entendido } = useEntendidos(sesion, mios)
  const compacto = useBajoMd()
  const pendientes = porLeer(mios.data?.avisos, vistos, sesion.usuario.nombre)
  const actual = pendientes[0]
  // «2 de 3»: los que ya se cerraron de esta tanda cuentan hasta que no quede ninguno.
  const [cerrados, setCerrados] = useState(0)
  if (!actual && cerrados) setCerrados(0)
  const total = cerrados + pendientes.length

  const { caja, aLaVista } = useLugar(actual?.id)

  // La espera corre desde que se pintó, y otra vez si estuvo escondido.
  const pintado = useRef(Infinity)
  useLayoutEffect(() => {
    pintado.current = Infinity
    if (!aLaVista) return
    let cuadro = requestAnimationFrame(() => { cuadro = requestAnimationFrame(() => { pintado.current = new Event('ahora').timeStamp }) })
    return () => cancelAnimationFrame(cuadro)
  }, [aLaVista, actual?.id])

  // Quien llegó con Tab regresa a donde estaba cuando ya no queda ninguno (lo cerró, lo retiraron o venció).
  const regreso = useRef<HTMLElement | null>(null)
  const dentro = useRef(false)
  const alEntrar = (e: FocusEvent) => {
    if (e.currentTarget.contains(e.relatedTarget)) return
    dentro.current = true
    regreso.current = e.relatedTarget as HTMLElement | null
  }
  const hay = !!actual
  useEffect(() => {
    if (hay || !dentro.current) return
    dentro.current = false
    if (document.activeElement === document.body) regreso.current?.focus({ preventScroll: true })
    // La segunda pulsación, o la que ya iba al aviso que se retiró, caería en la pantalla: en el cobro lo confirmaría o lo cancelaría.
    const tragar = (e: KeyboardEvent) => { if (['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); e.stopImmediatePropagation() } }
    window.addEventListener('keydown', tragar, true)
    const reloj = setTimeout(() => window.removeEventListener('keydown', tragar, true), ESPERA_MS)
    return () => { clearTimeout(reloj); window.removeEventListener('keydown', tragar, true) }
  }, [hay])

  const Cuerpo = compacto ? AvisoCompacto : CuerpoDelAviso
  return (
    // La región en vivo está montada siempre: si naciera junto con el texto, el lector de pantalla no lo anunciaría.
    <Box aria-live="polite">
      {actual && (
        // Debajo del menú de celular y de los diálogos (1200 y 1300). `useLugar` la acomoda y la muestra.
        <Box ref={caja} role="region" aria-label="Aviso al equipo" sx={{ position: 'fixed', zIndex: 1150, visibility: 'hidden' }}
          // Con el foco aquí, Esc y Enter no son de la pantalla: en el cobro lo cancelarían o lo confirmarían.
          onKeyDown={(e) => { if (e.key === 'Escape' || e.key === 'Enter') e.stopPropagation() }}
          onFocus={alEntrar} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) dentro.current = false }}>
          <Cuerpo
            titulo={actual.titulo} texto={actual.texto} autor={actual.autor} cuenta={total > 1 ? `${cerrados + 1} de ${total}` : null}
            onEntendido={(e) => {
              if (e.timeStamp - pintado.current < ESPERA_MS) return
              setCerrados(cerrados + 1)
              entendido(actual.id)
            }}
          />
        </Box>
      )}
    </Box>
  )
}

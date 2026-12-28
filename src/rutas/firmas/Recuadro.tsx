import Box from '@mui/material/Box'
import { useRef, type Dispatch, type PointerEvent, type SetStateAction } from 'react'
import { agregarPunto, caminoDe, MAX_LINEAS, puntoEn, type Hoja, type Linea } from './trazo'

/** La firma y la medida del recuadro donde se empezó. */
export interface Dibujo { lineas: Linea[]; hoja: Hoja | null }
export const SIN_DIBUJO: Dibujo = { lineas: [], hoja: null }

/**
 * Donde se firma, con dedo, lápiz o ratón. La página no se desplaza al dibujar (`touch-action`). Es un SVG con la medida de cuando se empezó: al girar el
 * iPad el navegador la acomoda entera y sin deformar.
 */
export function Recuadro({ dibujo, onDibujo, apagado }: { dibujo: Dibujo; onDibujo: Dispatch<SetStateAction<Dibujo>>; apagado: boolean }) {
  const actual = useRef<{ puntero: number; tipo: string; linea: Linea; hoja: Hoja } | null>(null)
  // Con lápiz, la palma que se apoya no es parte de la firma.
  const conLapiz = useRef(false)

  const pintar = () => {
    const a = actual.current
    if (a) onDibujo((d) => ({ hoja: a.hoja, lineas: [...d.lineas.slice(0, -1), [...a.linea]] }))
  }
  const empezar = (e: PointerEvent<SVGSVGElement>) => {
    const lapiz = e.pointerType === 'pen'
    if (apagado || e.button !== 0 || (conLapiz.current && !lapiz)) return
    const palma = lapiz && !!actual.current && actual.current.tipo !== 'pen'
    if ((actual.current && !palma) || dibujo.lineas.length >= MAX_LINEAS) return
    if (lapiz) conLapiz.current = true
    const caja = e.currentTarget.getBoundingClientRect()
    const hoja = dibujo.hoja ?? { ancho: caja.width, alto: caja.height }
    const linea: Linea = [puntoEn({ x: e.clientX, y: e.clientY }, caja, hoja)]
    actual.current = { puntero: e.pointerId, tipo: e.pointerType, linea, hoja }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    onDibujo((d) => ({ hoja, lineas: [...(palma ? d.lineas.slice(0, -1) : d.lineas), [...linea]] }))
  }
  const seguir = (e: PointerEvent<SVGSVGElement>) => {
    const a = actual.current
    if (!a || a.puntero !== e.pointerId) return
    const caja = e.currentTarget.getBoundingClientRect()
    // Entre dos cuadros el lápiz pasa por más puntos: sin ellos una firma rápida sale con picos.
    const juntos = e.nativeEvent.getCoalescedEvents?.() ?? []
    let hubo = false
    for (const p of juntos.length > 0 ? juntos : [e]) hubo = agregarPunto(a.linea, puntoEn({ x: p.clientX, y: p.clientY }, caja, a.hoja)) || hubo
    if (hubo) pintar()
  }
  const terminar = (e: PointerEvent<SVGSVGElement>) => { if (actual.current?.puntero === e.pointerId) actual.current = null }

  const { hoja, lineas } = dibujo
  return (
    <Box sx={{ position: 'relative', height: { xs: 230, sm: 330 }, border: 2, borderColor: 'primary.main', borderRadius: 2, bgcolor: 'background.paper', overflow: 'hidden' }}>
      <Box aria-hidden="true" sx={{ position: 'absolute', left: '8%', right: '8%', bottom: '24%', borderTop: 2, borderColor: 'hairline' }} />
      <Box component="svg" role="img" aria-label={`Recuadro para firmar${lineas.length > 0 ? ', con la firma puesta' : ', vacío'}`}
        {...(hoja ? { viewBox: `0 0 ${hoja.ancho} ${hoja.alto}` } : {})} preserveAspectRatio="xMidYMid meet"
        onPointerDown={empezar} onPointerMove={seguir} onPointerUp={terminar} onPointerCancel={terminar} onLostPointerCapture={terminar}
        sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', cursor: apagado ? 'default' : 'crosshair' }}>
        {lineas.length > 0 && <path d={caminoDe(lineas)} fill="none" stroke="#1B2F6B" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      </Box>
    </Box>
  )
}

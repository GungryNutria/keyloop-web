import Box from '@mui/material/Box'
import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { BloquesDeTexto } from '../../residente/aviso-privacidad/TextoAviso'

export interface TextoPorLeer { titulo: string; borrador: boolean; texto: string }

/** Hasta dónde se perdona: con zoom o pantallas de 1.5 las medidas no son enteras. */
const HOLGURA = 4

/** Frames 11 y 24: el texto como una página normal, con un solo desplazamiento. `onFinal`: se llegó al final, o cabe entero. */
export function Leer({ texto: t, encabezado, onFinal }: { texto: TextoPorLeer; encabezado?: ReactNode; onFinal: () => void }) {
  const region = useRef<HTMLDivElement>(null)
  const alFondo = useRef(false)
  const medir = useCallback(() => {
    const r = region.current
    alFondo.current = !!r && r.clientHeight > 0 && r.scrollTop + r.clientHeight >= r.scrollHeight - HOLGURA
    if (alFondo.current) onFinal()
  }, [onFinal])
  // Al poder firmar crece el pie: el último renglón no debe quedar tapado.
  useLayoutEffect(() => { if (alFondo.current && region.current) region.current.scrollTop = region.current.scrollHeight })
  useEffect(() => {
    region.current?.focus()
    const cuadro = requestAnimationFrame(medir)
    window.addEventListener('resize', medir)
    return () => { cancelAnimationFrame(cuadro); window.removeEventListener('resize', medir) }
  }, [medir])
  return (
    <Box ref={region} role="region" aria-label={`Texto de «${t.titulo}»`} tabIndex={0} onScroll={medir}
      // Una liga del texto se abre aparte: aquí se perdería la firma.
      onClick={(e) => { const a = (e.target as HTMLElement).closest('a'); if (a) { e.preventDefault(); window.open(a.href, '_blank', 'noopener') } }}
      sx={{ flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', bgcolor: 'background.paper', outlineOffset: -3 }}>
      <Box sx={{ maxWidth: 700, mx: 'auto', px: { xs: 4, md: 6 }, py: 5, boxSizing: 'content-box', fontSize: 18, lineHeight: 1.6, overflowWrap: 'anywhere' }}>
        {encabezado}
        {t.borrador && <Box sx={{ color: 'error.main', fontWeight: 700, fontSize: 15, textTransform: 'uppercase' }}>Texto de ejemplo</Box>}
        <BloquesDeTexto texto={t.texto} grande />
      </Box>
    </Box>
  )
}

import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import ErrorIcon from '@mui/icons-material/Error'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AvisoDeError, TOCA } from '../rutas/documentos/piezas'
import { cobranza, colores } from '../tema/tokens'

// El marco y los finales de las páginas públicas: la firma (spec 045) y el pre-registro (spec 051).

/** ¿La barra ocupa más de la quinta parte del alto? Solo pasa con letra muy grande. */
function useBarraAlta(seVa: boolean) {
  const barra = useRef<HTMLElement>(null)
  const [alta, setAlta] = useState(false)
  useEffect(() => {
    const b = barra.current
    if (!seVa || !b?.parentElement) return
    const medir = new ResizeObserver(() => setAlta(b.offsetHeight > window.innerHeight / 5))
    medir.observe(b)
    medir.observe(b.parentElement)
    return () => medir.disconnect()
  }, [seVa])
  return { barra, alta }
}

/**
 * Con letra muy grande, el botón de la barra baja a su propio renglón y el título no se parte ni se recorta. `seVa`: si así ocupa demasiado, se desplaza
 * con el contenido en vez de quedarse fija; lo de abajo que deba seguir a la vista va con `position: sticky`.
 */
export function Marco({ titulo, accion, seVa = false, children }: { titulo: string; accion?: ReactNode; seVa?: boolean; children: ReactNode }) {
  const { barra, alta } = useBarraAlta(seVa)
  return (
    <Box sx={{ height: '100vh', '@supports (height: 100dvh)': { height: '100dvh' }, display: 'flex', flexDirection: 'column', bgcolor: 'background.default', ...(alta ? { overflowY: 'auto', scrollPaddingBottom: '45%' } : {}) }}>
      <Box component="header" ref={barra} sx={{ bgcolor: colores.rail, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 3, rowGap: 1, px: 4, py: 1, minHeight: 56, boxSizing: 'border-box', flexShrink: 0, fontWeight: 700, fontSize: 17, lineHeight: 1.25 }}><Box component="span" sx={{ flex: '1 1 7em', minWidth: 'min-content', overflowWrap: 'break-word' }}>{titulo}</Box>{accion}</Box>
      <Box component="main" sx={{ flex: alta ? '1 0 auto' : 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>{children}</Box>
    </Box>
  )
}

/** Un botón en la barra de arriba. */
export const EnLaBarra = ({ apagado, onClick, children }: { apagado?: boolean; onClick: () => void; children: ReactNode }) => (
  <Button variant="outlined" disabled={apagado} onClick={onClick} sx={{ ...TOCA, color: '#fff', borderColor: '#fff', flexShrink: 0, '&.Mui-disabled': { color: 'rgba(255,255,255,.6)', borderColor: 'rgba(255,255,255,.4)' } }}>{children}</Button>
)

export const Final = ({ icono, titulo, children }: { icono: 'listo' | 'falta'; titulo: string; children: ReactNode }) => (
  <Box sx={{ flex: 1, overflowY: 'auto', p: 4, pt: 10, textAlign: 'center', display: 'grid', alignContent: 'start', justifyItems: 'center', gap: 2 }}>
    {icono === 'listo' ? <CheckCircleIcon aria-hidden="true" sx={{ color: cobranza.ok.ink, fontSize: 64 }} /> : <ErrorIcon aria-hidden="true" sx={{ color: colores.faltaDato, fontSize: 64 }} />}
    <Typography component="h1" tabIndex={-1} ref={(e: HTMLElement | null) => e?.focus()} sx={{ fontSize: 24, fontWeight: 700, outline: 'none' }}>{titulo}</Typography>
    <Box sx={{ maxWidth: 440 }}>{children}</Box>
  </Box>
)
export const Esperando = () => <Box role="status" sx={{ flex: 1, display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 2 }}><CircularProgress aria-hidden="true" />Abriendo…</Box>
export const Problema = ({ titulo, onReintentar, children }: { titulo: string; onReintentar: () => void; children: ReactNode }) => (
  <Box sx={{ p: 4 }}><AvisoDeError titulo={titulo} accion={<Button variant="outlined" onClick={onReintentar} sx={TOCA}>Reintentar</Button>}>{children}</AvisoDeError></Box>
)
export function Espera({ segundos, texto, onReintentar }: { segundos: number; texto: string; onReintentar: () => void }) {
  const [ya, setYa] = useState(false)
  useEffect(() => { const t = setTimeout(() => setYa(true), segundos * 1000); return () => clearTimeout(t) }, [segundos])
  return <Final icono="falta" titulo="Demasiados intentos"><div>{texto}</div><Button variant="contained" disabled={!ya} onClick={onReintentar} sx={{ ...TOCA, mt: 4 }}>Volver a intentar</Button></Final>
}

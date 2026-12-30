import Box from '@mui/material/Box'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useAltoBajo } from '../lib/medidas'

// UX-D7: la barra de acción de abajo (total y Confirmar, Cobrar, Atrás y Siguiente). Va dentro del área
// desplazable con `position: sticky`, a todo el ancho, y se empuja al fondo si el contenido es corto.
// Solo por debajo de 1024 px: el padre decide cuándo montarla.
/** Lo que mide la barra que está a la vista: los avisos salen encima de ella y no la tapan. */
export const ALTO_DE_LA_BARRA = '--alto-barra-de-accion'

export function BarraDeAccion({ children, ...resto }: { children: ReactNode; 'aria-label'?: string }) {
  const altoBajo = useAltoBajo()
  const barra = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const raiz = document.documentElement.style
    const medir = () => raiz.setProperty(ALTO_DE_LA_BARRA, `${barra.current?.offsetHeight ?? 0}px`)
    medir()
    const o = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir)
    if (barra.current) o?.observe(barra.current)
    return () => { o?.disconnect(); raiz.removeProperty(ALTO_DE_LA_BARRA) }
  }, [])
  return (
    <Box
      ref={barra}
      component="div"
      role="group"
      data-barra-de-accion
      {...resto}
      sx={{
        position: 'sticky',
        // `sticky` cuenta el relleno de lo que se desplaza: el negativo lleva la barra al borde de la ventana. En un teléfono
        // acostado se desplaza lo que envuelve a `main` (`barraFija` de Shell), que no tiene relleno.
        bottom: altoBajo ? 0 : { xs: -16, sm: -24 },
        zIndex: 5,
        mt: 'auto',
        mx: { xs: -4, sm: -6 },
        mb: { xs: -4, sm: -6 },
        px: { xs: 4, sm: 6 },
        pt: 3,
        pb: 'calc(12px + env(safe-area-inset-bottom))',
        bgcolor: 'background.paper',
        borderTop: 1,
        borderColor: 'hairline',
        boxShadow: '0 -2px 8px rgba(22, 28, 38, 0.10)',
      }}
    >
      {children}
    </Box>
  )
}

import Box from '@mui/material/Box'
import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { useBajoMd } from '../lib/medidas'
import { colores } from '../tema/tokens'

export interface Tramo {
  etiqueta: string
  /** Pantalla a la que lleva. El último tramo (la pantalla actual) no lleva. */
  a?: string
  /** `state` de la navegación (p. ej. los datos del alta al volver a ella). */
  estado?: unknown
}

const ENLACE = { color: colores.primaryHover, textDecoration: 'underline', textUnderlineOffset: 2 } as const

/**
 * Ruta de la pantalla (UX-D10, FX-1): arriba del `h1`, con " / " entre tramos. El último es la pantalla
 * actual, sin enlace y con aria-current="page". No toma el foco. Por debajo de `md` se reduce a un enlace
 * "‹ pantalla anterior" de 44 px; una pantalla de primer nivel no tiene anterior y no lleva ruta ahí.
 */
export function Ruta({ tramos }: { tramos: Tramo[] }) {
  const bajoMd = useBajoMd()
  if (bajoMd) {
    const anterior = tramos.length > 1 ? tramos[tramos.length - 2] : undefined
    if (!anterior?.a) return null
    return (
      <Box component="nav" aria-label="Ruta" sx={{ mb: 1 }}>
        <Box component={Link} to={anterior.a} state={anterior.estado} sx={{ ...ENLACE, display: 'inline-flex', alignItems: 'center', minHeight: 44, minWidth: 44, fontSize: 16 }}>
          <span aria-hidden="true">‹&nbsp;</span>{anterior.etiqueta}
        </Box>
      </Box>
    )
  }
  return (
    <Box component="nav" aria-label="Ruta" sx={{ mb: 0.5, fontSize: 14, lineHeight: '20px', color: 'text.secondary' }}>
      <Box component="ol" sx={{ display: 'flex', flexWrap: 'wrap', m: 0, p: 0, listStyle: 'none' }}>
        {tramos.map((t, i) => {
          const ultimo = i === tramos.length - 1
          return (
            <Fragment key={`${i}-${t.etiqueta}`}>
              <li>
                {ultimo || !t.a ? <span aria-current={ultimo ? 'page' : undefined}>{t.etiqueta}</span> : <Box component={Link} to={t.a} state={t.estado} sx={ENLACE}>{t.etiqueta}</Box>}
              </li>
              {!ultimo && <li aria-hidden="true" style={{ whiteSpace: 'pre' }}>{' / '}</li>}
            </Fragment>
          )
        })}
      </Box>
    </Box>
  )
}

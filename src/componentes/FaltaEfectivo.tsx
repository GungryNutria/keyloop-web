import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import type { ReactNode } from 'react'
import { faltaEfectivo } from '../lib/efectivo'
import { formatoMoneda } from '../lib/formato'
import { useSesion } from '../sesion/sesion'

const OCULTO = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const

/**
 * SCRUM-79 (frames 11a y 11b): por qué no sale ese efectivo, cuánto hay y a dónde va el administrador. Con otro error se ve `children`. El
 * enlace abre otra pestaña: lo capturado en esta (el gasto, el cobro, el motivo) se queda como está para reintentar.
 */
export function FaltaEfectivo({ error, sinTitulo = false, children }: { error: unknown; /** El título ya se dijo aparte. */ sinTitulo?: boolean; children?: ReactNode }) {
  const f = faltaEfectivo(error, useSesion().data?.usuario.rol === 'administrador')
  if (!f) return children
  return (
    <>
      {!sinTitulo && `${f.titulo} `}
      {f.hay !== null && <>Hay <Box component="b" sx={{ fontFamily: "'Atkinson Hyperlegible Mono', monospace" }}>{formatoMoneda(f.hay)}</Box> en efectivo. </>}
      {f.detalle}
      {f.enlace && (
        <Link href={f.enlace.a} target="_blank" rel="noopener" sx={{ display: 'flex', width: 'fit-content', alignItems: 'center', minHeight: { xs: 44, md: 32 }, fontWeight: 600 }}>
          {f.enlace.texto}<Box component="span" sx={OCULTO}> (se abre en otra pestaña)</Box>
        </Link>
      )}
    </>
  )
}

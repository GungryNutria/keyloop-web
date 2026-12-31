import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import { useEffect, useRef, type ReactNode } from 'react'
import { pieDeFormulario } from '../../../componentes/TituloDeDialogo'
import { AvisoDeError, TOCA, TOCA_EN_EL_PIE } from '../../documentos/piezas'
import { YA_NO_ESTA } from './datos'
import { mensajeDe } from '../datos'
import { ErrorDeApi } from '../../../api/errores'
import { PIE_APILADO } from './piezas'

export interface DelPaso {
  ocupado: boolean
  /** Lo que pasó al llegar a este paso («Algo cambió…», «Se dieron de baja 2 vacíos.»). */
  aviso: string | null
  /** La vista previa que falló. */
  error: unknown
  onVolver: () => void
}

export const Volver = ({ onClick, disabled = false, autoFocus = false }: { onClick: () => void; disabled?: boolean; autoFocus?: boolean }) => <Button variant="outlined" autoFocus={autoFocus} disabled={disabled} onClick={onClick}>Volver</Button>

/** Lo común de cada paso: su encabezado, lo que pasó, el error y los botones. El foco llega al encabezado: el paso anterior ya no existe. */
export function Cuerpo({ titulo, intro, aviso, error, pie, apilado = false, enfocar = true, onReintentar, children }: {
  titulo: string
  intro?: ReactNode
  aviso: string | null
  error: unknown
  pie: ReactNode
  apilado?: boolean
  /** Falso si el paso pone el foco en otra parte («Volver»). */
  enfocar?: boolean
  onReintentar?: () => void
  children: ReactNode
}) {
  const encabezado = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (enfocar) encabezado.current?.focus() }, [enfocar])
  return <>
    <DialogContent>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
        {aviso && <Box role="alert" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, px: 3, py: 2, fontWeight: 600 }}>{aviso}</Box>}
        <Box>
          <Typography ref={encabezado} tabIndex={-1} component="h3" sx={{ fontWeight: 700, fontSize: 17, outline: 'none', overflowWrap: 'anywhere' }}>{titulo}</Typography>
          {intro && <Typography component="div">{intro}</Typography>}
        </Box>
        {children}
        {!!error && <AvisoDeError titulo="No se pudo revisar cómo queda." accion={onReintentar && <Button variant="outlined" onClick={onReintentar} sx={TOCA}>Reintentar</Button>}>{error instanceof ErrorDeApi && error.estado === 404 ? YA_NO_ESTA : mensajeDe(error)}</AvisoDeError>}
      </Box>
    </DialogContent>
    <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA_EN_EL_PIE, ...(apilado ? { '@media (max-width: 599.95px)': { pt: 3, borderTop: 1, borderColor: 'divider', ...PIE_APILADO['@media (max-width: 599.95px)'] } } : {}) }}>{pie}</DialogActions>
  </>
}

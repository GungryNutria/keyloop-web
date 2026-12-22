import RefreshIcon from '@mui/icons-material/Refresh'
import Button from '@mui/material/Button'
import { ErrorDeApi } from '../../api/errores'
import { Alerta } from '../piezas'

/** La API ya tiene otra versión del aviso (409 `AVISO_DESACTUALIZADO`): reintentar con esta da el mismo 409, hay que recargar. */
export const esAvisoDesactualizado = (e: unknown) => e instanceof ErrorDeApi && e.estado === 409 && e.error.codigo === 'AVISO_DESACTUALIZADO'

/**
 * Maqueta 07 (AC-20): alerta azul (no es un error del residente) y «Recargar» en lugar del botón principal. El mensaje es fijo: también
 * sale cuando la web detecta la diferencia antes de llamar a la API.
 */
export function AvisoDesactualizado({ documento = 'el aviso de privacidad' }: { documento?: string }) {
  return (
    <>
      <Alerta tipo="info" titulo={`Actualizamos ${documento}. Recarga la página.`}>Así verás la versión nueva antes de aceptarla.</Alerta>
      <Button variant="contained" size="large" fullWidth startIcon={<RefreshIcon />} onClick={() => window.location.reload()}>Recargar</Button>
    </>
  )
}

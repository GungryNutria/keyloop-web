import RefreshIcon from '@mui/icons-material/Refresh'
import Button from '@mui/material/Button'
import { ErrorDeApi } from '../../api/errores'
import { Alerta } from '../piezas'

/** La API ya tiene otra versión del aviso (409 `AVISO_DESACTUALIZADO`): reintentar con esta da el mismo 409, hay que recargar. */
export const esAvisoDesactualizado = (e: unknown) => e instanceof ErrorDeApi && e.estado === 409 && e.error.codigo === 'AVISO_DESACTUALIZADO'
const sonTerminosDesactualizados = (e: unknown) => e instanceof ErrorDeApi && e.estado === 409 && e.error.codigo === 'TERMINOS_DESACTUALIZADOS'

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

/** Al crear la cuenta también viajan los términos y condiciones (spec 025): cualquiera de los dos puede ya no ser el vigente. */
export const esDocumentoDesactualizado = (e: unknown) => esAvisoDesactualizado(e) || sonTerminosDesactualizados(e)

/** El mismo bloque, con el nombre del documento que rechazó la API. */
export function DocumentoDesactualizado({ error }: { error: unknown }) {
  return <AvisoDesactualizado documento={sonTerminosDesactualizados(error) ? 'los términos y condiciones' : undefined} />
}

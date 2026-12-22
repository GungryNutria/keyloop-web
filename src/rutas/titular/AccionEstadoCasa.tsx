import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { suspendidoVigente, suspensionAutomatica } from '../../lib/estadoCobranza'
import { useBajoMd } from '../../lib/medidas'
import { razonNoSuspende } from '../../lib/suspension'
import { idPendienteCasa, type CasaVista } from './CuotaDeLaCasa'
import { atributoSolicitar, DialogoReanudar, DialogoSolicitarSuspension, enfocarSolicitar } from './DialogosSuspension'

const DESHABILITADO = { color: 'text.disabled', cursor: 'default', '&:hover': { bgcolor: 'transparent' } } as const

/**
 * Spec 019 (UX-5, frames 09 a 12): la acción de estado de la casa en la cabecera de "Cuota de la casa". "Solicitar suspensión" para
 * todos los roles (deshabilitado con adeudo o pendiente, como en el TAG); suspendida, "Reanudar casa" para supervisor y administrador
 * y "La reanuda un supervisor" para el cajero. Spec 027 (P1): la suspensión automática (sin pagos) no se reanuda: "Cobrar para reactivar"
 * lleva al cobro (todos los roles), donde la cuota del mes en curso la quita. `tags`: los TAGs que cubre (texto del diálogo); `titularId`: a qué cobro ir al reanudar.
 */
export function AccionEstadoCasa({ casa, supervisa, pendiente, periodoEnCurso, tags, titularId }: {
  casa: CasaVista
  supervisa: boolean
  pendiente: boolean
  periodoEnCurso: string
  tags: number
  titularId: string | null
}) {
  const [dialogo, setDialogo] = useState<'solicitar' | 'reanudar' | null>(null)
  const bajoMd = useBajoMd()
  const suspendido = suspendidoVigente(casa.suspendido)
  const objetivo = { tipo: 'casa' as const, id: casa.unidadId, clave: casa.clave, tags, pagadoHasta: casa.pagadoHasta }
  const alto = { minHeight: { xs: 44, md: 32 }, whiteSpace: 'nowrap' } as const
  const idSin = `sin-suspender-casa-${casa.unidadId}`
  const razon = razonNoSuspende(casa, periodoEnCurso, pendiente)
  const navegar = useNavigate()

  const boton = suspensionAutomatica(casa.suspendido)
    ? titularId
      ? <Button variant="text" size={bajoMd ? 'medium' : 'small'} aria-label={`Cobrar para reactivar la casa ${casa.clave}`} onClick={() => navegar(`/titular/${titularId}/cobrar`)} sx={alto}>Cobrar para reactivar</Button>
      : <Typography component="span" sx={{ fontSize: 13, color: 'text.secondary', px: 2 }}>Se reactiva cobrando la cuota</Typography>
    : suspendido
    ? supervisa
      ? <Button variant="text" size={bajoMd ? 'medium' : 'small'} aria-label={`Reanudar casa ${casa.clave}`} onClick={() => setDialogo('reanudar')} sx={alto}>Reanudar casa</Button>
      : <Typography component="span" sx={{ fontSize: 13, color: 'text.secondary', px: 2 }}>La reanuda un supervisor</Typography>
    : (
      <Box sx={{ display: 'inline-flex', flexDirection: 'column' }}>
        <Button variant="text" size={bajoMd ? 'medium' : 'small'} aria-label={`Solicitar suspensión de la casa ${casa.clave}`} {...atributoSolicitar(casa.unidadId)}
          {...(razon ? { 'aria-disabled': true, 'aria-describedby': razon === 'PENDIENTE' ? idPendienteCasa(casa.unidadId) : idSin } : { onClick: () => setDialogo('solicitar') })}
          sx={{ ...alto, ...(razon ? DESHABILITADO : {}) }}>
          Solicitar suspensión
        </Button>
        {razon === 'TIENE_ADEUDO' && <Typography id={idSin} component="span" sx={{ fontSize: 12, lineHeight: '16px', color: 'text.secondary', px: 2 }}>Primero paga su adeudo</Typography>}
      </Box>
    )

  return (
    <>
      {boton}
      {dialogo === 'solicitar' && (
        <DialogoSolicitarSuspension objetivo={objetivo} periodoEnCurso={periodoEnCurso} onCerrar={() => setDialogo(null)}
          onEnviada={() => { setDialogo(null); enfocarSolicitar(casa.unidadId) }} />
      )}
      {dialogo === 'reanudar' && suspendido && (
        <DialogoReanudar objetivo={objetivo} desde={suspendido.desde ?? periodoEnCurso} periodoEnCurso={periodoEnCurso} titularId={titularId} onCerrar={() => setDialogo(null)} />
      )}
    </>
  )
}

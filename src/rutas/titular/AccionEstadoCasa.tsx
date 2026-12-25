import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { suspendidoVigente } from '../../lib/estadoCobranza'
import { useBajoMd } from '../../lib/medidas'
import { razonNoSuspende } from '../../lib/suspension'
import { esSinTarifa, useTarifa } from '../configuracion/datos'
import { idPendienteCasa, type CasaVista } from './CuotaDeLaCasa'
import { atributoSolicitar, DialogoReanudar, DialogoSolicitarSuspension, enfocarSolicitar } from './DialogosSuspension'
import { DialogoSuspender, useFocoTrasSuspender } from './DialogoSuspender'

const DESHABILITADO = { color: 'text.disabled', cursor: 'default', '&:hover': { bgcolor: 'transparent' } } as const

/**
 * Spec 019 (UX-5, frames 09 a 12): la acción de estado de la casa en la cabecera de "Cuota de la casa". "Solicitar suspensión" para
 * todos los roles (deshabilitado con adeudo o pendiente, como en el TAG); suspendida, "Reanudar casa", que lleva al cobro
 * de `titularId` (spec 036). Sin a quién cobrarle, es directo y el cajero ve "La reanuda un supervisor", salvo con
 * el mes en curso ya pagado. `tags`: los TAGs que cubre.
 */
export function AccionEstadoCasa({ casa, supervisa, directo, pendiente, periodoEnCurso, tags, sinContar = false, titularId }: {
  casa: CasaVista
  supervisa: boolean
  /** Spec 035: el administrador suspende directo. */
  directo: boolean
  pendiente: boolean
  periodoEnCurso: string
  tags: number
  /** Aún no se lee la unidad: `tags` son solo los de este titular. */
  sinContar?: boolean
  /** Un residente activo de la casa: a su cobro se va al reanudar. */
  titularId: string | null
}) {
  const tarifa = useTarifa()
  const cuota = tarifa.data ? tarifa.data.mensualUnidad : esSinTarifa(tarifa.error) ? 0 : null
  const seCobraA = cuota === 0 ? null : titularId
  // `reanudar` es la suspensión de cuando se abrió: al releer la casa ya reactivada, el diálogo no se cierra solo antes de avisar.
  const [dialogo, setDialogo] = useState<'solicitar' | { reanudar: NonNullable<CasaVista['suspendido']> } | null>(null)
  const pedirFoco = useFocoTrasSuspender(dialogo !== null, `cuota-casa-${casa.unidadId}`)
  const bajoMd = useBajoMd()
  const suspendido = suspendidoVigente(casa.suspendido)
  const objetivo = { tipo: 'casa' as const, id: casa.unidadId, clave: casa.clave, tags, pagadoHasta: casa.pagadoHasta }
  const alto = { minHeight: { xs: 44, md: 32 }, whiteSpace: 'nowrap' } as const
  const idSin = `sin-suspender-casa-${casa.unidadId}`
  const razon = razonNoSuspende(casa, periodoEnCurso, pendiente)

  const boton = suspendido
    ? supervisa || seCobraA || casa.suspendido?.pagadoAlReanudar
      ? <Button variant="text" size={bajoMd ? 'medium' : 'small'} aria-label={`Reanudar casa ${casa.clave}`} onClick={() => setDialogo({ reanudar: casa.suspendido! })} sx={alto}>Reanudar casa</Button>
      : <Typography component="span" sx={{ fontSize: 13, color: 'text.secondary', px: 2 }}>La reanuda un supervisor</Typography>
    : (
      <Box sx={{ display: 'inline-flex', flexDirection: 'column' }}>
        <Button variant="text" size={bajoMd ? 'medium' : 'small'} aria-label={`${directo ? 'Suspender' : 'Solicitar suspensión de'} la casa ${casa.clave}`} {...atributoSolicitar(casa.unidadId)}
          {...(razon ? { 'aria-disabled': true, 'aria-describedby': razon === 'PENDIENTE' ? idPendienteCasa(casa.unidadId) : idSin } : { onClick: () => setDialogo('solicitar') })}
          sx={{ ...alto, ...(razon ? DESHABILITADO : {}) }}>
          {directo ? 'Suspender' : 'Solicitar suspensión'}
        </Button>
        {razon === 'TIENE_ADEUDO' && <Typography id={idSin} component="span" sx={{ fontSize: 12, lineHeight: '16px', color: 'text.secondary', px: 2 }}>Primero paga su adeudo</Typography>}
      </Box>
    )

  return (
    <>
      {boton}
      {dialogo === 'solicitar' && directo && (
        <DialogoSuspender objetivo={objetivo} periodoEnCurso={periodoEnCurso} onCerrar={() => setDialogo(null)}
          onSuspendida={() => { pedirFoco(); setDialogo(null) }} />
      )}
      {dialogo === 'solicitar' && !directo && (
        <DialogoSolicitarSuspension objetivo={objetivo} periodoEnCurso={periodoEnCurso} onCerrar={() => setDialogo(null)}
          onEnviada={() => { setDialogo(null); enfocarSolicitar(casa.unidadId) }} />
      )}
      {dialogo && dialogo !== 'solicitar' && (
        <DialogoReanudar objetivo={objetivo} suspendido={dialogo.reanudar} periodoEnCurso={periodoEnCurso} titularId={seCobraA} residenteId={titularId} tags={sinContar ? null : tags}
          onReanudada={() => { pedirFoco(); setDialogo(null) }} onCerrar={() => setDialogo(null)} />
      )}
    </>
  )
}

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useId, useState } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { DialogoMotivo } from '../../componentes/DialogoMotivo'
import { Interruptor } from '../../componentes/Interruptor'
import { mensajeDe } from '../configuracion/datos'
import { useActivarPagos } from './datos'
import { AVISO_SIN_PAGAR, dialogoDeActivacion, textoDeActivacion } from './textos'

/**
 * Spec 020 F2 (T-7): el interruptor del Pagar del portal en la privada activa (solo el administrador; `PUT /pagos-en-linea/activacion`).
 * Cambiarlo pide motivo, que queda en la bitácora. Apagarlo nunca corta las confirmaciones ni las devoluciones en curso (S1).
 */
export function Activacion({ privada, activo, pagarDisponible }: { privada: string; activo: boolean; pagarDisponible: boolean }) {
  const [confirmando, setConfirmando] = useState(false)
  const activar = useActivarPagos()
  const avisar = useAviso()
  const idEstado = useId()
  const dialogo = dialogoDeActivacion(!activo, privada)
  return (
    <Box sx={{ maxWidth: 360, border: 1, borderColor: 'hairline', borderRadius: 1.5, bgcolor: 'background.paper', px: 3, py: 1.5 }}>
      <Box component="label" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, cursor: 'pointer' }}>
        <Typography sx={{ fontWeight: 700 }}>Pago en línea en el portal</Typography>
        <Interruptor checked={activo} onChange={() => { activar.reset(); setConfirmando(true) }} slotProps={{ input: { 'aria-describedby': idEstado } }} />
      </Box>
      <Typography id={idEstado} variant="body2" sx={{ color: 'text.secondary' }}>
        {textoDeActivacion(activo, privada)}
        {!pagarDisponible && <> {AVISO_SIN_PAGAR}</>}
      </Typography>
      {confirmando && (
        <DialogoMotivo
          titulo={dialogo.titulo}
          texto={dialogo.texto}
          etiquetaAccion={dialogo.accion}
          placeholder="Por qué se cambia"
          maxLength={500}
          cargando={activar.isPending}
          error={mensajeDe(activar.error)}
          onCerrar={() => setConfirmando(false)}
          onConfirmar={(motivo) => activar.mutate({ activo: !activo, motivo }, { onSuccess: (r) => { avisar(r.activo ? 'Pago en línea encendido' : 'Pago en línea apagado'); setConfirmando(false) } })}
        />
      )}
    </Box>
  )
}

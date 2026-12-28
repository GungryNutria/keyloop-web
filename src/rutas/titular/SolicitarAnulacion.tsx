import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/cliente'
import { Campo } from '../../componentes/Campo'
import { errorDeAnular, NO_ENTREGUES, type cuerpoDeDevolucion } from '../../lib/anulacion'
import { crearCandado } from '../../lib/candado'
import { exigir } from '../../sesion/sesion'
import { cobranza } from '../../tema/tokens'
import { claveSolicitudes } from '../solicitudes/datos'
import { EfectoSiSeAutoriza } from './AnularTicket'
import type { TicketDetalle } from './datos'
import { useDevolucion } from './devolucion'

/** Spec 043 (frame 01): el cajero y el supervisor solicitan la anulación; la aplica quien la autoriza. */
export function SolicitarAnulacion({ t, onCerrar }: { t: TicketDetalle; onCerrar: () => void }) {
  const clientes = useQueryClient()
  const [motivo, setMotivo] = useState('')
  const devolucion = useDevolucion(t)
  // Dos clics antes del repintado pedían dos veces, y el segundo decía que ya había una pendiente.
  const [candado] = useState(crearCandado)
  const releer = () => { for (const queryKey of [claveSolicitudes, ['ticket', t.id]]) void clientes.invalidateQueries({ queryKey }) }
  const solicitar = useMutation({
    // Sin red también se intenta (y falla): en pausa, TanStack la mandaría sola más tarde.
    networkMode: 'always',
    mutationFn: (cuerpo: ReturnType<typeof cuerpoDeDevolucion>) =>
      exigir(api.POST('/api/v1/tickets/{id}/solicitar-anulacion', { params: { path: { id: t.id } }, body: { motivo: motivo.trim(), ...cuerpo } })),
    onSuccess: () => { releer(); onCerrar() },
    // Pudo guardarse, vencer el plazo o anularse mientras tanto: el ticket releído dice cómo quedó.
    onError: () => { candado.soltar(); releer() },
  })
  const enviar = () => {
    const cuerpo = devolucion.revisar()
    if (cuerpo && candado.tomar()) solicitar.mutate(cuerpo)
  }
  const error = errorDeAnular(solicitar.error, t.plazoAnular?.hasta)
  const conDinero = devolucion.monto > 0
  return (
    <Box component="section" aria-label={`Solicitar anulación del ticket ${t.folio}`} onKeyDown={(e) => { if (e.key === 'Escape') onCerrar() }}
      sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3, boxShadow: 8, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
      <Typography variant="h2" component="h2" sx={{ fontSize: 18, fontWeight: 700 }}>Solicitar anulación del ticket {t.folio}</Typography>
      <EfectoSiSeAutoriza t={t} />
      {devolucion.campos}
      <Campo etiqueta="Motivo (obligatorio)" autoFocus={!devolucion.campos} multiline minRows={2} placeholder="Por qué se anula" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <Box role="note" sx={{ bgcolor: cobranza.avisar.bg, borderLeft: `4px solid ${cobranza.avisar.ink}`, borderRadius: 1, px: 3, py: 2 }}>
        {conDinero && <Box component="strong" sx={{ display: 'block' }}>{NO_ENTREGUES}</Box>}
        {conDinero ? 'Mientras tanto, el ticket sigue vigente.' : `Mientras no se autorice, el ticket sigue vigente${t.totalCentavos > 0 ? ' y cuenta' : ''}.`}
      </Box>
      {error && <Typography role="alert" color="error">{error}</Typography>}
      <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
        <Button variant="outlined" onClick={onCerrar}>Volver</Button>
        <Button variant="contained" disabled={!motivo.trim() || solicitar.isPending} onClick={enviar}>Solicitar anulación</Button>
      </Box>
    </Box>
  )
}

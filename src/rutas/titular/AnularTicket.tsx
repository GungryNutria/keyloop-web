import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { api } from '../../api/cliente'
import { useAviso } from '../../componentes/Avisos'
import { BotonDirecto, ErrorDeAccion } from '../../componentes/AccionDirecta'
import { Campo } from '../../componentes/Campo'
import { Cargando } from '../../componentes/Estados'
import { useAccionDirecta } from '../../lib/accionDirecta'
import { exigir, useSesion } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { refrescarTrasAplicar, textoDeRegreso, textoDeRegresoDeCasa } from '../solicitudes/datos'
import type { TicketDetalle } from './datos'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

/** Con `ticket`, el releído de la API; con `motivo`, el que se mandó y la respuesta dijo que quedó aprobado. */
type Resultado = { anulado: true; ticket: TicketDetalle } | { anulado: true; motivo: string } | { anulado: false }

/**
 * Lo que le pasa a cada TAG si se anula (`GET /tickets/:id/regresos`): la web no lo calcula, porque solo sabe qué TAGs creó el ticket cuando
 * se acaba de cobrar. Si no se puede leer, se dice y se reintenta solo.
 */
function Efecto({ t }: { t: TicketDetalle }) {
  const previa = useQuery({
    queryKey: ['regresos-de-anular', t.id],
    queryFn: () => exigir(api.GET('/api/v1/tickets/{id}/regresos', { params: { path: { id: t.id } } })),
    gcTime: 0,
    refetchInterval: (q) => (q.state.status === 'error' ? 5_000 : false),
  })
  if (previa.isPending) return <Cargando filas={2} />
  if (!previa.data) return <Typography role="status">{mensajeDe(previa.error)}</Typography>
  const casa = textoDeRegresoDeCasa(t.renglones)
  const { regresos } = previa.data
  if (!casa && regresos.length === 0) return null
  return (
    <>
      <Typography id="efecto-de-anular">Al anularlo:</Typography>
      <Box component="ul" aria-labelledby="efecto-de-anular" sx={{ listStyle: 'none', m: 0, p: 0, mt: 1, display: 'grid', gap: 1 }}>
        {casa && <li>{casa}</li>}
        {regresos.map((r) => <li key={r.tagId}><span style={MONO}>{r.numero}</span>{textoDeRegreso(r).slice(r.numero.length)}</li>)}
      </Box>
    </>
  )
}

/**
 * Spec 035 (frames 03, 04, 10 y 12): el administrador anula al confirmar, con el formulario de hoy. Que quedó anulado lo dice el `estado` de
 * la respuesta o el ticket releído; sin una de las dos no se afirma. `onAnulado` pide el foco para el recuadro ANULADO. `children` va entre el botón y el formulario, como hoy.
 */
export function AnularTicket({ t, onAnulado, children }: { t: TicketDetalle; onAnulado: () => void; children?: ReactNode }) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const yo = useSesion().data?.usuario
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const formulario = useRef<HTMLDivElement>(null)

  const { enviar, enviando, enDuda, error, olvidarRechazo } = useAccionDirecta<string, Resultado>({
    yaHecha: ['TICKET_NO_ANULABLE'],
    enviar: async (m) => (await exigir(api.POST('/api/v1/tickets/{id}/solicitar-anulacion', { params: { path: { id: t.id } }, body: { motivo: m } }))).estado === 'aprobada'
      ? { anulado: true, motivo: m } : { anulado: false },
    releer: async () => {
      const ticket = await exigir(api.GET('/api/v1/tickets/{id}', { params: { path: { id: t.id } } }))
      return ticket.estado === 'anulado' ? { anulado: true, ticket } : null
    },
    alTerminar: (r) => {
      if (r.anulado) {
        // ANULADO se pinta con lo que ya se sabe; la fecha llega con la relectura. Así no depende de que esa relectura salga bien.
        const persona = yo && { id: yo.id, nombre: yo.nombre }
        clientes.setQueryData<TicketDetalle>(['ticket', t.id], (x) => 'ticket' in r ? r.ticket
          : x && { ...x, estado: 'anulado', anuladoMotivo: r.motivo, ...(persona ? { anuladoPor: persona, anuladoAutorizoPor: persona } : {}) })
        avisar(`Ticket ${t.folio} anulado.`)
        // Solo si nadie movió el foco a otra parte mientras tanto (p. ej. al buscador).
        const activo = document.activeElement
        if (!activo || activo === document.body || formulario.current?.contains(activo)) onAnulado()
      } else {
        setAbierto(false)
        setMotivo('')
      }
      refrescarTrasAplicar(clientes)
    },
  })
  const cerrar = () => {
    if (enviando) return
    olvidarRechazo()
    setAbierto(false)
    setMotivo('')
  }

  return (
    <>
      {!abierto && <Button variant="outlined" onClick={() => setAbierto(true)}>Anular ticket</Button>}
      {children}
      {abierto && (
        <Box ref={formulario} component="section" aria-label={`Anular el ticket ${t.folio}`} onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Escape') cerrar() }}
          sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 4, boxShadow: 8 }}>
          <Typography variant="h2" component="h2" sx={{ fontSize: 18, fontWeight: 700, mb: 2 }}>Anular el ticket {t.folio}</Typography>
          <Efecto t={t} />
          <Typography variant="body2" color="text.secondary" sx={{ my: 2.5 }}>El ticket deja de contar. No se puede deshacer.</Typography>
          <Campo etiqueta="Motivo (obligatorio)" autoFocus multiline minRows={2} placeholder="Por qué se anula" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          {error && <Box sx={{ mt: 2.5 }}><ErrorDeAccion error={error} titulo="No se anuló el ticket." detalle={mensajeDe(error)} noSeRepite="No se anulará dos veces." /></Box>}
          <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', mt: 2.5 }}>
            <Button variant="outlined" onClick={cerrar} disabled={enviando}>Volver</Button>
            <BotonDirecto color="error" enviando={enviando} textoEnviando="Anulando…" enDuda={enDuda} disabled={!motivo.trim()} onClick={() => enviar(motivo.trim())}>Anular ticket</BotonDirecto>
          </Box>
        </Box>
      )}
    </>
  )
}

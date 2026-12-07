import ScheduleIcon from '@mui/icons-material/Schedule'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { api } from '../../api/cliente'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Ruta } from '../../componentes/Ruta'
import { Tecla } from '../../componentes/Tecla'
import { formatoFechaHora, formatoMoneda } from '../../lib/formato'
import { exigir, type SesionVista } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import type { TicketDetalle } from '../titular/datos'
import { claveSolicitudes, hace, textoDeRegreso, useSolicitudes, useTicketsDe, type Solicitud } from './datos'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
const marco = { display: 'inline-flex', alignItems: 'center', gap: 0.5, minHeight: 24, px: 1.5, border: 1, borderColor: 'text.secondary', borderRadius: '2px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', color: 'text.secondary', alignSelf: 'flex-start' } as const

const titulo = (s: Solicitud, total?: number) =>
  s.tipo === 'anulacion' ? `Anulación del ticket ${s.ticketFolio ?? ''}${total !== undefined ? ` · ${formatoMoneda(total)}` : ''}`
  : s.tipo === 'activacion_reposicion' ? `Activación del TAG repuesto ${s.tagNumero ?? ''}`
  : 'Descuento libre'

const nombreDe = (t?: TicketDetalle) => (t?.titular as { nombre?: string } | undefined)?.nombre

// Captura 11 (T-21) y FX-11: la bandeja del supervisor y del administrador, y "Mis solicitudes" de todos.
export function Solicitudes({ sesion }: { sesion: SesionVista }) {
  const supervisa = sesion.usuario.rol !== 'cajero'
  const [vista, setVista] = useState<'autorizar' | 'mias'>(supervisa ? 'autorizar' : 'mias')
  const privada = sesion.privadaActiva?.nombre ?? ''
  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Solicitudes' }]} />
      <Typography variant="h1" component="h1">Solicitudes</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{vista === 'autorizar' ? 'Por autorizar' : 'Mis solicitudes'} · {privada}</Typography>
      {supervisa && (
        <Tabs value={vista} onChange={(_, v: 'autorizar' | 'mias') => setVista(v)} aria-label="Solicitudes" sx={{ mb: 3, minHeight: 36, '& .MuiTab-root': { minHeight: { xs: 44, md: 36 }, textTransform: 'none', fontSize: 15 } }}>
          <Tab value="autorizar" label="Por autorizar" />
          <Tab value="mias" label="Mis solicitudes" />
        </Tabs>
      )}
      {vista === 'autorizar' ? <Bandeja sesion={sesion} /> : <Mias sesion={sesion} />}
    </>
  )
}

function Bandeja({ sesion }: { sesion: SesionVista }) {
  const lista = useSolicitudes({ estado: 'pendiente' }, { cada: 30_000 })
  // Las más antiguas primero (FX-11 paso 4); la API las entrega de la más nueva a la más vieja.
  const orden = [...(lista.data?.items ?? [])].reverse()
  const tickets = useTicketsDe(orden)
  const [elegida, setElegida] = useState<string | null>(null)
  const caja = useRef<HTMLDivElement>(null)
  const actual = orden.find((s) => s.id === elegida) ?? orden[0]
  const hay = orden.length > 0

  useEffect(() => { if (hay) caja.current?.focus() }, [hay])

  if (lista.isPending) return <Cargando />
  if (lista.isError) return <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} />
  if (!hay) return <Typography role="status" color="text.secondary">No hay solicitudes por autorizar en {sesion.privadaActiva?.nombre}.</Typography>

  // La API dice si este usuario la puede autorizar (AC-UX-37): ni lo que pidió ni lo que cobró.
  const noAutoriza = (s: Solicitud) => !s.autorizable
  const i = actual ? orden.indexOf(actual) : 0
  const mover = (d: number) => setElegida(orden[Math.min(orden.length - 1, Math.max(0, i + d))]!.id)

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start', maxWidth: 1200 }}>
      <Box component="section" aria-label="Solicitudes pendientes" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3 }}>
        <Typography variant="body2" color="text.secondary" id="bandeja-ayuda" sx={{ mb: 1 }}>Las más antiguas primero. Flechas mueven, Enter aprueba, R rechaza.</Typography>
        <Box
          ref={caja}
          role="listbox"
          tabIndex={0}
          aria-label="Solicitudes pendientes"
          aria-describedby="bandeja-ayuda"
          aria-activedescendant={actual ? `sol-${actual.id}` : undefined}
          onKeyDown={(e: KeyboardEvent) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); mover(1) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); mover(-1) }
            else if (e.key === 'Enter' && actual && !noAutoriza(actual)) { e.preventDefault(); document.getElementById('aprobar-solicitud')?.click() }
            else if ((e.key === 'r' || e.key === 'R') && actual && !noAutoriza(actual)) { e.preventDefault(); document.getElementById('rechazo-motivo')?.focus() }
          }}
          sx={{ outline: 'none', '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 } }}
        >
          {orden.map((s) => {
            const t = tickets.get(s.ticketId ?? '')
            return (
              <Box
                key={s.id}
                id={`sol-${s.id}`}
                role="option"
                aria-selected={s.id === actual?.id}
                onClick={() => { setElegida(s.id); caja.current?.focus() }}
                sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, p: 2, cursor: 'pointer', borderLeft: 3, borderColor: s.id === actual?.id ? 'primary.main' : 'transparent', bgcolor: s.id === actual?.id ? 'action.selected' : 'transparent' }}
              >
                <Box>
                  <Typography sx={{ fontWeight: 700 }}>{titulo(s, t?.totalCentavos)}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Pidió {s.solicitadaPor.nombre} · {hace(s.creadaEn)}
                    {s.tipo === 'anulacion' && <> · Motivo: {s.motivo}</>}
                    {nombreDe(t) && s.tipo === 'anulacion' && <> · {nombreDe(t)}</>}
                  </Typography>
                </Box>
                {noAutoriza(s)
                  ? <Box component="span" sx={marco}>Lo autoriza el administrador</Box>
                  : <Box component="span" sx={marco}><ScheduleIcon sx={{ fontSize: 14 }} aria-hidden="true" /> POR AUTORIZAR</Box>}
              </Box>
            )
          })}
        </Box>
      </Box>
      {actual && <Detalle key={actual.id} s={actual} ticket={tickets.get(actual.ticketId ?? '')} ajena={noAutoriza(actual)} onResuelta={() => caja.current?.focus()} />}
    </Box>
  )
}

function Detalle({ s, ticket, ajena, onResuelta }: { s: Solicitud; ticket?: TicketDetalle; ajena: boolean; onResuelta: () => void }) {
  const clientes = useQueryClient()
  const [motivo, setMotivo] = useState('')
  const resolver = {
    onSuccess: () => {
      void clientes.invalidateQueries({ queryKey: claveSolicitudes })
      void clientes.invalidateQueries({ queryKey: ['titular'] })
      void clientes.invalidateQueries({ queryKey: ['ticket'] })
      onResuelta()
    },
  }
  const aprobar = useMutation({ mutationFn: () => exigir(api.POST('/api/v1/solicitudes/{id}/aprobar', { params: { path: { id: s.id } }, body: {} })), ...resolver })
  const rechazar = useMutation({ mutationFn: () => exigir(api.POST('/api/v1/solicitudes/{id}/rechazar', { params: { path: { id: s.id } }, body: { motivo: motivo.trim() } })), ...resolver })
  const error = mensajeDe(aprobar.error) ?? mensajeDe(rechazar.error)
  const ocupado = aprobar.isPending || rechazar.isPending

  return (
    <Box component="section" aria-label="Detalle de la solicitud" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 4 }}>
      <Typography variant="h2" component="h2" sx={{ fontSize: 22, fontWeight: 700, mb: 2 }}>{titulo(s)}</Typography>
      {s.tipo === 'anulacion' && ticket && (
        <>
          <Typography>Folio {s.ticketFolio} · {nombreDe(ticket)} · {formatoMoneda(ticket.totalCentavos)} · {formatoFechaHora(ticket.fecha)}</Typography>
          {s.regresos.length > 0
            ? s.regresos.map((r) => <Typography key={r.tagId}><span style={MONO}>{r.numero}</span>{textoDeRegreso(r).slice(r.numero.length)}</Typography>)
            : ticket.tags.map((t) => (
              <Typography key={t.numero}><span style={MONO}>{t.numero}</span> regresa a pagado hasta {t.pagadoHastaAnterior ? t.pagadoHastaAnterior.slice(0, 7) : 'sin pago'}</Typography>
            ))}
        </>
      )}
      {s.tipo === 'activacion_reposicion' && (
        <>
          <Typography>TAG nuevo <span style={MONO}>{s.tagNumero}</span></Typography>
          {s.ticketFolio !== null && ticket && <Typography>Cobro de la reposición: folio {s.ticketFolio}, {formatoMoneda(ticket.totalCentavos)}</Typography>}
        </>
      )}
      <Typography>Motivo: {s.motivo}</Typography>
      <Typography>Pidió {s.solicitadaPor.nombre} {hace(s.creadaEn)}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ my: 2 }}>
        {s.tipo === 'anulacion' && 'Al aprobar: el ticket queda ANULADO y cada TAG queda como se dice arriba. Al rechazar: el ticket sigue vigente.'}
        {s.tipo === 'activacion_reposicion' && 'Solicitud de legado: la reposición ya se activa al cobrarla, así que no se aprueba aquí. Al rechazar: el nuevo no se activa y el anterior sigue como estaba.'}
        {s.tipo === 'descuento_libre' && 'El descuento libre llega en una fase posterior.'}
      </Typography>
      {ajena ? (
        <Typography role="note" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, p: 2 }}>Lo autoriza el administrador: nadie autoriza lo que pidió o lo que cobró.</Typography>
      ) : (
        <>
          <Box sx={{ display: 'flex', gap: 3, mb: 3, alignItems: 'center', flexWrap: 'wrap' }}>
            {s.tipo === 'activacion_reposicion'
              ? <Typography>Se resuelve desde la ficha del TAG (Activar)</Typography>
              : <Button id="aprobar-solicitud" variant="contained" disabled={ocupado} onClick={() => aprobar.mutate()} sx={{ gap: 2 }}>Aprobar <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>}
            <Button variant="outlined" color="error" disabled={ocupado} onClick={() => document.getElementById('rechazo-motivo')?.focus()} sx={{ gap: 2 }}>Rechazar <Tecla>R</Tecla></Button>
          </Box>
          <Campo etiqueta="Rechazar siempre pide motivo" id="rechazo-motivo" multiline minRows={2} placeholder="Por qué se rechaza" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <Button variant="outlined" disabled={!motivo.trim() || ocupado} onClick={() => rechazar.mutate()} sx={{ mt: 2 }}>Confirmar rechazo</Button>
        </>
      )}
      {error && <Typography role="alert" color="error" sx={{ mt: 2 }}>{error}</Typography>}
    </Box>
  )
}

const ESTADO = { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada' } as const

function Mias({ sesion }: { sesion: SesionVista }) {
  const lista = useSolicitudes({ mias: true })
  if (lista.isPending) return <Cargando />
  if (lista.isError) return <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} />
  if (lista.data.items.length === 0) return <Typography role="status" color="text.secondary">Todavía no pides nada en {sesion.privadaActiva?.nombre}.</Typography>
  return (
    <Box component="ul" aria-label="Mis solicitudes" sx={{ listStyle: 'none', m: 0, p: 3, maxWidth: 900, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, display: 'grid', gap: 2 }}>
      {lista.data.items.map((s) => (
        <Box component="li" key={s.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 3, p: 2 }}>
          <Box>
            <Typography sx={{ fontWeight: 700 }}>{titulo(s)}</Typography>
            <Typography variant="body2" color="text.secondary">
              {hace(s.creadaEn)} · Motivo: {s.motivo}
              {s.resueltaPor && <> · {s.estado === 'aprobada' ? 'La aprobó' : 'La rechazó'} {s.resueltaPor.nombre}</>}
              {s.motivoRechazo && <> · Motivo del rechazo: {s.motivoRechazo}</>}
            </Typography>
          </Box>
          <Box component="span" sx={marco}>{ESTADO[s.estado]}</Box>
        </Box>
      ))}
    </Box>
  )
}

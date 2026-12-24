import ScheduleIcon from '@mui/icons-material/Schedule'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Ruta } from '../../componentes/Ruta'
import { Tecla } from '../../componentes/Tecla'
import { formatoFecha, formatoFechaHora, formatoMoneda, formatoMonedaConSigno } from '../../lib/formato'
import { exigir, type SesionVista } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import type { TicketDetalle } from '../titular/datos'
import { ErrorDeApi } from '../../api/errores'
import { avisoDeResolucion, CAMBIO_DEL_SUGERIDO, cuerpoDeAprobar, erroresDeDecision, hayErrores, montosDeDecision, SIN_ERRORES, textoDeAprobar } from '../../lib/suspension'
import { HistorialDeSolicitudes, MarcaAutomatica } from './HistorialDeSolicitudes'
import { ReembolsoAprobado } from './ReembolsoAprobado'
import { AlAprobar, DatosDeSuspension, enfocarErrorDeReembolso, tituloDeSuspension, useDecisionReembolso } from './DetalleSuspension'
import { hace, refrescarTrasAplicar, textoDeRegreso, textoDeRegresoDeCasa, useSolicitudes, useTicketsDe, type Solicitud } from './datos'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
const marco = { display: 'inline-flex', alignItems: 'center', gap: 0.5, minHeight: 24, px: 1.5, border: 1, borderColor: 'text.secondary', borderRadius: '2px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', color: 'text.secondary', alignSelf: 'flex-start' } as const

/** Título por tipo: el `switch` es exhaustivo, así que un tipo nuevo del contrato no compila hasta tener su texto. */
function titulo(s: Solicitud, total?: number, conSugerido = false): string {
  switch (s.tipo) {
    case 'suspension': return tituloDeSuspension(s, conSugerido)
    case 'anulacion': return `Anulación del ticket ${s.ticketFolio ?? ''}${total !== undefined ? ` · ${formatoMoneda(total)}` : ''}`
    case 'activacion_reposicion': return `Activación del TAG repuesto ${s.tagNumero ?? ''}`
    case 'gasto_cancelacion': return `Cancelación del gasto ${s.gasto?.folio ?? ''}${s.gasto ? ` · ${formatoMoneda(s.gasto.montoCentavos)}` : ''}`
    case 'descuento_libre': return `Descuento de ${formatoMoneda(s.montoCentavos ?? 0)} · ticket ${s.ticketFolio ?? ''}`
    // Spec 011 (API-4): `ajusteCentavos` es el ajuste total que quedaría, no un incremento.
    case 'cierre_ajuste': return `Ajuste del saldo del cierre${s.cierreAjuste ? ` del ${formatoFecha(s.cierreAjuste.cierreFecha)} · ajuste total ${formatoMonedaConSigno(s.cierreAjuste.ajusteCentavos)}` : ''}`
    default: {
      const nuevo: never = s.tipo
      return nuevo
    }
  }
}

/** Spec 011: "Saldo calculado $X → $Y", con Y = saldo calculado + ajuste total. */
const saldosDelAjuste = (a: NonNullable<Solicitud['cierreAjuste']>) =>
  `Saldo calculado ${formatoMoneda(a.saldoCalculadoCentavos)} → ${formatoMoneda(a.saldoCalculadoCentavos + a.ajusteCentavos)}`

const anulado = (s: Solicitud) => s.tipo === 'descuento_libre' && s.ticketEstado === 'anulado'
const ESQUEMA: Record<string, string> = { mensual: 'Mensualidad', anual: 'Anualidad', ciclo: 'Ciclo escolar' }

const nombreDe = (t?: TicketDetalle) => (t?.titular as { nombre?: string } | undefined)?.nombre

type Vista = 'autorizar' | 'mias' | 'historial'
const VISTA: Record<Vista, string> = { autorizar: 'Por autorizar', mias: 'Mis solicitudes', historial: 'Historial' }

// Captura 11 (T-21) y FX-11: la bandeja del supervisor y del administrador, y "Mis solicitudes" de todos.
export function Solicitudes({ sesion }: { sesion: SesionVista }) {
  const supervisa = sesion.usuario.rol !== 'cajero'
  // Spec 035 (R6): el Historial va en la URL con sus filtros y su página; es de supervisor y administrador (la API da 403 al cajero).
  const [params, setParams] = useSearchParams()
  const [lista, setLista] = useState<'autorizar' | 'mias'>(supervisa ? 'autorizar' : 'mias')
  const vista: Vista = supervisa && params.get('vista') === 'historial' ? 'historial' : lista
  // Entre «Por autorizar» y «Mis solicitudes» la URL no cambia: «Atrás» sale de Solicitudes, como siempre.
  const irA = (v: Vista) => {
    if (v !== 'historial') setLista(v)
    if (v === 'historial' || vista === 'historial') setParams(v === 'historial' ? { vista: v } : {})
  }
  const privada = sesion.privadaActiva?.nombre ?? ''
  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Solicitudes' }]} />
      <Typography variant="h1" component="h1">Solicitudes</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{VISTA[vista]} · {privada}</Typography>
      {supervisa && (
        <Tabs value={vista} onChange={(_, v: Vista) => irA(v)} aria-label="Solicitudes" sx={{ mb: 3, minHeight: 36, '& .MuiTab-root': { minHeight: { xs: 44, md: 36 }, px: { xs: 2, sm: 4 }, textTransform: 'none', fontSize: 15 } }}>
          <Tab value="autorizar" label={VISTA.autorizar} />
          <Tab value="mias" label={VISTA.mias} />
          <Tab value="historial" label={VISTA.historial} />
        </Tabs>
      )}
      {vista === 'historial' ? <HistorialDeSolicitudes /> : vista === 'autorizar' ? <Bandeja sesion={sesion} /> : <Mias sesion={sesion} />}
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
                  <Typography sx={{ fontWeight: 700 }}>{titulo(s, t?.totalCentavos, true)}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {s.tipo === 'descuento_libre' ? 'Cobró' : 'Pidió'} {s.solicitadaPor.nombre} · {hace(s.creadaEn)}
                    {s.tipo === 'cierre_ajuste' && s.cierreAjuste && <> · {saldosDelAjuste(s.cierreAjuste)}</>}
                    {(s.tipo === 'anulacion' || s.tipo === 'gasto_cancelacion' || s.tipo === 'cierre_ajuste') && <> · Motivo: {s.motivo}</>}
                    {nombreDe(t) && s.tipo !== 'activacion_reposicion' && <> · {nombreDe(t)}</>}
                    {s.tipo === 'suspension' && s.suspension?.titularNombre && <> · {s.suspension.titularNombre}</>}
                    {(s.tipo === 'descuento_libre' || s.tipo === 'suspension') && <> · Justificación: {s.motivo}</>}
                  </Typography>
                  {s.tipo === 'gasto_cancelacion' && s.gasto && <Typography variant="body2" color="text.secondary">{s.gasto.concepto}</Typography>}
                </Box>
                <Box sx={{ display: 'grid', gap: 1, justifyItems: 'end', alignSelf: 'flex-start' }}>
                  {noAutoriza(s)
                    ? <Box component="span" sx={marco}>{s.tipo === 'suspension' ? 'Lo autoriza otra persona' : 'Lo autoriza el administrador'}</Box>
                    : <Box component="span" sx={marco}><ScheduleIcon sx={{ fontSize: 14 }} aria-hidden="true" /> POR AUTORIZAR</Box>}
                  {anulado(s) && <Box component="span" sx={{ ...marco, borderColor: 'error.main', color: 'error.main' }}>TICKET ANULADO</Box>}
                </Box>
              </Box>
            )
          })}
        </Box>
      </Box>
      {actual && <Detalle key={actual.id} s={actual} ticket={tickets.get(actual.ticketId ?? '')} ajena={noAutoriza(actual)} onResuelta={() => caja.current?.focus()} onReleer={() => void lista.refetch()} />}
    </Box>
  )
}

function Detalle({ s, ticket, ajena, onResuelta, onReleer }: { s: Solicitud; ticket?: TicketDetalle; ajena: boolean; onResuelta: () => void; onReleer: () => void }) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const [motivo, setMotivo] = useState('')
  // Spec 019 (UX-6) y T-0 019: la decisión del reembolso en dos partes; aprobar la manda SIEMPRE (las dos en 0 = sin reembolso).
  const sugerido = s.suspension?.sugerido
  const [decision, setDecision] = useDecisionReembolso(sugerido)
  const [intento, setIntento] = useState(false)
  const montos = montosDeDecision(decision, sugerido)
  const resolver = {
    onSuccess: () => {
      refrescarTrasAplicar(clientes)
      onResuelta()
    },
  }
  const aprobar = useMutation({
    mutationFn: () => exigir(api.POST('/api/v1/solicitudes/{id}/aprobar', {
      params: { path: { id: s.id } },
      body: cuerpoDeAprobar(s.tipo, decision, sugerido),
    })),
    onSuccess: () => {
      resolver.onSuccess()
      if (s.tipo === 'gasto_cancelacion' && s.gasto) avisar(`Gasto ${s.gasto.folio} cancelado.`)
      if (s.tipo === 'suspension') avisar(avisoDeResolucion({ aprobada: true, montoCentavos: montos.caja, metodo: decision.metodo, enLineaCentavos: montos.enLinea }))
    },
    // 409 SUGERIDO_CAMBIO o 422 REEMBOLSO_REQUERIDO/REEMBOLSO_EXCEDE: el sugerido (o su reparto entre caja y tarjeta) se recalculó; se
    // relee la bandeja y la decisión arranca con el nuevo.
    onError: (e) => { if (e instanceof ErrorDeApi && CAMBIO_DEL_SUGERIDO.has(e.error.codigo)) onReleer() },
  })
  const rechazar = useMutation({
    mutationFn: () => exigir(api.POST('/api/v1/solicitudes/{id}/rechazar', { params: { path: { id: s.id } }, body: { motivo: motivo.trim() } })),
    onSuccess: () => {
      resolver.onSuccess()
      if (s.tipo === 'suspension') avisar(avisoDeResolucion({ aprobada: false, montoCentavos: 0 }))
    },
  })
  const errores = s.tipo === 'suspension' && intento ? erroresDeDecision(decision, sugerido) : SIN_ERRORES
  const alAprobar = () => {
    if (s.tipo === 'suspension') {
      setIntento(true)
      const e = erroresDeDecision(decision, sugerido)
      if (hayErrores(e)) { enfocarErrorDeReembolso(e); return }
    }
    aprobar.mutate()
  }
  const textoAprobar = s.tipo !== 'suspension' ? 'Aprobar' : textoDeAprobar(montos.total)
  const error = mensajeDe(aprobar.error) ?? mensajeDe(rechazar.error)
  const ocupado = aprobar.isPending || rechazar.isPending

  return (
    <Box component="section" aria-label="Detalle de la solicitud" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 4 }}>
      <Typography variant="h2" component="h2" sx={{ fontSize: 22, fontWeight: 700, mb: 2 }}>{titulo(s)}</Typography>
      {s.tipo === 'suspension' && <DatosDeSuspension s={s} />}
      {s.tipo === 'anulacion' && ticket && (
        <>
          <Typography>Folio {s.ticketFolio} · {nombreDe(ticket)} · {formatoMoneda(ticket.totalCentavos)} · {formatoFechaHora(ticket.fecha)}</Typography>
          {textoDeRegresoDeCasa(ticket.renglones) && <Typography>{textoDeRegresoDeCasa(ticket.renglones)}</Typography>}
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
      {s.tipo === 'descuento_libre' && <DetalleDescuento s={s} ticket={ticket} />}
      {s.tipo === 'gasto_cancelacion' && s.gasto && (
        <Typography>{s.gasto.concepto} · <span style={MONO}>{formatoMoneda(s.gasto.montoCentavos)}</span></Typography>
      )}
      {s.tipo === 'cierre_ajuste' && s.cierreAjuste && <Typography>{saldosDelAjuste(s.cierreAjuste)}</Typography>}
      {s.tipo !== 'descuento_libre' && s.tipo !== 'suspension' && (
        <>
          <Typography>Motivo: {s.motivo}</Typography>
          <Typography>Pidió {s.solicitadaPor.nombre} {hace(s.creadaEn)}</Typography>
        </>
      )}
      <Typography variant="body2" color="text.secondary" sx={{ my: 2 }}>
        {s.tipo === 'anulacion' && 'Al aprobar: el ticket queda ANULADO y cada TAG queda como se dice arriba. Al rechazar: el ticket sigue vigente.'}
        {s.tipo === 'activacion_reposicion' && 'Solicitud de legado: la reposición ya se activa al cobrarla, así que no se aprueba aquí. Al rechazar: el nuevo no se activa y el anterior sigue como estaba.'}
        {s.tipo === 'descuento_libre' && 'Al aprobar: queda revisado. Al rechazar: el cobro no cambia y queda como reporte rechazado.'}
      </Typography>
      {ajena ? (
        <Typography role="note" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, p: 2 }}>
          {s.tipo === 'suspension' ? 'Lo autoriza otra persona: nadie aprueba lo que pidió.' : 'Lo autoriza el administrador: nadie autoriza lo que pidió o lo que cobró.'}
        </Typography>
      ) : (
        <>
          {s.tipo === 'suspension' && <AlAprobar sugerido={sugerido} d={decision} onCambio={setDecision} errores={errores} />}
          <Box sx={{ display: 'flex', gap: 3, mb: 3, alignItems: 'center', flexWrap: 'wrap' }}>
            {s.tipo === 'activacion_reposicion'
              ? <Typography>Se resuelve desde la ficha del TAG (Activar)</Typography>
              : <Button id="aprobar-solicitud" variant="contained" disabled={ocupado} onClick={alAprobar} sx={{ gap: 2 }}>{textoAprobar} <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>}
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

// Spec 006 (mockups 11 a 13): qué se descontó, a qué TAGs, por qué y quién cobró; si el ticket se anuló, se dice arriba.
function DetalleDescuento({ s, ticket }: { s: Solicitud; ticket?: TicketDetalle }) {
  const tags = s.descuento?.tags ?? []
  const esquemaDe = (tagId: string) => ESQUEMA[ticket?.renglones.findLast((r) => r.tagId === tagId && r.tipo in ESQUEMA)?.tipo ?? ''] ?? ''
  const dt = { color: 'text.secondary' } as const
  return (
    <>
      {anulado(s) && (
        <Box role="note" sx={{ border: 2, borderColor: 'error.main', borderRadius: 1.5, p: 2, mb: 2 }}>
          <Typography color="error" sx={{ fontWeight: 700 }}>Ticket anulado</Typography>
          <Typography variant="body2">El ticket se anuló después del cobro. La solicitud sigue pendiente para dejar registro del descuento.</Typography>
        </Box>
      )}
      {ticket && <Typography>Folio {s.ticketFolio} · {nombreDe(ticket)} · Total {formatoMoneda(ticket.totalCentavos)} · {formatoFechaHora(ticket.fecha)}</Typography>}
      <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', columnGap: 3, rowGap: 1, my: 2, '& dd': { m: 0 } }}>
        <Typography component="dt" sx={dt}>Alcance</Typography>
        <Typography component="dd">{s.descuento?.alcance === 'tags' ? 'Por TAG' : 'Del total'}</Typography>
        {tags.length > 0 && (
          <>
            <Typography component="dt" sx={dt}>TAGs</Typography>
            <Box component="dd">
              {tags.map((t) => (
                <Box key={t.tagId} sx={{ display: 'flex', justifyContent: 'space-between', gap: 3, maxWidth: 320 }}>
                  <span><span style={MONO}>{t.numero}</span>{esquemaDe(t.tagId) && ` · ${esquemaDe(t.tagId)}`}</span>
                  <span style={{ ...MONO, whiteSpace: 'nowrap' }}>−{formatoMoneda(t.montoCentavos)}</span>
                </Box>
              ))}
            </Box>
          </>
        )}
        <Typography component="dt" sx={dt}>Justificación</Typography>
        <Typography component="dd">{s.motivo}</Typography>
        <Typography component="dt" sx={dt}>Cobró</Typography>
        <Typography component="dd">{s.solicitadaPor.nombre} · {hace(s.creadaEn)}</Typography>
      </Box>
    </>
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
        <Box component="li" key={s.id} sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: { xs: 1, sm: 3 }, flexDirection: { xs: 'column', sm: 'row' } }}>
            <Box>
              <Typography sx={{ fontWeight: 700 }}>{titulo(s)}</Typography>
              <Typography variant="body2" color="text.secondary">
                {hace(s.creadaEn)} · Motivo: {s.motivo}
                {s.resueltaPor && !s.autoaprobada && <> · {s.estado === 'aprobada' ? 'La aprobó' : 'La rechazó'} {s.resueltaPor.nombre}</>}
                {s.motivoRechazo && <> · Motivo del rechazo: {s.motivoRechazo}</>}
              </Typography>
            </Box>
            {s.autoaprobada ? (
              <Box sx={{ display: 'grid', gap: 1.5, justifyItems: { xs: 'start', sm: 'end' }, alignContent: 'start', flexShrink: 0 }}>
                <Box component="span" sx={marco}>{ESTADO[s.estado]}</Box>
                <MarcaAutomatica />
              </Box>
            ) : <Box component="span" sx={marco}>{ESTADO[s.estado]}</Box>}
          </Box>
          {s.tipo === 'suspension' && <ReembolsoAprobado s={s} />}
        </Box>
      ))}
    </Box>
  )
}

import CheckIcon from '@mui/icons-material/Check'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import { BarraDeAccion } from '../../componentes/BarraDeAccion'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { EstadoCobranza } from '../../componentes/Indicadores'
import { Tecla } from '../../componentes/Tecla'
import { descargarArchivo } from '../../lib/descarga'
import { formatoFechaHora, formatoMes, formatoMoneda } from '../../lib/formato'
import { imprimirTicket } from '../../lib/impresion'
import { textoDeRenglon } from '../../lib/renglones'
import { useBajoMd } from '../../lib/medidas'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { claveSolicitudes, useSolicitudes } from '../solicitudes/datos'
import { useAtajo } from '../shell/Shell'
import { useTicket } from './datos'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
type Impresion = 'inactivo' | 'enviando' | 'enviado' | 'fallo'

// Captura 16 y D-5: el ticket ya está registrado; la impresión sale sola y nunca bloquea "Siguiente".
export function Confirmacion() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const bajoMd = useBajoMd()
  const ticket = useTicket(id)
  const { state } = useLocation() as { state: { reposicionPendiente?: { numero: string }[] } | null }
  // Con `state` el ticket acaba de cobrarse (imprime solo); sin él es "Ver ticket" desde la ficha.
  const nuevo = state !== null
  const pendientes = state?.reposicionPendiente ?? []
  const clientes = useQueryClient()
  const pendiente = useSolicitudes({ estado: 'pendiente' }).data?.items.find((x) => x.ticketId === id && x.tipo === 'anulacion')
  const [anulando, setAnulando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const solicitar = useMutation({
    mutationFn: () => exigir(api.POST('/api/v1/tickets/{id}/solicitar-anulacion', { params: { path: { id } }, body: { motivo: motivo.trim() } })),
    onSuccess: () => { void clientes.invalidateQueries({ queryKey: claveSolicitudes }); setAnulando(false); setMotivo('') },
  })
  // UX-Q27: por debajo de 1024 px el ticket no se imprime solo; la confirmación ofrece Imprimir y Descargar PDF.
  const [impresion, setImpresion] = useState<Impresion>(bajoMd ? 'inactivo' : 'enviando')
  const [falloPdf, setFalloPdf] = useState(false)
  const pedida = useRef(false)

  const imprimir = () => {
    setImpresion('enviando')
    imprimirTicket(id).then(() => setImpresion('enviado'), () => setImpresion('fallo'))
  }
  const descargarCarta = () => {
    setFalloPdf(false)
    descargarArchivo(`/api/v1/tickets/${encodeURIComponent(id)}/pdf?formato=carta`, `ticket-${ticket.data?.folio ?? id}-carta.pdf`, true).catch(() => setFalloPdf(true))
  }
  const descargarPdf = () => {
    setFalloPdf(false)
    descargarArchivo(`/api/v1/tickets/${encodeURIComponent(id)}/pdf`, `ticket-${ticket.data?.folio ?? id}.pdf`).catch(() => setFalloPdf(true))
  }
  useEffect(() => {
    if (pedida.current || !nuevo || bajoMd) return
    pedida.current = true
    imprimir()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar
  }, [])

  useAtajo('conf-reimprimir', imprimir)

  if (ticket.isPending) return <Cargando />
  if (ticket.isError) return <ErrorConReintento error={ticket.error} onReintentar={() => void ticket.refetch()} />
  const t = ticket.data
  const titular = t.titular as { nombre?: string }

  return (
    <>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 380px', lg: 'minmax(0, 1fr) 440px' }, gap: 4, alignItems: 'start', maxWidth: 1100 }}>
      <Box component="section" aria-label={`Ticket ${t.folio}`} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, overflow: 'hidden' }}>
        <Box aria-hidden="true" sx={{ height: 8, bgcolor: 'rgba(32, 56, 96, 0.12)', backgroundImage: 'repeating-linear-gradient(45deg, rgba(32,56,96,0.25) 0 1px, transparent 1px 4px)' }} />
        <Box sx={{ p: 4 }}>
          {t.estado === 'anulado' && (
            <Box role="note" sx={{ border: 2, borderColor: 'error.main', borderRadius: 1, p: 2, mb: 2, display: 'inline-block' }}>
              <Typography variant="h2" component="p" color="error" sx={{ fontSize: 20, fontWeight: 700 }}>ANULADO</Typography>
              <Typography variant="body2">
                {t.anuladoPor && <>Solicitó {t.anuladoPor.nombre} · </>}
                {t.anuladoAutorizoPor && <>autorizó {t.anuladoAutorizoPor.nombre} · </>}
                {t.anuladoEn ? formatoFechaHora(t.anuladoEn) : ''}
              </Typography>
              <Typography variant="body2">Motivo: {t.anuladoMotivo}</Typography>
            </Box>
          )}
          {pendiente && <Typography role="note" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, p: 2, mb: 2 }}>Anulación pendiente: la pidió {pendiente.solicitadaPor.nombre} ({pendiente.motivo}). El ticket sigue vigente y cuenta mientras no se autorice.</Typography>}
          <Typography variant="body2" color="primary">{nuevo ? 'Ticket guardado' : 'Ticket'}</Typography>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 3 }}>
            <Typography variant="cifra" component="h1" sx={{ fontSize: 40 }}>Folio {t.folio}</Typography>
            <Typography variant="body2" color="text.secondary">{formatoFechaHora(t.fecha)}</Typography>
          </Box>
          <Typography sx={{ my: 2 }}>{titular.nombre}</Typography>
          {pendientes.length > 0 && (
            <Typography role="note" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, p: 2, mb: 2 }}>
              Reposición cobrada: folio {t.folio}. {pendientes.length === 1 ? `El TAG ${pendientes[0]!.numero} queda` : `Los TAGs ${pendientes.map((p) => p.numero).join(', ')} quedan`} pendiente de activar hasta que un supervisor lo apruebe; el anterior sigue activo como estaba.
            </Typography>
          )}
          {t.renglones.map((r, i) => {
            const tag = t.tags.find((x) => x.tagId === r.tagId)
            return (
              <Box key={i} sx={{ mb: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{textoDeRenglon(r)}</span>
                  <span style={MONO}>{formatoMoneda(r.importeCentavos)}</span>
                </Box>
                {tag && (
                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                    <Typography variant="body2" color="text.secondary">Pagado hasta {formatoMes(tag.pagadoHastaNuevo)} · ahora</Typography>
                    <EstadoCobranza estado={tag.estadoNuevo as 'OK'} />
                  </Box>
                )}
              </Box>
            )
          })}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: 1, borderColor: 'hairline', pt: 2, mt: 2 }}>
            <Typography>Total</Typography>
            <Typography variant="cifra" component="span">{formatoMoneda(t.totalCentavos)}</Typography>
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{t.metodo} · sin factura</Typography>
        </Box>
      </Box>

      <Box sx={{ display: 'grid', gap: 3 }}>
        {nuevo && impresion !== 'inactivo' && <Box role="status" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3, display: 'flex', gap: 2, alignItems: 'center' }}>
          {impresion === 'enviado' && <><CheckIcon fontSize="small" aria-hidden="true" /> Enviado a la impresora</>}
          {impresion === 'enviando' && 'Preparando la impresión…'}
          {impresion === 'fallo' && 'La impresión no salió.'}
        </Box>}
        {/* Foco inicial en "Siguiente" (FX-8 paso 8, AC-UX-23): Enter y listo. */}
        {!bajoMd && (
          <>
            <Button variant="contained" autoFocus onClick={() => (nuevo ? navegar('/') : navegar(-1))} sx={{ gap: 2, height: 40 }}>
              {nuevo ? 'Siguiente' : 'Volver'} <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
            </Button>
            <Button variant="outlined" onClick={imprimir} sx={{ gap: 2 }}>
              Reimprimir <Tecla>Alt R</Tecla>
            </Button>
            <Button variant="text" onClick={descargarCarta}>Descargar PDF carta</Button>
          </>
        )}
        {t.estado === 'vigente' && !pendiente && !anulando && (
          <Button variant="outlined" onClick={() => setAnulando(true)}>Solicitar anulación</Button>
        )}
        {anulando && (
          <Box component="section" aria-label={`Solicitar anulación del ticket ${t.folio}`} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3, boxShadow: 8 }}>
            <Typography variant="h2" component="h2" sx={{ fontSize: 18, fontWeight: 700, mb: 1 }}>Solicitar anulación del ticket {t.folio}</Typography>
            <Typography>Si se autoriza, cada TAG regresa a:</Typography>
            {t.tags.map((x) => <Typography key={x.numero} sx={MONO}>{x.numero} pagado hasta {x.pagadoHastaAnterior ? formatoMes(x.pagadoHastaAnterior) : 'sin pago'}</Typography>)}
            <Typography variant="body2" color="text.secondary" sx={{ my: 1 }}>Mientras esté pendiente, el ticket sigue vigente y cuenta.</Typography>
            <Campo etiqueta="Motivo (obligatorio)" autoFocus multiline minRows={2} placeholder="Por qué se anula" value={motivo} onChange={(e) => setMotivo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setAnulando(false) }} />
            {mensajeDe(solicitar.error) && <Typography role="alert" color="error" sx={{ mt: 2 }}>{mensajeDe(solicitar.error)}</Typography>}
            <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', mt: 2 }}>
              <Button variant="outlined" onClick={() => setAnulando(false)}>Volver</Button>
              <Button variant="contained" disabled={!motivo.trim() || solicitar.isPending} onClick={() => solicitar.mutate()}>Solicitar anulación</Button>
            </Box>
          </Box>
        )}
        {impresion === 'fallo' && (
          <Box role="alert" sx={{ border: 1, borderColor: 'error.main', borderRadius: 1.5, p: 3 }}>
            <Typography variant="subtitle2" color="error">Si la impresión falla</Typography>
            <Typography>No se pudo imprimir, pero el ticket {t.folio} sí quedó registrado.</Typography>
            <Typography variant="body2" color="text.secondary">Pulsa {bajoMd ? 'Imprimir' : 'Reimprimir'}. Siguiente sigue disponible.</Typography>
          </Box>
        )}
        {falloPdf && <Typography role="alert" color="error">No se pudo descargar el PDF. Revisa la conexión y vuelve a intentarlo.</Typography>}
      </Box>
    </Box>
    {bajoMd && (
      <BarraDeAccion aria-label="Acciones del ticket">
        <Box sx={{ display: 'grid', gap: 2 }}>
          {/* Foco inicial en "Siguiente" (FX-8 paso 8, AC-UX-23). */}
          <Button variant="contained" autoFocus fullWidth onClick={() => (nuevo ? navegar('/') : navegar(-1))} sx={{ minHeight: 48 }}>{nuevo ? 'Siguiente' : 'Volver'}</Button>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
            <Button variant="outlined" onClick={imprimir}>Imprimir</Button>
            <Button variant="outlined" onClick={descargarPdf}>Descargar PDF</Button>
            <Button variant="outlined" onClick={descargarCarta} sx={{ gridColumn: '1 / -1' }}>Descargar PDF carta</Button>
          </Box>
        </Box>
      </BarraDeAccion>
    )}
    </>
  )
}

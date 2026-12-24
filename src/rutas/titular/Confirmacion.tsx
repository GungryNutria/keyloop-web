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
import { Ruta } from '../../componentes/Ruta'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { EstadoAdministrativo, EstadoCobranza } from '../../componentes/Indicadores'
import { Tecla } from '../../componentes/Tecla'
import { descargarArchivo } from '../../lib/descarga'
import { formatoFechaHora, formatoMes, formatoMoneda } from '../../lib/formato'
import { imprimirTicket } from '../../lib/impresion'
import { textoDeRenglon } from '../../lib/renglones'
import { ENTRA_AL_REABRIR } from '../../lib/accesoPadres'
import { casaDebe, textoDeTagEnConfirmacion } from '../../lib/casa'
import { textoDeCobranza } from '../../lib/estadoCobranza'
import { useBajoMd } from '../../lib/medidas'
import { cargaDeLaCasa, estabaSuspendido } from '../../lib/reanudar'
import type { Objetivo } from '../../lib/suspension'
import { cobranza } from '../../tema/tokens'
import { cobradoEnLinea, etiquetaDeMetodo } from '../../lib/metodoPago'
import { MarcaEnLinea } from '../../componentes/MarcaEnLinea'
import { exigir, useSesion } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { claveSolicitudes, textosDeRegreso, useSolicitudes } from '../solicitudes/datos'
import { useAtajo } from '../shell/Shell'
import { AnularTicket } from './AnularTicket'
import { AutorEnLinea, AvisoAnulacionEnLinea } from './CobroEnLinea'
import { useFicha, useTicket, type TicketCreado } from './datos'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
type Impresion = 'inactivo' | 'enviando' | 'enviado' | 'fallo'

// Captura 16 y D-5: el ticket ya está registrado; la impresión sale sola y nunca bloquea "Siguiente".
export function Confirmacion() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const bajoMd = useBajoMd()
  const ticket = useTicket(id)
  const { state } = useLocation() as { state: { tagsCreados?: TicketCreado['tagsCreados']; solicitudDescuentoId?: string | null; solicitudDescuentoEstado?: TicketCreado['solicitudDescuentoEstado']; casa?: { estadoNuevo: string; pagadoHastaNuevo: string | null } | null } | null }
  // Con `state` el ticket acaba de cobrarse (imprime solo); sin él es "Ver ticket" desde la ficha.
  const nuevo = state !== null
  // Qué pasó con cada TAG sale de la respuesta del cobro: solo se conoce al llegar de cobrar (REQ-26, REQ-28).
  const creados = state?.tagsCreados ?? []
  // Spec 028: si el TAG nuevo es de un padre con el acceso suspendido lo dice la ficha; el ticket no lo trae.
  const idTitular = (ticket.data?.titular as { id?: string } | undefined)?.id ?? ''
  const reactivados = (ticket.data?.tags ?? []).filter((x) => x.reanuda)
  const casaReactivada = ticket.data?.casa?.reanuda ? ticket.data.casa : null
  const ficha = useFicha(idTitular, idTitular !== '' && ((!state?.casa && creados.some((c) => c.origen === 'nuevo')) || (nuevo && reactivados.length > 0)))
  const destinoDeCarga = (tagId: string) => !ficha.isSuccess || ficha.isFetching ? null
    : ficha.data.tags.find((x) => x.id === tagId)?.accesoPadresSuspendido === true ? ENTRA_AL_REABRIR : 'entra en la siguiente carga'
  const clientes = useQueryClient()
  // Spec 035: el administrador anula directo (AnularTicket); los demás roles, la solicitud de siempre.
  const esAdmin = useSesion().data?.usuario.rol === 'administrador'
  // Tras anular, el foco va al recuadro ANULADO y no a «Volver»/«Siguiente»: un Enter oprimido o repetido lo sacaría del ticket. En un
  // efecto, porque el recuadro aparece al repintar.
  const anulado = useRef<HTMLDivElement>(null)
  const enfocarAnulado = useRef(false)
  const estadoDelTicket = ticket.data?.estado
  useEffect(() => {
    if (!enfocarAnulado.current || estadoDelTicket !== 'anulado') return
    enfocarAnulado.current = false
    anulado.current?.focus()
  }, [estadoDelTicket])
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
  // Con el ticket ya leído, una relectura que falla no lo quita de la pantalla (spec 035: al anular ya se pinta ANULADO).
  if (!ticket.data) return <ErrorConReintento error={ticket.error} onReintentar={() => void ticket.refetch()} />
  const t = ticket.data
  const titular = t.titular as { id?: string; nombre?: string }
  // Spec 006 (mockups 09 y 10): el cobro con descuento libre dejó una solicitud de revisión; se avisa al llegar de cobrar.
  const avisoDescuento = nuevo && !!state?.solicitudDescuentoId && t.descuentoCentavos > 0
  // Spec 035 (decisión 10): anulado, ya no son ciertos «Qué pasó con cada TAG» ni «Pagado hasta … · ahora …».
  // Spec 036: el que reactivó algo tampoco, para ningún rol: al anularlo vuelve a quedar suspendido.
  const sinEfecto = t.estado === 'anulado' && (esAdmin || reactivados.length > 0 || !!casaReactivada)
  const conCambio = t.casa ? creados.filter((c) => c.origen !== 'nuevo') : creados
  const describe = avisoDescuento ? { 'aria-describedby': 'aviso-descuento' } : {}
  // Spec 020 F2 (frame 10): el ticket lo cobró la pasarela, sin cajero.
  const enLinea = cobradoEnLinea(t)

  return (
    <>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 380px', lg: 'minmax(0, 1fr) 440px' }, gap: 4, alignItems: 'start', maxWidth: 1100 }}>
      <Box component="section" aria-label={`Ticket ${t.folio}`} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, overflow: 'hidden' }}>
        <Box aria-hidden="true" sx={{ height: 8, bgcolor: 'rgba(32, 56, 96, 0.12)', backgroundImage: 'repeating-linear-gradient(45deg, rgba(32,56,96,0.25) 0 1px, transparent 1px 4px)' }} />
        <Box sx={{ p: 4 }}>
          <Ruta tramos={titular.id && titular.nombre ? [{ etiqueta: 'Caja', a: '/' }, { etiqueta: titular.nombre, a: `/titular/${titular.id}` }, { etiqueta: `Ticket ${t.folio}` }] : [{ etiqueta: 'Caja', a: '/' }, { etiqueta: `Ticket ${t.folio}` }]} />
          {t.estado === 'anulado' && (
            <Box ref={anulado} role="note" tabIndex={-1} aria-labelledby="ticket-anulado" aria-describedby="ticket-anulado-detalle"
              sx={{ border: 2, borderColor: 'error.main', borderRadius: 1, p: 2, mb: 2, display: 'inline-block', '&:focus': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 } }}>
              <Typography id="ticket-anulado" variant="h2" component="p" color="error" sx={{ fontSize: 20, fontWeight: 700 }}>ANULADO</Typography>
              <Box id="ticket-anulado-detalle">
                <Typography variant="body2">
                  {t.anuladoPor && t.anuladoPor.id === t.anuladoAutorizoPor?.id ? <>Anuló {t.anuladoPor.nombre}{t.anuladoEn ? ' · ' : ''}</> : (
                    <>
                      {t.anuladoPor && <>Solicitó {t.anuladoPor.nombre} · </>}
                      {t.anuladoAutorizoPor && <>autorizó {t.anuladoAutorizoPor.nombre} · </>}
                    </>
                  )}
                  {t.anuladoEn ? formatoFechaHora(t.anuladoEn) : ''}
                </Typography>
                <Typography variant="body2">Motivo: {t.anuladoMotivo}</Typography>
              </Box>
            </Box>
          )}
          {pendiente && (
            <Typography role="note" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, p: 2, mb: 2 }}>
              Anulación pendiente: la pidió {pendiente.solicitadaPor.nombre} ({pendiente.motivo}). El ticket sigue vigente y cuenta mientras no se autorice.
              {textosDeRegreso(pendiente).length > 0 && <> Si se autoriza: {textosDeRegreso(pendiente).map((x) => x.replace(/\.$/, '')).join(' · ')}.</>}
            </Typography>
          )}
          <Typography variant="body2" color="primary">{nuevo ? 'Ticket guardado' : 'Ticket'}</Typography>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 3 }}>
            <Typography variant="cifra" component="h1" sx={{ fontSize: 40 }}>Folio {t.folio}</Typography>
            <Typography variant="body2" color="text.secondary">{formatoFechaHora(t.fecha)}</Typography>
          </Box>
          {avisoDescuento && (state?.solicitudDescuentoEstado === 'aprobada' ? (
            <Typography id="aviso-descuento" role="status" variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, my: 2 }}>
              <CheckIcon aria-hidden="true" sx={{ fontSize: 18, color: cobranza.ok.ink }} />Descuento de {formatoMoneda(t.descuentoCentavos)} aprobado.
            </Typography>
          ) : (
            <Box id="aviso-descuento" role="status" sx={{ border: 2, borderColor: 'primary.main', borderRadius: 1.5, p: 2, my: 2 }}>
              <Typography sx={{ fontWeight: 700 }}>Se envió la solicitud de descuento a revisión.</Typography>
              <Typography variant="body2">El cobro quedó completo con el descuento de {formatoMoneda(t.descuentoCentavos)}. Aprobarla o rechazarla no cambia este ticket.</Typography>
            </Box>
          ))}
          <Typography sx={{ my: 2, display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>{titular.nombre}{enLinea && <MarcaEnLinea />}</Typography>
          {!sinEfecto && (conCambio.length > 0 || reactivados.length > 0) && (
            <Box component="section" aria-label="Qué pasó con cada TAG" sx={{ borderTop: 1, borderBottom: 1, borderColor: 'hairline', py: 2, my: 2, display: 'grid', gap: 1.5 }}>
              <Typography variant="subtitle2" component="h2">Qué pasó con cada TAG</Typography>
              {reactivados.map((x) => (
                <Reactivado key={x.numero} objetivo={{ tipo: 'tag', numero: x.numero ?? '' }} desde={x.reanuda!.desde} carga={nuevo && x.tagId ? destinoDeCarga(x.tagId) : null} />
              ))}
              {conCambio.flatMap((c) => {
                const nuevoTag = t.tags.find((x) => x.numero === c.numero)
                const hasta = (c.pagadoHasta ?? nuevoTag?.pagadoHastaNuevo) ? `Pagado hasta ${formatoMes((c.pagadoHasta ?? nuevoTag?.pagadoHastaNuevo)!)}` : 'Sin pago'
                return [
                  <Box key={c.tagId}>
                    <Typography>
                      <span style={MONO}>{c.numero}</span> · {c.origen === 'nuevo' ? 'TAG nuevo · activo' : `activo · Reemplaza a ${c.reemplazaA?.numero ?? ''}`}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {/* Spec 008 (P-7): plástico sin cuota; el TAG nace con el estado de su casa (en Moroso: no entra en la carga). */}
                      {c.origen === 'nuevo' && state?.casa ? textoDeTagEnConfirmacion(null, state.casa.estadoNuevo, state.casa.pagadoHastaNuevo)
                        : [hasta, c.origen === 'nuevo' && destinoDeCarga(c.tagId)].filter(Boolean).join(' · ')}
                    </Typography>
                  </Box>,
                  ...(c.reemplazaA ? [
                    <Box key={`${c.tagId}-anterior`}>
                      <Typography sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={MONO}>{c.reemplazaA.numero}</span> <EstadoAdministrativo estado="cancelado" /> · reposición
                      </Typography>
                      <Typography variant="body2" color="text.secondary">Sale en la siguiente carga</Typography>
                    </Box>,
                  ] : []),
                ]
              })}
            </Box>
          )}
          {casaReactivada?.reanuda && !sinEfecto && (
            <Box component="section" aria-label="Qué pasó con la casa" sx={{ borderTop: 1, borderBottom: 1, borderColor: 'hairline', py: 2, my: 2, display: 'grid', gap: 1.5 }}>
              <Typography variant="subtitle2" component="h2">Qué pasó con la casa</Typography>
              <Reactivado objetivo={{ tipo: 'casa', clave: casaReactivada.clave, tags: casaReactivada.tagsCubiertos.length }} desde={casaReactivada.reanuda.desde} carga={nuevo ? cargaDeLaCasa(casaReactivada.tagsCubiertos.length) : null} />
            </Box>
          )}
          {t.renglones.map((r, i) => {
            const tag = t.tags.find((x) => x.tagId === r.tagId)
            return (
              <Box key={i} sx={{ mb: 2 }}>
                {/* El importe nunca se parte (360 px): la descripción es la que pasa a otra línea. */}
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                  <span>{textoDeRenglon(r)}</span>
                  <span style={{ ...MONO, whiteSpace: 'nowrap' }}>{formatoMoneda(r.importeCentavos)}</span>
                </Box>
                {tag && !sinEfecto && (
                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                    <Typography variant="body2" color="text.secondary">Pagado hasta {formatoMes(tag.pagadoHastaNuevo)} · ahora</Typography>
                    <EstadoCobranza estado={tag.estadoNuevo} suspension={tag.suspensionNueva} />
                  </Box>
                )}
                {r.tipo === 'cuota_unidad' && t.casa && !sinEfecto && (
                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                    <Typography variant="body2" color="text.secondary">
                      {/* Reactivada, el mes anterior es el recalculado: no se dice (spec 036, 11). */}
                      Casa: {casaReactivada ? 'pagado hasta' : `${t.casa.pagadoHastaAnterior ? `pagado hasta ${formatoMes(t.casa.pagadoHastaAnterior)}` : 'sin pagos'} →`} {t.casa.pagadoHastaNuevo ? formatoMes(t.casa.pagadoHastaNuevo) : '—'} · ahora
                    </Typography>
                    <EstadoCobranza estado={t.casa.estadoNuevo} suspension={t.casa.suspensionNueva} />
                  </Box>
                )}
                {r.tipo === 'nuevo_tag' && t.casa && !sinEfecto && <Typography variant="body2" color="text.secondary">Plástico · cubierto por la casa</Typography>}
              </Box>
            )
          })}
          {t.descuentoCentavos > 0 && (
            <Box sx={{ display: 'flex', justifyContent: 'space-between', borderTop: 1, borderColor: 'hairline', pt: 2 }}>
              <span>Descuento</span>
              <span style={MONO}>−{formatoMoneda(t.descuentoCentavos)}</span>
            </Box>
          )}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: 1, borderColor: 'hairline', pt: 2, mt: 2 }}>
            <Typography>Total</Typography>
            <Typography variant="cifra" component="span">{formatoMoneda(t.totalCentavos)}</Typography>
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{etiquetaDeMetodo(t.metodo)} · sin factura</Typography>
          {enLinea && <AutorEnLinea fecha={t.fecha} />}
          {/* Spec 008 (frame 18): después del total, cómo quedan los TAGs con la casa. */}
          {t.casa && !sinEfecto && <TagsDeLaCasa reabierto={!nuevo} casa={t.casa} titularId={titular.id} creados={creados.filter((c) => c.origen === 'nuevo')} />}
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
            <Button variant="contained" autoFocus {...describe} onClick={() => (nuevo ? navegar('/') : navegar(-1))} sx={{ gap: 2, height: 40 }}>
              {nuevo ? 'Siguiente' : 'Volver'} <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
            </Button>
            <Button variant="outlined" onClick={imprimir} sx={{ gap: 2 }}>
              Reimprimir <Tecla>Alt R</Tecla>
            </Button>
            <Button variant="text" onClick={descargarCarta}>Descargar PDF carta</Button>
          </>
        )}
        {esAdmin && t.estado === 'vigente' && !pendiente && (
          <AnularTicket key={t.id} t={t} onAnulado={() => { enfocarAnulado.current = true }}>{enLinea && <AvisoAnulacionEnLinea totalCentavos={t.totalCentavos} />}</AnularTicket>
        )}
        {!esAdmin && t.estado === 'vigente' && !pendiente && !anulando && (
          <Button variant="outlined" onClick={() => setAnulando(true)}>Solicitar anulación</Button>
        )}
        {(!esAdmin || pendiente) && enLinea && t.estado === 'vigente' && <AvisoAnulacionEnLinea totalCentavos={t.totalCentavos} />}
        {!esAdmin && anulando && (
          <Box component="section" aria-label={`Solicitar anulación del ticket ${t.folio}`} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3, boxShadow: 8 }}>
            <Typography variant="h2" component="h2" sx={{ fontSize: 18, fontWeight: 700, mb: 1 }}>Solicitar anulación del ticket {t.folio}</Typography>
            {t.casa ? (
              // Spec 008 (R-6): la casa regresa con su cuota y sus TAGs con ella; los plásticos de este ticket se cancelan.
              <>
                <Typography>Si se autoriza, la casa {t.casa.clave} {t.casa.reanuda ? `vuelve a quedar suspendida desde ${formatoMes(t.casa.reanuda.desde)}` : t.casa.pagadoHastaAnterior ? `regresa a pagado hasta ${formatoMes(t.casa.pagadoHastaAnterior)}` : 'queda sin pagos'} y sus TAGs con ella.</Typography>
                {creados.filter((c) => c.origen === 'nuevo').map((c) => <Typography key={c.numero}><span style={MONO}>{c.numero}</span> se cancelará.</Typography>)}
              </>
            ) : creados.length > 0 ? (
              <>
                {/* REQ-29: lo que pasará con cada TAG que este ticket creó o repuso. */}
                <Typography>Si se autoriza:</Typography>
                {creados.flatMap((c) => {
                  const anterior = c.reemplazaA && t.tags.find((x) => x.numero === c.reemplazaA!.numero)
                  return [
                    <Typography key={c.numero}><span style={MONO}>{c.numero}</span> se cancelará</Typography>,
                    ...(c.reemplazaA ? [<Typography key={c.reemplazaA.numero}><span style={MONO}>{c.reemplazaA.numero}</span> vuelve a su estado anterior{anterior ? ` con pagado hasta ${anterior.pagadoHastaAnterior ? formatoMes(anterior.pagadoHastaAnterior) : 'sin pago'}` : ''}</Typography>] : []),
                  ]
                })}
                {t.tags.filter((x) => !creados.some((c) => c.numero === x.numero || c.reemplazaA?.numero === x.numero)).map((x) => <Typography key={x.numero}><span style={MONO}>{x.numero}</span> {comoRegresa(x, 'regresa a ')}</Typography>)}
              </>
            ) : (
              <>
                <Typography>{reactivados.length > 0 ? 'Si se autoriza:' : 'Si se autoriza, cada TAG regresa a:'}</Typography>
                {t.tags.map((x) => <Typography key={x.numero}><span style={MONO}>{x.numero}</span> {comoRegresa(x, reactivados.length > 0 ? 'regresa a ' : '')}</Typography>)}
              </>
            )}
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
          <Button variant="contained" autoFocus fullWidth {...describe} onClick={() => (nuevo ? navegar('/') : navegar(-1))} sx={{ minHeight: 48 }}>{nuevo ? 'Siguiente' : 'Volver'}</Button>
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

/** Cómo queda un TAG si se anula el ticket: el que se reactivó con él vuelve a quedar suspendido (spec 036). */
const comoRegresa = (x: TicketCreado['tags'][number], antes: string) =>
  x.reanuda ? `vuelve a quedar suspendido desde ${formatoMes(x.reanuda.desde)}` : `${antes}pagado hasta ${x.pagadoHastaAnterior ? formatoMes(x.pagadoHastaAnterior) : 'sin pago'}`

/** Spec 036 (10, 11 y 24): el TAG o la casa que este ticket reactivó. */
function Reactivado({ objetivo, desde, carga }: { objetivo: Objetivo; desde: string; carga: string | null }) {
  return (
    <Box>
      <Typography><span style={MONO}>{objetivo.tipo === 'tag' ? objetivo.numero : objetivo.clave}</span> · <strong>{objetivo.tipo === 'tag' ? 'Reactivado' : 'Reactivada'}</strong></Typography>
      <Typography variant="body2" color="text.secondary">{estabaSuspendido(objetivo, desde, carga)}</Typography>
    </Box>
  )
}

type CasaDelTicket = NonNullable<TicketCreado['casa']>

// Spec 008 (pantalla 5): en lugar de "Qué pasó con cada TAG", los TAGs que cubre la casa (también los de otro titular, P-9) y los
// plásticos de este ticket, todos con el pagado de la casa.
export function TagsDeLaCasa({ casa, titularId, creados, reabierto = false }: { reabierto?: boolean; casa: CasaDelTicket; titularId?: string; creados: TicketCreado['tagsCreados'] }) {
  const nuevos = creados.filter((c) => !casa.tagsCubiertos.some((x) => x.numero === c.numero))
  const total = casa.tagsCubiertos.length + nuevos.length
  // Por etiqueta, no por el dato crudo: SUSPENDER/MOROSO → SUSPENDER/SUSPENDIDO es "Moroso" en los dos (spec 017, solo Moroso).
  const reanudada = !!casa.reanuda
  const cambio = reanudada || textoDeCobranza(casa.estadoActual, casa.suspensionActual) !== textoDeCobranza(casa.estadoNuevo, casa.suspensionNueva)
  const vehiculo = (v: CasaDelTicket['tagsCubiertos'][number]['vehiculo']) => v?.descripcion ?? ''
  return (
    <Box component="section" aria-labelledby="tags-de-la-casa" sx={{ borderTop: 1, borderColor: 'hairline', pt: 2, mt: 3 }}>
      <Typography id="tags-de-la-casa" variant="subtitle2" component="h2">
        {casaDebe(casa.estadoNuevo) ? 'TAGs de la casa' : 'TAGs al corriente con la casa'} ({total})
      </Typography>
      <Box component="ul" aria-labelledby="tags-de-la-casa" sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gap: 1.5, mt: 1 }}>
        {casa.tagsCubiertos.map((x) => (
          <Box component="li" key={x.tagId}>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={MONO}>{x.numero}</span>
              <Typography component="span">{vehiculo(x.vehiculo)}{x.titularId !== titularId && <Box component="span" sx={{ color: 'text.secondary' }}>{vehiculo(x.vehiculo) ? ' · ' : ''}de {x.titular}</Box>}</Typography>
              {cambio && <><EstadoCobranza estado={casa.estadoActual} suspension={casa.suspensionActual} suspendido={reanudada ? { desde: null } : null} /><span aria-hidden="true">›</span></>}
              <EstadoCobranza estado={casa.estadoNuevo} suspension={casa.suspensionNueva} />
            </Box>
            <Typography variant="body2" color="text.secondary">{textoDeTagEnConfirmacion(casa.estadoActual, casa.estadoNuevo, casa.pagadoHastaNuevo, { reanudada, reabierto })}</Typography>
          </Box>
        ))}
        {nuevos.map((c) => (
          <Box component="li" key={c.tagId}>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={MONO}>{c.numero}</span>
              <Typography component="span">nuevo</Typography>
              <EstadoCobranza estado={casa.estadoNuevo} suspension={casa.suspensionNueva} />
            </Box>
            <Typography variant="body2" color="text.secondary">{textoDeTagEnConfirmacion(null, casa.estadoNuevo, casa.pagadoHastaNuevo, { reabierto })}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  )
}

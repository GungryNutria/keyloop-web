import CheckIcon from '@mui/icons-material/Check'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType, useParams } from 'react-router-dom'
import { BarraDeAccion } from '../../componentes/BarraDeAccion'
import { Ruta } from '../../componentes/Ruta'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { EstadoAdministrativo, EstadoCobranza } from '../../componentes/Indicadores'
import { Tecla } from '../../componentes/Tecla'
import { formatoPlazo, NO_ENTREGUES } from '../../lib/anulacion'
import { descargarArchivo } from '../../lib/descarga'
import { formatoFechaHora, formatoMes, formatoMoneda } from '../../lib/formato'
import { imprimirTicket } from '../../lib/impresion'
import { textoDeRenglon } from '../../lib/renglones'
import { cuentaConSaldo } from '../../lib/saldo'
import { ENTRA_AL_REABRIR } from '../../lib/accesoPadres'
import { casaDebe, textoDeTagEnConfirmacion } from '../../lib/casa'
import { textoDeCobranza } from '../../lib/estadoCobranza'
import { useBajoMd } from '../../lib/medidas'
import { cargaDeLaCasa, estabaSuspendido } from '../../lib/reanudar'
import type { Objetivo } from '../../lib/suspension'
import { cobranza } from '../../tema/tokens'
import { cobradoEnLinea, etiquetaDeMetodo } from '../../lib/metodoPago'
import { MarcaEnLinea } from '../../componentes/MarcaEnLinea'
import { useSesion } from '../../sesion/sesion'
import { textosDeRegreso, useSolicitudes } from '../solicitudes/datos'
import { useAtajo } from '../shell/Shell'
import { AnularTicket } from './AnularTicket'
import { AnularYCobrar, loHaceOtro } from './AnularYCobrar'
import { FacturaDelTicket } from '../facturacion/FacturaDelTicket'
import { useDocumentos } from '../documentos/datos'
import type { DesdeElAlta } from '../documentos/Documentos'
import { FALTA } from '../documentos/piezas'
import { cuantosFaltan } from '../documentos/textos'
import { AutorEnLinea, AvisoAnulacionEnLinea } from './CobroEnLinea'
import { useFicha, useTicket, type TicketCreado } from './datos'
import { SolicitarAnulacion } from './SolicitarAnulacion'
import { ConSaldo, seCobraDeNuevo, textoDePendiente, TicketLigado, TrasAnular } from './TicketAnulado'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
type Impresion = 'inactivo' | 'enviando' | 'enviado' | 'fallo'
/** Las llegadas que ya se mandaron a imprimir: si la pantalla se vuelve a montar (entró otra persona en otra pestaña), no se repite. */
const yaImpresas = new Set<string>()

// Captura 16 y D-5: el ticket ya está registrado; la impresión sale sola y nunca bloquea "Siguiente".
export function Confirmacion() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const bajoMd = useBajoMd()
  const ticket = useTicket(id)
  const { key: llegada, state } = useLocation() as { key: string; state: { tagsCreados?: TicketCreado['tagsCreados']; solicitudDescuentoId?: string | null; solicitudDescuentoEstado?: TicketCreado['solicitudDescuentoEstado']; casa?: { estadoNuevo: string; pagadoHastaNuevo: string | null } | null; alta?: DesdeElAlta } | null }
  // Con `state` el ticket acaba de cobrarse (imprime solo); sin él es "Ver ticket" desde la ficha.
  const nuevo = state !== null
  // Qué pasó con cada TAG sale de la respuesta del cobro: solo se conoce al llegar de cobrar (REQ-26, REQ-28).
  const creados = state?.tagsCreados ?? []
  // Spec 028: si el TAG nuevo es de un padre con el acceso suspendido lo dice la ficha; el ticket no lo trae.
  const idTitular = (ticket.data?.titular as { id?: string } | undefined)?.id ?? ''
  // Spec 045: al terminar un alta siguen los documentos, si faltan. Se espera a saberlo: «Siguiente» no debe cambiar bajo el dedo.
  const deAlta = state?.alta
  const documentos = useDocumentos(idTitular, '', !!deAlta && idTitular !== '')
  const faltan = deAlta && documentos.vigente ? cuantosFaltan(documentos.vigente) : 0
  const esperaDocumentos = !!deAlta && documentos.q.isLoading
  const reactivados = (ticket.data?.tags ?? []).filter((x) => x.reanuda)
  const casaReactivada = ticket.data?.casa?.reanuda ? ticket.data.casa : null
  // Spec 043: a un titular dado de baja no se le cobra de nuevo.
  const ficha = useFicha(idTitular, idTitular !== '' && ((!!ticket.data && seCobraDeNuevo(ticket.data)) || (!state?.casa && creados.some((c) => c.origen === 'nuevo')) || (nuevo && reactivados.length > 0)))
  const destinoDeCarga = (tagId: string) => !ficha.isSuccess || ficha.isFetching ? null
    : ficha.data.tags.find((x) => x.id === tagId)?.accesoPadresSuspendido === true ? ENTRA_AL_REABRIR : 'entra en la siguiente carga'
  // Spec 035: el administrador anula directo (AnularTicket); los demás roles, la solicitud de siempre.
  const rol = useSesion().data?.usuario.rol
  const esAdmin = rol === 'administrador'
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
  // Spec 052: con su formulario abierto se va el botón de la otra anulación, y al revés.
  const [anulaYCobra, setAnulaYCobra] = useState(false)
  // UX-Q27: por debajo de 1024 px el ticket no se imprime solo; la confirmación ofrece Imprimir y Descargar PDF.
  // El `state` sigue en el historial al regresar con la flecha y al recargar, aunque ya sea otra persona: ahí no se imprime solo.
  const regresa = useNavigationType() === 'POP'
  const [imprimeSolo] = useState(() => nuevo && !bajoMd && !regresa && !yaImpresas.has(llegada))
  const [impresion, setImpresion] = useState<Impresion>(imprimeSolo ? 'enviando' : 'inactivo')
  const [falloPdf, setFalloPdf] = useState(false)

  const mandar = () => void imprimirTicket(id).then(() => setImpresion('enviado'), () => setImpresion('fallo'))
  const imprimir = () => { setImpresion('enviando'); mandar() }
  const descargarCarta = () => {
    setFalloPdf(false)
    descargarArchivo(`/api/v1/tickets/${encodeURIComponent(id)}/pdf?formato=carta`, `ticket-${ticket.data?.folio ?? id}-carta.pdf`, true).catch(() => setFalloPdf(true))
  }
  const descargarPdf = () => {
    setFalloPdf(false)
    descargarArchivo(`/api/v1/tickets/${encodeURIComponent(id)}/pdf`, `ticket-${ticket.data?.folio ?? id}.pdf`).catch(() => setFalloPdf(true))
  }
  useEffect(() => {
    if (!imprimeSolo || yaImpresas.has(llegada)) return
    yaImpresas.add(llegada)
    mandar()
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
  // Spec 043: para ningún rol.
  const sinEfecto = t.estado === 'anulado'
  // Que está pedida lo dice el ticket. La solicitud (`pendiente`) solo la lee quien puede verla, y dice qué pasaría con cada TAG.
  const porAutorizar = t.estado === 'vigente' && (!!t.anulacionPendiente || !!pendiente)
  const fueraDePlazo = t.plazoAnular?.vencido === true
  const anulable = t.estado === 'vigente' && !porAutorizar && !fueraDePlazo
  const conCambio = t.casa ? creados.filter((c) => c.origen !== 'nuevo') : creados
  const textoFaltan = `${faltan === 1 ? 'Falta 1 documento' : `Faltan ${faltan} documentos`} de ${titular.nombre ?? 'esta persona'}`
  const seguir = () => navegar(`/titular/${idTitular}/documentos`, { state: { alta: deAlta } })
  const describe = avisoDescuento ? { 'aria-describedby': 'aviso-descuento' } : {}
  // Spec 020 F2 (frame 10): el ticket lo cobró la pasarela, sin cajero.
  const enLinea = cobradoEnLinea(t)
  // Spec 042: en $0.00 no hubo método; la API guarda uno de relleno.
  const sinCobro = !!t.entrega && t.totalCentavos === 0
  const suTagNuevo = t.entrega ? creados.filter((c) => c.origen === 'nuevo') : []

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
                  {/* Spec 052 (15): sin solicitud ni autorización, al cobrar el ticket que lo sustituye. */}
                  {t.anulacionSinAutorizacion ? <>Anuló {t.anuladoPor?.nombre} <strong>sin autorización</strong>, al cobrar de nuevo{t.anuladoEn ? ' · ' : ''}</>
                    : t.anuladoPor && t.anuladoPor.id === t.anuladoAutorizoPor?.id ? <>Anuló {t.anuladoPor.nombre}{t.anuladoEn ? ' · ' : ''}</> : (
                    <>
                      {t.anuladoPor && <>Solicitó {t.anuladoPor.nombre} · </>}
                      {t.anuladoAutorizoPor && <>autorizó {t.anuladoAutorizoPor.nombre} · </>}
                    </>
                  )}
                  {t.anuladoEn ? formatoFechaHora(t.anuladoEn) : ''}
                </Typography>
                <Typography variant="body2">Motivo: {t.anuladoMotivo}</Typography>
              </Box>
              <TrasAnular t={t} idTitular={idTitular} deBaja={ficha.data !== undefined && ficha.data.estado !== 'activo'} rol={rol} />
            </Box>
          )}
          {porAutorizar && (
            <Box role="note" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, p: 2, mb: 2 }}>
              <strong>Anulación pendiente.</strong> {textoDePendiente(t.anulacionPendiente, t.totalCentavos, pendiente?.solicitadaPor.nombre)}
              {pendiente && textosDeRegreso(pendiente).length > 0 && <> Si se autoriza: {textosDeRegreso(pendiente).map((x) => x.replace(/\.$/, '')).join(' · ')}.</>}
              {(t.anulacionPendiente?.devolucion?.montoCentavos ?? 0) > 0 && <Box component="strong" sx={{ display: 'block' }}>{NO_ENTREGUES}</Box>}
            </Box>
          )}
          <Typography variant="body2" color="primary">{nuevo ? 'Ticket guardado' : 'Ticket'}</Typography>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 3 }}>
            <Typography variant="cifra" component="h1" sx={{ fontSize: 40 }}>Folio {t.folio}</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>{formatoFechaHora(t.fecha)}</Typography>
          </Box>
          {t.entrega && <Typography sx={{ fontWeight: 700 }}>{t.entrega.leyenda}</Typography>}
          {t.sustituyeA && <Typography>Sustituye al <TicketLigado t={t.sustituyeA} /></Typography>}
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
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      {/* Spec 008 (P-7): plástico sin cuota; el TAG nace con el estado de su casa (en Moroso: no entra en la carga). */}
                      {t.entrega ? 'Entra en la siguiente carga' : c.origen === 'nuevo' && state?.casa ? textoDeTagEnConfirmacion(null, state.casa.estadoNuevo, state.casa.pagadoHastaNuevo)
                        : [hasta, c.origen === 'nuevo' && destinoDeCarga(c.tagId)].filter(Boolean).join(' · ')}
                    </Typography>
                  </Box>,
                  ...(c.reemplazaA ? [
                    <Box key={`${c.tagId}-anterior`}>
                      <Typography sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={MONO}>{c.reemplazaA.numero}</span> <EstadoAdministrativo estado="cancelado" /> · reposición
                      </Typography>
                      <Typography variant="body2" sx={{ color: 'text.secondary' }}>Sale en la siguiente carga</Typography>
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
                  <span>{textoDeRenglon(r, r.tipo === 'nuevo_tag' && suTagNuevo.length === 1 ? suTagNuevo[0]!.numero : undefined)}</span>
                  <span style={{ ...MONO, whiteSpace: 'nowrap' }}>{formatoMoneda(r.importeCentavos)}</span>
                </Box>
                {tag && !sinEfecto && (
                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>Pagado hasta {formatoMes(tag.pagadoHastaNuevo)} · ahora</Typography>
                    <EstadoCobranza estado={tag.estadoNuevo} suspension={tag.suspensionNueva} />
                  </Box>
                )}
                {r.tipo === 'cuota_unidad' && t.casa && !sinEfecto && (
                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      {/* Reactivada, el mes anterior es el recalculado: no se dice (spec 036, 11). */}
                      Casa: {casaReactivada ? 'pagado hasta' : `${t.casa.pagadoHastaAnterior ? `pagado hasta ${formatoMes(t.casa.pagadoHastaAnterior)}` : 'sin pagos'} →`} {t.casa.pagadoHastaNuevo ? formatoMes(t.casa.pagadoHastaNuevo) : '—'} · ahora
                    </Typography>
                    <EstadoCobranza estado={t.casa.estadoNuevo} suspension={t.casa.suspensionNueva} />
                  </Box>
                )}
                {r.tipo === 'nuevo_tag' && t.casa && !sinEfecto && <Typography variant="body2" sx={{ color: 'text.secondary' }}>Plástico · cubierto por la casa</Typography>}
              </Box>
            )
          })}
          {t.descuentoCentavos > 0 && (
            <Box sx={{ display: 'flex', justifyContent: 'space-between', borderTop: 1, borderColor: 'hairline', pt: 2 }}>
              <span>Descuento</span>
              <span style={MONO}>−{formatoMoneda(t.descuentoCentavos)}</span>
            </Box>
          )}
          {t.ivaCentavos > 0 && (
            <Box sx={{ borderTop: 1, borderColor: 'hairline', pt: 2, mt: 2, display: 'grid', gap: 1 }}>
              {([['Subtotal', t.totalSinIvaCentavos], [`IVA ${t.ivaBp / 100} %`, t.ivaCentavos]] as const).map(([k, v]) => (
                <Box key={k} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}><span>{k}</span><span style={MONO}>{formatoMoneda(v)}</span></Box>
              ))}
            </Box>
          )}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: 1, borderColor: 'hairline', pt: 2, mt: 2 }}>
            <Typography>Total</Typography>
            <Typography variant="cifra" component="span">{formatoMoneda(t.totalCentavos)}</Typography>
          </Box>
          <ConSaldo t={t} />
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>{sinCobro ? 'Entrega sin cobro' : cuentaConSaldo(t) ? (t.requiereFactura ? 'Con factura' : 'Sin factura') : `${etiquetaDeMetodo(t.metodo)} · ${t.requiereFactura ? 'con' : 'sin'} factura`}</Typography>
          {enLinea && <AutorEnLinea fecha={t.fecha} />}
          {t.factura && <FacturaDelTicket factura={t.factura} />}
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
            {faltan > 0 ? (
              <>
                <Typography sx={{ ...FALTA, textAlign: 'center' }}>{textoFaltan}</Typography>
                <Button variant="contained" autoFocus {...describe} onClick={seguir} sx={{ gap: 2, minHeight: 44 }}>Seguir con documentos <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>
                <Button variant="outlined" onClick={() => navegar('/')} sx={{ minHeight: 44 }}>Terminar después</Button>
              </>
            ) : !esperaDocumentos && (
              <Button variant="contained" autoFocus {...describe} onClick={() => (nuevo ? navegar('/') : navegar(-1))} sx={{ gap: 2, height: 40 }}>
                {nuevo ? 'Siguiente' : 'Volver'} <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
              </Button>
            )}
            <Button variant="outlined" onClick={imprimir} sx={{ gap: 2 }}>
              Reimprimir <Tecla>Alt R</Tecla>
            </Button>
            <Button variant="text" onClick={descargarCarta}>Descargar PDF carta</Button>
          </>
        )}
        {t.estado === 'vigente' && !porAutorizar && fueraDePlazo && (
          <Box role="note" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, bgcolor: 'background.paper', p: 3 }}>
            <strong>Ya no se puede anular</strong>
            <Typography>Solo se puede en las 48 horas después {sinCobro ? 'de la entrega' : 'del cobro'}.{t.plazoAnular?.hasta && ` El plazo terminó el ${formatoPlazo(t.plazoAnular.hasta)}.`}</Typography>
          </Box>
        )}
        {esAdmin && anulable && !anulaYCobra && (
          <AnularTicket key={t.id} t={t} onAnulado={() => { enfocarAnulado.current = true }} onAbierto={setAnulando}>{enLinea && <AvisoAnulacionEnLinea totalCentavos={t.totalCentavos} />}</AnularTicket>
        )}
        {!esAdmin && anulable && !anulando && !anulaYCobra && (
          <Button variant="outlined" onClick={() => setAnulando(true)}>Solicitar anulación</Button>
        )}
        {(!esAdmin || porAutorizar) && enLinea && t.estado === 'vigente' && <AvisoAnulacionEnLinea totalCentavos={t.totalCentavos} />}
        {!esAdmin && anulable && anulando && <SolicitarAnulacion t={t} onCerrar={() => setAnulando(false)} />}
        {/* Spec 052 (01, 02 y 10): vigente y en plazo, para los tres roles; con una anulación pendiente se ve, pero no hace nada. */}
        {t.estado === 'vigente' && !fueraDePlazo && !anulando && idTitular && !loHaceOtro(t, rol) && (
          <AnularYCobrar t={t} idTitular={idTitular} pendiente={porAutorizar} abierto={anulaYCobra && !porAutorizar} onAbrir={() => setAnulaYCobra(true)} onCerrar={() => setAnulaYCobra(false)} />
        )}
        {impresion === 'fallo' && (
          <Box role="alert" sx={{ border: 1, borderColor: 'error.main', borderRadius: 1.5, p: 3 }}>
            <Typography variant="subtitle2" color="error">Si la impresión falla</Typography>
            <Typography>No se pudo imprimir, pero el ticket {t.folio} sí quedó registrado.</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>Pulsa {bajoMd ? 'Imprimir' : 'Reimprimir'}. Siguiente sigue disponible.</Typography>
          </Box>
        )}
        {falloPdf && <Typography role="alert" color="error">No se pudo descargar el PDF. Revisa la conexión y vuelve a intentarlo.</Typography>}
      </Box>
    </Box>
    {bajoMd && (
      <BarraDeAccion aria-label="Acciones del ticket">
        <Box sx={{ display: 'grid', gap: 2 }}>
          {/* Foco inicial en "Siguiente" (FX-8 paso 8, AC-UX-23). */}
          {faltan > 0 ? (
            <>
              <Typography sx={{ ...FALTA, textAlign: 'center' }}>{textoFaltan}</Typography>
              <Button variant="contained" autoFocus fullWidth {...describe} onClick={seguir} sx={{ minHeight: 48 }}>Seguir con documentos</Button>
              <Button variant="outlined" fullWidth onClick={() => navegar('/')} sx={{ minHeight: 44 }}>Terminar después</Button>
            </>
          ) : !esperaDocumentos && <Button variant="contained" autoFocus fullWidth {...describe} onClick={() => (nuevo ? navegar('/') : navegar(-1))} sx={{ minHeight: 48 }}>{nuevo ? 'Siguiente' : 'Volver'}</Button>}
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

/** Spec 036 (10, 11 y 24): el TAG o la casa que este ticket reactivó. */
function Reactivado({ objetivo, desde, carga }: { objetivo: Objetivo; desde: string; carga: string | null }) {
  return (
    <Box>
      <Typography><span style={MONO}>{objetivo.tipo === 'tag' ? objetivo.numero : objetivo.clave}</span> · <strong>{objetivo.tipo === 'tag' ? 'Reactivado' : 'Reactivada'}</strong></Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>{estabaSuspendido(objetivo, desde, carga)}</Typography>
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
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>{textoDeTagEnConfirmacion(casa.estadoActual, casa.estadoNuevo, casa.pagadoHastaNuevo, { reanudada, reabierto })}</Typography>
          </Box>
        ))}
        {nuevos.map((c) => (
          <Box component="li" key={c.tagId}>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={MONO}>{c.numero}</span>
              <Typography component="span">nuevo</Typography>
              <EstadoCobranza estado={casa.estadoNuevo} suspension={casa.suspensionNueva} />
            </Box>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>{textoDeTagEnConfirmacion(null, casa.estadoNuevo, casa.pagadoHastaNuevo, { reabierto })}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  )
}

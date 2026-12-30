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
import { FaltaEfectivo } from '../../componentes/FaltaEfectivo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Ruta } from '../../componentes/Ruta'
import { Tecla } from '../../componentes/Tecla'
import { LIBRA_LA_BARRA, useALaVista } from '../../lib/aLaVista'
import { formatoFecha, formatoFechaHora, formatoMoneda, formatoMonedaConSigno } from '../../lib/formato'
import { exigir, type SesionVista } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import type { TicketDetalle } from '../titular/datos'
import { ErrorDeApi } from '../../api/errores'
import { avisoDeResolucion, CAMBIO_DEL_SUGERIDO, cuerpoDeAprobar, erroresDeDecision, hayErrores, montosDeDecision, SIN_ERRORES, textoDeAprobar } from '../../lib/suspension'
import { useBajoSm } from '../../lib/medidas'
import { useFacturacion } from '../facturacion/datos'
import { Facturas } from '../facturacion/Facturas'
import { AjusteQueSePide } from './AjusteQueSePide'
import { HistorialDeSolicitudes, MarcaAutomatica } from './HistorialDeSolicitudes'
import { ReembolsoAprobado } from './ReembolsoAprobado'
import { AlAprobar, claveDelSugerido, DatosDeSuspension, enfocarErrorDeReembolso, tituloDeSuspension, useDecisionReembolso } from './DetalleSuspension'
import { crearCandado } from '../../lib/candado'
import { avisoDeAnulado, enQue, errorDeAnular, formatoPlazo, textoDeAprobada, textoDePedida, type cuerpoDeDevolucion } from '../../lib/anulacion'
import { RENGLON_LEGIBLE } from '../../tema/tokens'
import { useDevolucion } from '../titular/devolucion'
import { useCambioSinElegir } from './cambioSinElegir'
import { hace, refrescarTrasAplicar, regresosAparte, textoDeRegreso, textoDeRegresoDeCasa, useSolicitudes, useTicketsDe, type Solicitud } from './datos'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
const OCULTO = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const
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

/** Spec 011: "Saldo calculado $X → $Y", con Y = saldo calculado + correcciones (spec 057) + ajuste total. Con desglose (spec 053), solo en cuánto quedaría: la solicitud no trae el saldo actual, que puede llevar otro ajuste. */
const saldosDelAjuste = (a: NonNullable<Solicitud['cierreAjuste']>) => {
  const quedaria = formatoMoneda(a.saldoCalculadoCentavos + (a.correccionCentavos ?? 0) + a.ajusteCentavos)
  return a.ajusteDesglose ? `Saldo a continuar: quedaría en ${quedaria}` : `Saldo calculado ${formatoMoneda(a.saldoCalculadoCentavos)} → ${quedaria}`
}

const anulado = (s: Solicitud) => s.tipo === 'descuento_libre' && s.ticketEstado === 'anulado'
const ESQUEMA: Record<string, string> = { mensual: 'Mensualidad', anual: 'Anualidad', ciclo: 'Ciclo escolar' }

const nombreDe = (t?: TicketDetalle) => (t?.titular as { nombre?: string } | undefined)?.nombre

type Vista = 'autorizar' | 'mias' | 'facturas' | 'historial'
const VISTA: Record<Vista, string> = { autorizar: 'Por autorizar', mias: 'Mis solicitudes', facturas: 'Facturas', historial: 'Historial' }

// Captura 11 (T-21) y FX-11: la bandeja del supervisor y del administrador, y "Mis solicitudes" de todos.
export function Solicitudes({ sesion }: { sesion: SesionVista }) {
  const supervisa = sesion.usuario.rol !== 'cajero'
  // Spec 035 (R6): el Historial va en la URL con sus filtros y su página; es de supervisor y administrador (la API da 403 al cajero).
  const [params, setParams] = useSearchParams()
  const movil = useBajoSm()
  const [lista, setLista] = useState<'autorizar' | 'mias'>(supervisa ? 'autorizar' : 'mias')
  // Spec 044: «Facturas» igual; con una API que todavía no factura, no está.
  const { catalogo, esperando, fallo, reintentar } = useFacturacion(supervisa)
  const hayFacturas = !!catalogo || !!fallo
  const enUrl = supervisa ? params.get('vista') : null
  const esperaFacturas = enUrl === 'facturas' && esperando
  const vista: Vista = enUrl === 'historial' || (enUrl === 'facturas' && (hayFacturas || esperando)) ? enUrl : lista
  // Entre «Por autorizar» y «Mis solicitudes» la URL no cambia: «Atrás» sale de Solicitudes, como siempre.
  const irA = (v: Vista) => {
    const propia = v === 'historial' || v === 'facturas'
    if (!propia) setLista(v)
    if (propia || enUrl) setParams(propia ? { vista: v } : {})
  }
  const privada = sesion.privadaActiva?.nombre ?? ''
  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Solicitudes' }]} />
      <Typography variant="h1" component="h1">Solicitudes</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{VISTA[vista]} · {privada}</Typography>
      {supervisa && (
        <Tabs value={vista} variant={movil ? 'scrollable' : 'standard'} scrollButtons={false} onChange={(_, v: Vista) => irA(v)} aria-label="Solicitudes" sx={{ mb: 3, minHeight: 36, '& .MuiTab-root': { minHeight: { xs: 44, md: 36 }, px: { xs: 2, sm: 4 }, textTransform: 'none', fontSize: 15 } }}>
          <Tab value="autorizar" label={VISTA.autorizar} />
          <Tab value="mias" label={VISTA.mias} />
          {(hayFacturas || esperaFacturas) && <Tab value="facturas" label={VISTA.facturas} />}
          <Tab value="historial" label={VISTA.historial} />
        </Tabs>
      )}
      {vista === 'historial' ? <HistorialDeSolicitudes /> : vista === 'facturas' ? (catalogo ? <Facturas catalogo={catalogo} /> : fallo ? <ErrorConReintento error={fallo} onReintentar={() => void reintentar()} /> : <Cargando />) : vista === 'autorizar' ? <Bandeja sesion={sesion} /> : <Mias sesion={sesion} />}
    </>
  )
}

function Bandeja({ sesion }: { sesion: SesionVista }) {
  const lista = useSolicitudes({ estado: 'pendiente' }, { cada: 30_000 })
  // Las más antiguas primero (FX-11 paso 4); la API las entrega de la más nueva a la más vieja.
  // Lo que se acaba de resolver sale en ese momento: mientras se relee la lista no se vuelve a ofrecer.
  const [resueltas, setResueltas] = useState<ReadonlySet<string>>(new Set())
  const orden = (lista.data?.items ?? []).filter((s) => !resueltas.has(s.id)).reverse()
  const tickets = useTicketsDe(orden)
  const [elegida, setElegida] = useState<string | null>(null)
  const [anuncio, setAnuncio] = useState('')
  // Otra persona la resolvió antes: el aviso queda aquí porque el detalle de esa solicitud ya no se muestra.
  const [yaResuelta, setYaResuelta] = useState<string | null>(null)
  const quitar = (id: string) => setResueltas((r) => new Set(r).add(id))
  const bandeja = useRef<HTMLDivElement>(null)
  const caja = useRef<HTMLDivElement>(null)
  const actual = orden.find((s) => s.id === elegida) ?? orden[0]
  const hay = orden.length > 0

  // La lista toma el foco solo al abrir: una solicitud que llega después no se lo quita a nadie.
  const cargada = lista.data !== undefined
  useEffect(() => { if (cargada) caja.current?.focus() }, [cargada])
  const esMismoImpulso = useCambioSinElegir({ id: cargada ? actual?.id ?? '' : null, version: claveDelSugerido(actual?.suspension?.sugerido), completa: !actual?.ticketId || !!tickets.get(actual.ticketId)?.data, elegida, destino: bandeja, lista: caja })

  // La API dice si este usuario la puede autorizar (AC-UX-37): ni lo que pidió ni lo que cobró.
  const noAutoriza = (s: Solicitud) => !s.autorizable
  const i = actual ? orden.indexOf(actual) : 0
  const mover = (d: number) => setElegida(orden[Math.min(orden.length - 1, Math.max(0, i + d))]!.id)

  const tablero = (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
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
            else if (e.key === 'Enter' && actual && !noAutoriza(actual)) {
              e.preventDefault()
              // Un Enter oprimido o repetido (también el que abrió esta pantalla) no aprueba.
              if (!e.repeat && !esMismoImpulso(e.timeStamp, true)) document.getElementById('aprobar-solicitud')?.click()
            }
            else if ((e.key === 'r' || e.key === 'R') && actual && !noAutoriza(actual)) { e.preventDefault(); document.getElementById('rechazar-solicitud')?.click() }
          }}
          sx={{ outline: 'none', '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 } }}
        >
          {orden.map((s) => {
            const t = tickets.get(s.ticketId ?? '')?.data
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
                    {(s.devolucionPedida?.montoCentavos ?? 0) > 0 && <> · Devolver {formatoMoneda(s.devolucionPedida!.montoCentavos)}</>}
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
      {/* Al llegar su ticket no vuelve a empezar: se perdería el motivo que ya se estaba escribiendo. */}
      {actual && <Detalle key={actual.id} s={actual} privadaId={sesion.privadaActiva?.id} ticket={tickets.get(actual.ticketId ?? '')?.data} fallaTicket={tickets.get(actual.ticketId ?? '')?.isError ?? false} onReleerTicket={() => void tickets.get(actual.ticketId ?? '')?.refetch()} ajena={noAutoriza(actual)} esMismoImpulso={esMismoImpulso} onIntento={() => { setAnuncio(''); setYaResuelta(null) }} onAnuncio={setAnuncio} onResuelta={quitar} onYaResuelta={(id, mensaje) => { quitar(id); setYaResuelta(mensaje) }} onReleer={() => void lista.refetch()} />}
    </Box>
  )
  return (
    // Tras resolver, el foco queda aquí y no en la lista ni en Aprobar, que ya son de la siguiente: Enter no hace nada. Las flechas (o Tab)
    // regresan a la lista para resolver la que sigue a propósito. R no se atiende aquí: quien escribía el motivo de la anterior cuando
    // cambió seguiría escribiendo en el de la nueva.
    <Box
      ref={bandeja}
      role="group"
      tabIndex={-1}
      aria-label={VISTA.autorizar}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.target !== e.currentTarget || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
        e.preventDefault()
        caja.current?.focus()
      }}
      sx={{ position: 'relative', outline: 'none', '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 } }}
    >
      <Box role="status" sx={OCULTO}>{anuncio}</Box>
      {yaResuelta && <Typography role="alert" color="error" sx={{ mb: 2 }}>{yaResuelta}</Typography>}
      {lista.isPending ? <Cargando />
        : lista.isError ? <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} />
        : hay ? tablero
        : <Typography role="status" color="text.secondary">No hay solicitudes por autorizar en {sesion.privadaActiva?.nombre}.</Typography>}
    </Box>
  )
}

function Detalle({ s, privadaId, ticket, fallaTicket, onReleerTicket, ajena, esMismoImpulso, onIntento, onAnuncio, onResuelta, onYaResuelta, onReleer }: {
  s: Solicitud
  privadaId: string | undefined
  ticket?: TicketDetalle
  /** No se pudo leer el ticket. */
  fallaTicket: boolean
  onReleerTicket: () => void
  ajena: boolean
  /** ¿La pulsación iba para la solicitud que estaba antes que esta? Si lo era, reinicia la espera. */
  esMismoImpulso: (en: number) => boolean
  /** Antes de mandar: se quita lo que decía el intento anterior (dos anuncios iguales seguidos no se leerían). */
  onIntento: () => void
  /** Para el lector de pantalla, cuando no sale un aviso visible. */
  onAnuncio: (texto: string) => void
  onResuelta: (id: string) => void
  /** La API contestó que otra persona ya la resolvió. */
  onYaResuelta: (id: string, mensaje: string) => void
  onReleer: () => void
}) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const [motivo, setMotivo] = useState('')
  // El motivo se abre al pedirlo; con otra solicitud empieza cerrado (`key` en la bandeja).
  const [rechazando, setRechazando] = useState(false)
  // Spec 019 (UX-6) y T-0 019: la decisión del reembolso en dos partes; aprobar la manda SIEMPRE (las dos en 0 = sin reembolso).
  const sugerido = s.suspension?.sugerido
  const [decision, setDecision] = useDecisionReembolso(sugerido)
  const [intento, setIntento] = useState(false)
  const montos = montosDeDecision(decision, sugerido)
  // Spec 043: vale lo que decide quien autoriza. Sin ver el ticket (cuánto se cobró, cómo y qué se devuelve) no se aprueba.
  const devolucion = useDevolucion({ metodo: ticket?.metodo ?? '', totalCentavos: ticket?.totalCentavos ?? 0 }, s.devolucionPedida, true)
  const faltaTicket = s.tipo === 'anulacion' && !ticket
  // Dos clics antes del repintado mandaban dos veces, y el segundo decía que la había resuelto otra persona.
  const [candado] = useState(crearCandado)
  const resolver = {
    // Sin red también se intenta (y falla): en pausa, TanStack la mandaría sola al volver la conexión, sin nadie enfrente.
    networkMode: 'always' as const,
    onMutate: onIntento,
    onSuccess: () => {
      refrescarTrasAplicar(clientes)
      onResuelta(s.id)
    },
    // 409 SOLICITUD_RESUELTA: sale de la lista y se relee ya, sin esperar los 30 s; el mensaje dice de cuál se trata.
    onError: (e: Error) => {
      candado.soltar()
      if (!(e instanceof ErrorDeApi) || e.error.codigo !== 'SOLICITUD_RESUELTA') return
      refrescarTrasAplicar(clientes)
      onYaResuelta(s.id, `${titulo(s, ticket?.totalCentavos)}: ${mensajeDe(e)}`)
    },
  }
  const aprobar = useMutation({
    networkMode: resolver.networkMode,
    mutationFn: (deAnular: ReturnType<typeof cuerpoDeDevolucion>) => exigir(api.POST('/api/v1/solicitudes/{id}/aprobar', {
      params: { path: { id: s.id } },
      body: s.tipo === 'anulacion' ? deAnular : cuerpoDeAprobar(s.tipo, decision, sugerido),
    })),
    onMutate: resolver.onMutate,
    onSuccess: (_, deAnular) => {
      resolver.onSuccess()
      if (s.tipo === 'anulacion') avisar(avisoDeAnulado(s.ticketFolio, deAnular.devolucion, true))
      else if (s.tipo === 'gasto_cancelacion' && s.gasto) avisar(`Gasto ${s.gasto.folio} cancelado.`)
      else if (s.tipo === 'suspension') avisar(avisoDeResolucion({ aprobada: true, montoCentavos: montos.caja, metodo: decision.metodo, enLineaCentavos: montos.enLinea }))
      else onAnuncio('Solicitud aprobada.')
    },
    // 409 SUGERIDO_CAMBIO o 422 REEMBOLSO_REQUERIDO/REEMBOLSO_EXCEDE: el sugerido (o su reparto entre caja y tarjeta) se recalculó; se
    // relee la bandeja y la decisión arranca con el nuevo.
    onError: (e) => {
      resolver.onError(e)
      if (e instanceof ErrorDeApi && CAMBIO_DEL_SUGERIDO.has(e.error.codigo)) onReleer()
    },
  })
  const rechazar = useMutation({
    networkMode: resolver.networkMode,
    mutationFn: () => exigir(api.POST('/api/v1/solicitudes/{id}/rechazar', { params: { path: { id: s.id } }, body: { motivo: motivo.trim() } })),
    onMutate: resolver.onMutate,
    onSuccess: () => {
      resolver.onSuccess()
      if (s.tipo === 'suspension') avisar(avisoDeResolucion({ aprobada: false, montoCentavos: 0 }))
      else onAnuncio('Solicitud rechazada.')
    },
    onError: resolver.onError,
  })
  const errores = s.tipo === 'suspension' && intento ? erroresDeDecision(decision, sugerido) : SIN_ERRORES
  const alAprobar = (en: number) => {
    if (esMismoImpulso(en)) return
    if (s.tipo === 'suspension') {
      setIntento(true)
      const e = erroresDeDecision(decision, sugerido)
      if (hayErrores(e)) { enfocarErrorDeReembolso(e); return }
    }
    if (faltaTicket) return
    const deAnular = s.tipo === 'anulacion' ? devolucion.revisar() : {}
    if (deAnular && candado.tomar()) aprobar.mutate(deAnular)
  }
  const textoDeAnular = devolucion.monto > 0 ? `Aprobar y devolver ${formatoMoneda(devolucion.monto)}` : devolucion.campos && devolucion.contestada ? 'Aprobar sin devolver' : 'Aprobar'
  const textoAprobar = s.tipo === 'suspension' ? textoDeAprobar(montos.total) : s.tipo === 'anulacion' ? textoDeAnular : 'Aprobar'
  const error = (s.tipo === 'anulacion' ? errorDeAnular(aprobar.error) : mensajeDe(aprobar.error)) ?? mensajeDe(rechazar.error)
  const avisoDeError = useALaVista(error)
  const ocupado = aprobar.isPending || rechazar.isPending

  return (
    <Box component="section" aria-label="Detalle de la solicitud" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 4, '& p, & dd': { maxWidth: RENGLON_LEGIBLE } }}>
      <Typography variant="h2" component="h2" sx={{ fontSize: 22, fontWeight: 700, mb: 2 }}>{titulo(s)}</Typography>
      {s.tipo === 'suspension' && <DatosDeSuspension s={s} />}
      {s.tipo === 'anulacion' && ticket && (
        <>
          <Typography>Folio {s.ticketFolio} · {nombreDe(ticket)} · cobrado el {formatoPlazo(ticket.fecha)}</Typography>
          {textoDeRegresoDeCasa(s.regresoCasa) && <Typography>{textoDeRegresoDeCasa(s.regresoCasa)}</Typography>}
          {s.regresos.length > 0
            ? regresosAparte(s).map((r) => <Typography key={r.tagId}><span style={MONO}>{r.numero}</span>{textoDeRegreso(r).slice(r.numero.length)}</Typography>)
            : ticket.tags.map((t) => (
              <Typography key={t.numero}><span style={MONO}>{t.numero}</span> regresa a pagado hasta {t.pagadoHastaAnterior ? t.pagadoHastaAnterior.slice(0, 7) : 'sin pago'}</Typography>
            ))}
        </>
      )}
      {faltaTicket && !ajena && (fallaTicket ? (
        <Box role="alert" sx={{ border: 1, borderColor: 'error.main', borderRadius: 1, p: 2, mb: 2 }}>
          <Typography color="error" sx={{ fontWeight: 700 }}>No se pudo abrir el ticket {s.ticketFolio}.</Typography>
          <Typography>Sin ver qué se cobró no se puede aprobar.</Typography>
          <Button variant="outlined" onClick={onReleerTicket} sx={{ mt: 1.5, minHeight: { xs: 44, md: 36 } }}>Reintentar</Button>
        </Box>
      ) : <Typography role="status" color="text.secondary">Abriendo el ticket {s.ticketFolio}…</Typography>)}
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
      {s.tipo === 'cierre_ajuste' && s.cierreAjuste && (s.cierreAjuste.ajusteDesglose
        ? <AjusteQueSePide a={s.cierreAjuste} piezas={s.cierreAjuste.ajusteDesglose} privadaId={privadaId} siNoSeSabe={saldosDelAjuste(s.cierreAjuste)} />
        : <Typography>{saldosDelAjuste(s.cierreAjuste)}</Typography>)}
      {s.tipo !== 'descuento_libre' && s.tipo !== 'suspension' && (
        <>
          <Typography>Motivo: {s.motivo}</Typography>
          <Typography>Pidió {s.solicitadaPor.nombre} {hace(s.creadaEn)}</Typography>
        </>
      )}
      {s.tipo === 'anulacion' && ticket && (
        <Box sx={{ borderTop: 1, borderColor: 'hairline', mt: 2, pt: 2, display: 'grid', gap: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}><span>{ticket.totalCentavos > 0 ? `Cobrado ${enQue(ticket.metodo)}` : 'Entrega sin cobro'}</span><span style={MONO}>{formatoMoneda(ticket.totalCentavos)}</span></Box>
          {!ajena ? devolucion.campos : s.devolucionPedida && <Typography>Pide {textoDePedida(s.devolucionPedida)}.</Typography>}
        </Box>
      )}
      <Typography variant="body2" color="text.secondary" sx={{ my: 2 }}>
        {s.tipo === 'anulacion' && `Al aprobar: el ticket queda ANULADO${devolucion.monto > 0 ? ' y el dinero se entrega' : ' y cada TAG queda como se dice arriba'}. Al rechazar: el ticket sigue vigente.`}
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
              : <Button id="aprobar-solicitud" variant="contained" disabled={ocupado || faltaTicket} onKeyDown={(e) => { if (e.key === 'Enter' && e.repeat) e.preventDefault() }} onClick={(e) => alAprobar(e.timeStamp)} sx={{ gap: 2 }}>{textoAprobar} <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>}
            <Button id="rechazar-solicitud" variant="outlined" color="error" aria-expanded={rechazando} disabled={ocupado} onClick={() => { setRechazando(true); document.getElementById('rechazo-motivo')?.focus() }} sx={{ gap: 2 }}>Rechazar <Tecla>R</Tecla></Button>
          </Box>
          {rechazando && <>
            <Campo etiqueta="Rechazar siempre pide motivo" id="rechazo-motivo" autoFocus multiline minRows={2} placeholder="Por qué se rechaza" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            <Box sx={{ display: 'flex', gap: 2, mt: 2 }}>
              <Button variant="outlined" disabled={!motivo.trim() || ocupado} onClick={(e) => { if (!esMismoImpulso(e.timeStamp) && candado.tomar()) rechazar.mutate() }}>Confirmar rechazo</Button>
              <Button variant="text" disabled={ocupado} onClick={() => { setMotivo(''); setRechazando(false); document.getElementById('rechazar-solicitud')?.focus() }}>Cancelar</Button>
            </Box>
          </>}
        </>
      )}
      {error && <Typography ref={avisoDeError} component="div" role="alert" color="error" sx={{ ...LIBRA_LA_BARRA, mt: 2 }}><FaltaEfectivo error={aprobar.error}>{error}</FaltaEfectivo></Typography>}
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
    <Box component="ul" aria-label="Mis solicitudes" sx={{ listStyle: 'none', m: 0, p: 3, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, display: 'grid', gap: 2 }}>
      {lista.data.items.map((s) => (
        <Box component="li" key={s.id} sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: { xs: 1, sm: 3 }, flexDirection: { xs: 'column', sm: 'row' } }}>
            <Box>
              <Typography sx={{ fontWeight: 700 }}>{titulo(s)}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ maxWidth: RENGLON_LEGIBLE }}>
                {hace(s.creadaEn)} · Motivo: {s.motivo}
                {s.resueltaPor && !s.autoaprobada && <> · {s.estado === 'aprobada' ? 'La aprobó' : 'La rechazó'} {s.resueltaPor.nombre}</>}
                {s.motivoRechazo && <> · Motivo del rechazo: {s.motivoRechazo}</>}
                {/* Quien la pidió es quien tiene el dinero en la mano: aquí ve cuánto autorizaron. */}
                {s.devolucionAprobada ? <> · {textoDeAprobada(s.devolucionAprobada)}</> : s.estado === 'pendiente' && s.devolucionPedida && <> · Pide {textoDePedida(s.devolucionPedida)}</>}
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

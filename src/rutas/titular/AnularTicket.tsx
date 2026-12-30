import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { api } from '../../api/cliente'
import { cabecerasDeSondeo, useSondeoDe } from '../../api/sondeo'
import { ErrorDeApi } from '../../api/errores'
import { useAviso } from '../../componentes/Avisos'
import { BotonDirecto, ErrorDeAccion } from '../../componentes/AccionDirecta'
import { Campo } from '../../componentes/Campo'
import { Cargando } from '../../componentes/Estados'
import { FaltaEfectivo } from '../../componentes/FaltaEfectivo'
import { useAccionDirecta } from '../../lib/accionDirecta'
import { avisoDeAnulado, errorDeAnular, type cuerpoDeDevolucion } from '../../lib/anulacion'
import { formatoMoneda } from '../../lib/formato'
import { quedoSuspendido } from '../../lib/reanudar'
import type { Objetivo } from '../../lib/suspension'
import { exigir, useSesion } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { quedaronSuspendidos, refrescarTrasAplicar, regresosAparte, textoDeRegreso, textoDeRegresoDeCasa } from '../solicitudes/datos'
import type { TicketDetalle } from './datos'
import { useDevolucion } from './devolucion'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

type Cuerpo = { motivo: string } & ReturnType<typeof cuerpoDeDevolucion>
/** Con `ticket`, el releído de la API; con `mandado`, lo que se mandó y la respuesta dijo que quedó aprobado. */
type Resultado = { anulado: true; ticket: TicketDetalle } | { anulado: true; mandado: Cuerpo; suspendidos: Objetivo[] } | { anulado: false }

/** La API contestó que no (4xx): repetir la consulta da lo mismo. Red caída, 5xx, 408 y 429 sí pueden cambiar solos. */
const esRechazo = (e: Error | null): boolean => e instanceof ErrorDeApi && e.estado >= 400 && e.estado < 500 && e.estado !== 408 && e.estado !== 429

/**
 * Lo que le pasa a cada TAG si se anula (`GET /tickets/:id/regresos`): la web no lo calcula, porque solo sabe qué TAGs creó el ticket cuando
 * se acaba de cobrar. Si no se puede leer, se dice y se reintenta solo; si la API dice que no se puede anular, ya no se pregunta.
 */
function useEfecto(t: TicketDetalle) {
  const previa = useQuery({
    queryKey: ['regresos-de-anular', t.id],
    queryFn: (contexto) => exigir(api.GET('/api/v1/tickets/{id}/regresos', { params: { path: { id: t.id } }, headers: cabecerasDeSondeo(contexto) })),
    gcTime: 0,
  })
  useSondeoDe(previa, previa.isError && !esRechazo(previa.error) ? 5_000 : undefined)
  // Al reintentar sin datos, TanStack borra el error y regresa a `isPending`: se conserva el último, para que el mensaje no parpadee.
  const [ultimo, setUltimo] = useState<Error | null>(null)
  if (previa.error && previa.error !== ultimo) setUltimo(previa.error)
  else if (previa.isSuccess && ultimo) setUltimo(null)
  const fallo = previa.isSuccess ? null : previa.error ?? ultimo
  return { regresos: previa.data?.regresos, regresoCasa: previa.data?.regresoCasa, fallo, rechazo: esRechazo(fallo) ? mensajeDe(fallo) : null }
}

function Efecto({ titulo, efecto: { regresos, regresoCasa, fallo, rechazo } }: { titulo: string; efecto: ReturnType<typeof useEfecto> }) {
  if (fallo && (rechazo || !regresos)) return <Typography role="status">{mensajeDe(fallo)}</Typography>
  if (!regresos) return <Cargando filas={2} />
  const casa = textoDeRegresoDeCasa(regresoCasa)
  if (!casa && regresos.length === 0) return null
  return (
    <>
      <Typography id="efecto-de-anular">{titulo}</Typography>
      <Box component="ul" aria-labelledby="efecto-de-anular" sx={{ listStyle: 'none', m: 0, p: 0, mt: 1, display: 'grid', gap: 1 }}>
        {casa && <li>{casa}</li>}
        {regresosAparte({ regresos, regresoCasa }).map((r) => <li key={r.tagId}><span style={MONO}>{r.numero}</span>{textoDeRegreso(r).slice(r.numero.length)}</li>)}
      </Box>
    </>
  )
}

/**
 * Lo mismo en el formulario del cajero y del supervisor, que solo lo solicitan (spec 036, 13). La API anterior a la 036 no se lo dice al
 * cajero (403): entonces no se muestra nada, pero se puede solicitar.
 */
export function EfectoSiSeAutoriza({ t }: { t: TicketDetalle }) {
  const efecto = useEfecto(t)
  if (efecto.fallo instanceof ErrorDeApi && efecto.fallo.estado === 403) return null
  return <Efecto titulo="Si se autoriza:" efecto={efecto} />
}

/** El formulario abierto: al cerrarlo se olvida la vista previa. */
function Formulario({ t, ref, motivo, onMotivo, devolucion, enviando, enDuda, error, onCerrar, onEnviar }: {
  t: TicketDetalle; ref: Ref<HTMLDivElement>; motivo: string; onMotivo: (m: string) => void; devolucion: ReturnType<typeof useDevolucion>
  enviando: boolean; enDuda: boolean; error: unknown; onCerrar: () => void; onEnviar: () => void
}) {
  const efecto = useEfecto(t)
  // Con un envío en duda manda la relectura del ticket: el rechazo puede ser porque ya quedó anulado.
  const noSePuede = efecto.rechazo !== null && !enDuda
  return (
    <Box ref={ref} component="section" aria-label={`Anular el ticket ${t.folio}`} onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }}
      sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 4, boxShadow: 8 }}>
      <Typography variant="h2" component="h2" sx={{ fontSize: 18, fontWeight: 700, mb: 2 }}>Anular el ticket {t.folio}</Typography>
      {/* Si el envío ya dice lo mismo, no se repite. */}
      {!(error && efecto.rechazo === errorDeAnular(error, t.plazoAnular?.hasta)) && <Efecto titulo="Al anularlo:" efecto={efecto} />}
      {noSePuede ? <Box sx={{ my: 2.5 }} /> : <Typography sx={{ my: 2 }}>No se puede deshacer.</Typography>}
      {!noSePuede && devolucion.campos && <Box sx={{ mb: 2.5 }}>{devolucion.campos}</Box>}
      {/* `key`: si la API dice que no se puede, se quita la pregunta que tenía el foco; el motivo lo recibe, para que Escape siga cerrando. */}
      <Campo key={noSePuede ? 'sin pregunta' : 'con pregunta'} etiqueta="Motivo (obligatorio)" autoFocus={noSePuede || !devolucion.campos} multiline minRows={2} placeholder="Por qué se anula" value={motivo} onChange={(e) => onMotivo(e.target.value)} />
      {!!error && <Box sx={{ mt: 2.5 }}><ErrorDeAccion error={error} titulo="No se anuló el ticket." detalle={<FaltaEfectivo error={error}>{errorDeAnular(error, t.plazoAnular?.hasta)}</FaltaEfectivo>} noSeRepite="No se anulará dos veces." /></Box>}
      <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', mt: 2.5 }}>
        <Button variant="outlined" onClick={onCerrar} disabled={enviando}>Volver</Button>
        <BotonDirecto color="error" enviando={enviando} textoEnviando="Anulando…" enDuda={enDuda} disabled={!motivo.trim() || noSePuede} onClick={onEnviar}>
          {noSePuede ? 'Anular ticket' : devolucion.monto > 0 ? `Anular y devolver ${formatoMoneda(devolucion.monto)}` : devolucion.campos && devolucion.contestada ? 'Anular sin devolver' : 'Anular ticket'}
        </BotonDirecto>
      </Box>
    </Box>
  )
}

/**
 * Spec 035 (frames 03, 04, 10 y 12): el administrador anula al confirmar, con el formulario de hoy. Que quedó anulado lo dice el `estado` de
 * la respuesta o el ticket releído; sin una de las dos no se afirma. `onAnulado` pide el foco para el recuadro ANULADO. `onAbierto`: el
 * formulario se abrió o se cerró (spec 052: mientras tanto no sale «Anular y cobrar de nuevo»). `children` va entre el botón y el formulario, como hoy.
 */
export function AnularTicket({ t, onAnulado, onAbierto, children }: { t: TicketDetalle; onAnulado: () => void; onAbierto?: (abierto: boolean) => void; children?: ReactNode }) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const yo = useSesion().data?.usuario
  const [abierto, setAbiertoAqui] = useState(false)
  const setAbierto = (x: boolean) => { setAbiertoAqui(x); onAbierto?.(x) }
  const [motivo, setMotivo] = useState('')
  const devolucion = useDevolucion(t)
  const formulario = useRef<HTMLDivElement>(null)

  const { enviar, enviando, enDuda, error, olvidarRechazo } = useAccionDirecta<Cuerpo, Resultado>({
    yaHecha: ['TICKET_NO_ANULABLE'],
    enviar: async (cuerpo) => {
      const r = await exigir(api.POST('/api/v1/tickets/{id}/solicitar-anulacion', { params: { path: { id: t.id } }, body: cuerpo }))
      return r.estado === 'aprobada' ? { anulado: true, mandado: cuerpo, suspendidos: quedaronSuspendidos(r) } : { anulado: false }
    },
    releer: async (headers) => {
      const ticket = await exigir(api.GET('/api/v1/tickets/{id}', { params: { path: { id: t.id } }, headers }))
      return ticket.estado === 'anulado' ? { anulado: true, ticket } : null
    },
    alTerminar: (r) => {
      if (r.anulado) {
        // ANULADO se pinta con lo que ya se sabe; la fecha llega con la relectura. Así no depende de que esa relectura salga bien.
        const persona = yo && { id: yo.id, nombre: yo.nombre }
        clientes.setQueryData<TicketDetalle>(['ticket', t.id], (x) => 'ticket' in r ? r.ticket
          : x && { ...x, estado: 'anulado', anuladoMotivo: r.mandado.motivo, ...(persona ? { anuladoPor: persona, anuladoAutorizoPor: persona } : {}) })
        // Si se perdió la respuesta no se sabe qué quedó suspendido: solo se dice que se anuló (spec 036, 14).
        avisar([avisoDeAnulado(t.folio, 'ticket' in r ? r.ticket.devolucion ?? undefined : r.mandado.devolucion), ...('suspendidos' in r ? r.suspendidos.map(quedoSuspendido) : [])].join(' '))
        // Solo si nadie movió el foco a otra parte mientras tanto (p. ej. al buscador).
        const activo = document.activeElement
        if (!activo || activo === document.body || formulario.current?.contains(activo)) onAnulado()
      } else {
        setAbierto(false)
        setMotivo('')
        devolucion.limpiar()
      }
      refrescarTrasAplicar(clientes)
    },
  })
  const cerrar = () => {
    if (enviando) return
    olvidarRechazo()
    setAbierto(false)
    setMotivo('')
    devolucion.limpiar()
  }
  const mandar = () => {
    const cuerpo = devolucion.revisar()
    if (cuerpo) enviar({ motivo: motivo.trim(), ...cuerpo })
  }

  return (
    <>
      {!abierto && <Button variant="outlined" onClick={() => setAbierto(true)}>Anular ticket</Button>}
      {children}
      {abierto && (
        <Formulario ref={formulario} t={t} motivo={motivo} onMotivo={setMotivo} devolucion={devolucion} enviando={enviando} enDuda={enDuda} error={error} onCerrar={cerrar} onEnviar={mandar} />
      )}
    </>
  )
}

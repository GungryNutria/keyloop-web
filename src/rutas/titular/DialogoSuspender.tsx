import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../api/cliente'
import type { Cabeceras } from '../../api/sondeo'
import { ErrorDeApi } from '../../api/errores'
import { useAviso } from '../../componentes/Avisos'
import { BotonDirecto, ErrorDeAccion } from '../../componentes/AccionDirecta'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { FaltaEfectivo } from '../../componentes/FaltaEfectivo'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { useAccionDirecta } from '../../lib/accionDirecta'
import { totalReembolsado } from '../../lib/devolucion'
import { formatoMes } from '../../lib/formato'
import {
  avisoDeSuspendido, CAMBIO_DEL_SUGERIDO, decisionDeReembolso, erroresDeDecision, excesosDeDecision, hayErrores, montosDeDecision, textoDeSuspender, textoSuspender,
  type decisionDeReembolso as Decision, type ReembolsoHecho,
} from '../../lib/suspension'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { refrescarTrasAplicar, type Solicitud } from '../solicitudes/datos'
import { AlAprobar, Desglose, enfocarErrorDeReembolso, MesesNoUsados, useDecisionReembolso } from '../solicitudes/DetalleSuspension'
import type { ObjetivoSuspension } from './DialogosSuspension'

const CAJA_CERRADA = 'La caja de este día ya se cerró: no se puede registrar el reembolso. Hazlo mañana.'

/**
 * Tras suspender, el foco va al título «TAGs» (o a `idAlterno`, en la unidad): el botón "Suspender" ya no existe. En un efecto, porque al
 * cerrarse el diálogo lo devuelve a quien lo abrió. Devuelve la función que lo pide.
 */
export function useFocoTrasSuspender(abierto: boolean, idAlterno = '') {
  const pedido = useRef(false)
  useEffect(() => {
    if (!pedido.current || abierto) return
    pedido.current = false
    ;(document.getElementById('sec-tags') ?? document.getElementById(idAlterno))?.focus()
  }, [abierto, idAlterno])
  return () => { pedido.current = true }
}

/** `reembolso: null`: quedó suspendido, pero no se pudo leer qué se reembolsó. */
type Resultado = { suspendido: true; reembolso: ReembolsoHecho | null } | { suspendido: false }
interface Envio { motivo: string; reembolso: ReturnType<typeof Decision> }

const pedirSugerido = (o: ObjetivoSuspension) => {
  const params = { path: { id: o.id } }
  return o.tipo === 'tag' ? exigir(api.GET('/api/v1/tags/{id}/reembolso-sugerido', { params })) : exigir(api.GET('/api/v1/unidades/{id}/reembolso-sugerido', { params }))
}
const suspender = (o: ObjetivoSuspension, body: Envio) => {
  const params = { path: { id: o.id } }
  return o.tipo === 'tag' ? exigir(api.POST('/api/v1/tags/{id}/solicitar-suspension', { params, body })) : exigir(api.POST('/api/v1/unidades/{id}/solicitar-suspension', { params, body }))
}

async function estaSuspendido(o: ObjetivoSuspension, titularId: string | undefined, headers?: Cabeceras): Promise<boolean> {
  if (o.tipo === 'casa') return (await exigir(api.GET('/api/v1/unidades/{id}', { params: { path: { id: o.id } }, headers }))).casa?.suspendido?.vigente === true
  const f = await exigir(api.GET('/api/v1/titulares/{id}', { params: { path: { id: titularId! } }, headers }))
  return f.tags.find((t) => t.id === o.id)?.suspendido?.vigente === true
}

const hechoSegun = (s: Solicitud): ReembolsoHecho => ({ caja: s.reembolso?.montoCentavos ?? 0, metodo: s.reembolso?.metodo ?? null, enLinea: totalReembolsado(0, s.devolucionesEnLinea) })

/** Lo que se reembolsó, según la última suspensión aprobada de ese TAG o casa: la que lo tiene suspendido, la haya hecho quien sea. */
async function reembolsoGuardado(o: ObjetivoSuspension, headers?: Cabeceras): Promise<ReembolsoHecho | null> {
  const { items } = await exigir(api.GET('/api/v1/solicitudes/historial', { params: { query: { tipo: 'suspension', resultado: 'aprobada', tamano: 200 } }, headers }))
  const s = items.find((x) => (o.tipo === 'tag' ? x.suspension?.tagId : x.suspension?.unidadId) === o.id && x.suspension?.objetivo === o.tipo)
  return s ? hechoSegun(s) : null
}

/**
 * Spec 035 (frames 05, 06 y 11): el administrador suspende y decide el reembolso en el mismo formulario; se aplica todo junto o nada. Si la
 * respuesta se pierde, relee el TAG o la casa antes de volver a mandar: nunca reembolsa dos veces.
 */
export function DialogoSuspender({ objetivo, encabezado, periodoEnCurso, titularId, onCerrar, onSuspendida }: {
  objetivo: ObjetivoSuspension
  /** "Jorge Salas Peña · CN-031 · Nissan Versa ABC-123". */
  encabezado?: string
  periodoEnCurso: string
  /** De un TAG: la ficha con la que se comprueba si ya quedó suspendido. */
  titularId?: string
  onCerrar: () => void
  onSuspendida: () => void
}) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const completo = useDialogoCompleto()
  const [motivo, setMotivo] = useState('')
  const [intento, setIntento] = useState(false)
  const consulta = useQuery({ queryKey: ['reembolso-sugerido', objetivo.tipo, objetivo.id], queryFn: () => pedirSugerido(objetivo), gcTime: 0 })
  const sugerido = consulta.isError ? undefined : consulta.data
  const [decision, setDecision] = useDecisionReembolso(sugerido)
  const montos = montosDeDecision(decision, sugerido)
  const excesos = excesosDeDecision(decision, sugerido)
  const errores = intento ? erroresDeDecision(decision, sugerido) : excesos

  const { enviar, enviando, enDuda, error } = useAccionDirecta<Envio, Resultado>({
    yaHecha: ['TRANSICION_INVALIDA'],
    enviar: async (cuerpo) => {
      const r = await suspender(objetivo, cuerpo)
      const { montoCentavos: caja, enLineaCentavos: enLinea, metodo } = { metodo: null, ...cuerpo.reembolso }
      return r.estado === 'aprobada' ? { suspendido: true, reembolso: { caja, metodo, enLinea } } : { suspendido: false }
    },
    releer: async (cabeceras) => (await estaSuspendido(objetivo, titularId, cabeceras)) ? { suspendido: true, reembolso: await reembolsoGuardado(objetivo, cabeceras).catch(() => null) } : null,
    alTerminar: (r) => {
      refrescarTrasAplicar(clientes)
      avisar(r.suspendido ? avisoDeSuspendido(objetivo, r.reembolso) : 'Solicitud enviada. Un supervisor o administrador la revisa en Solicitudes.')
      onSuspendida()
    },
    alFallar: (e) => { if (e instanceof ErrorDeApi && CAMBIO_DEL_SUGERIDO.has(e.error.codigo)) { setIntento(false); void consulta.refetch() } },
  })

  const cerrar = () => {
    if (enviando) return
    // Con la respuesta en duda, la ficha se relee para que diga lo que de verdad quedó.
    if (enDuda) refrescarTrasAplicar(clientes)
    onCerrar()
  }
  const confirmar = () => {
    if (!sugerido || consulta.isFetching) return
    setIntento(true)
    const e = erroresDeDecision(decision, sugerido)
    if (hayErrores(e)) { enfocarErrorDeReembolso(e); return }
    enviar({ motivo: motivo.trim(), reembolso: decisionDeReembolso(decision, sugerido) })
  }

  const t = textoSuspender(objetivo, periodoEnCurso)
  const codigo = error instanceof ErrorDeApi ? error.error.codigo : null
  const dt = { color: 'text.secondary' } as const
  return (
    <Dialog open onClose={cerrar} maxWidth={false} fullWidth fullScreen={completo} aria-labelledby="suspender-titulo" slotProps={{ paper: { sx: { maxWidth: { sm: 1060 } } } }}>
      <TituloDeDialogo id="suspender-titulo" onCerrar={cerrar}>{t.titulo}</TituloDeDialogo>
      <DialogContent>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1.35fr) minmax(0, 1fr)' }, columnGap: 7, rowGap: 4, alignItems: 'start' }}>
          <Box sx={{ display: 'grid', gap: 2.5, minWidth: 0 }}>
            {encabezado && <Typography>{encabezado}</Typography>}
            <Typography>{t.efecto}</Typography>
            <Campo id="suspender-motivo" etiqueta="Justificación (obligatoria)" autoFocus multiline minRows={2} value={motivo} placeholder="Por qué se suspende (p. ej., se mudó, el coche no se usa)"
              onChange={(e) => setMotivo(e.target.value.slice(0, 300))} />
            {sugerido && (
              <>
                <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', columnGap: 3, rowGap: 1, m: 0, '& dd': { m: 0 } }}>
                  <Typography component="dt" sx={dt}>Pagado hasta</Typography>
                  <Typography component="dd">{objetivo.pagadoHasta ? formatoMes(objetivo.pagadoHasta) : 'Sin pagos'}</Typography>
                  <Typography component="dt" sx={dt}>Meses no usados</Typography>
                  <Box component="dd"><MesesNoUsados sugerido={sugerido} periodoEnCurso={periodoEnCurso} /></Box>
                </Box>
                <Box>
                  <Typography sx={{ fontWeight: 700, mb: 1 }}>Desglose por ticket</Typography>
                  <Desglose sugerido={sugerido} pagadoHasta={objetivo.pagadoHasta} />
                </Box>
              </>
            )}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            {consulta.isError ? <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} />
              : sugerido ? <AlAprobar titulo="Reembolso" sugerido={sugerido} d={decision} onCambio={setDecision} errores={errores} />
              : <Cargando />}
          </Box>
        </Box>
        {error && (
          <ErrorDeAccion error={error} titulo={objetivo.tipo === 'tag' ? 'No se suspendió el TAG ni se reembolsó nada.' : 'No se suspendió la casa ni se reembolsó nada.'}
            detalle={<FaltaEfectivo error={error}>{codigo === 'DIA_CERRADO' ? CAJA_CERRADA : mensajeDe(error)}</FaltaEfectivo>} noSeRepite="No se suspenderá dos veces." />
        )}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '@media (max-width: 599.95px)': { ...pieDeFormulario['@media (max-width: 599.95px)'], flexDirection: 'column-reverse', '& .MuiButton-root': { flex: 'none' } } }}>
        <Button variant="outlined" onClick={cerrar} disabled={enviando}>Volver</Button>
        <BotonDirecto enviando={enviando} textoEnviando="Suspendiendo…" enDuda={enDuda} disabled={!motivo.trim() || !sugerido || hayErrores(excesos)} onClick={confirmar}>
          {sugerido ? textoDeSuspender(montos.total) : 'Suspender'}
        </BotonDirecto>
      </DialogActions>
    </Dialog>
  )
}

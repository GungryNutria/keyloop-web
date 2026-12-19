import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Divider from '@mui/material/Divider'
import FormControlLabel from '@mui/material/FormControlLabel'
import MenuItem from '@mui/material/MenuItem'

import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { api } from '../../api/cliente'
import { useAviso } from '../../componentes/Avisos'
import { Interruptor } from '../../componentes/Interruptor'
import { Campo } from '../../componentes/Campo'
import { Panel, PanelConfirmar } from '../../componentes/Panel'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { formatoFecha, formatoMoneda } from '../../lib/formato'
import { exigir } from '../../sesion/sesion'
import { fuentes } from '../../tema/tokens'
import { mensajeDe } from './datos'
import {
  ayudaPlazo, cambiosDeAvisos, CIERRE_PLANTILLA, ejemploDeAvisos, HORAS, PLANTILLAS, plazoDiasValido, textoHora, VENCE_MAXIMO, venceDiasValido,
  type ValoresAvisos,
} from './textosAvisos'

const NUMERO_A_LA_DERECHA = { style: { textAlign: 'right' } } as const

interface Contexto {
  periodoEnCurso: string
  diaInicioPeriodo: number
  diasParaPagar: number
  privada: string
}

/**
 * Spec 021 (D-2, D-3): la tarjeta «Avisos por WhatsApp» de Configuración › Cobranza, con el patrón Revisar cambio → Confirmar.
 * Si el servidor no tiene WhatsApp (`recordatoriosDisponibles=false`), todo se ve deshabilitado y el interruptor apagado.
 */
export function AvisosWhatsapp({ guardado, disponible, contexto }: { guardado: ValoresAvisos; disponible: boolean; contexto: Contexto }) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const [activos, setActivos] = useState(guardado.recordatoriosActivos)
  const [hora, setHora] = useState(guardado.recordatoriosHora)
  const [vence, setVence] = useState(String(guardado.avisoVenceDias))
  const [plazoActivo, setPlazoActivo] = useState(guardado.avisoPlazoActivo)
  const [plazo, setPlazo] = useState(String(guardado.avisoPlazoDias))
  const [revisando, setRevisando] = useState(false)
  const [viendoTextos, setViendoTextos] = useState(false)
  const idVence = useId()
  const idPlazo = useId()
  const idSegundo = useId()

  const vv = venceDiasValido(vence)
  // El segundo aviso apagado no se valida: sus días se guardan como estaban.
  const pv = plazoActivo ? plazoDiasValido(plazo, contexto.diasParaPagar) : { valor: guardado.avisoPlazoDias }
  const valido = 'valor' in vv && 'valor' in pv
  const borrador: ValoresAvisos = {
    recordatoriosActivos: activos,
    recordatoriosHora: hora,
    avisoVenceDias: 'valor' in vv ? vv.valor : guardado.avisoVenceDias,
    avisoPlazoActivo: plazoActivo,
    avisoPlazoDias: plazoActivo && 'valor' in pv ? pv.valor : guardado.avisoPlazoDias,
  }
  const cambios = valido && disponible ? cambiosDeAvisos(guardado, borrador) : []
  const ejemplo = ejemploDeAvisos(borrador, contexto)
  const bloqueado = !disponible

  const guardar = useMutation({
    mutationFn: () => exigir(api.PATCH('/api/v1/configuracion', { body: Object.fromEntries(cambios.map((c) => [c.clave, c.valor])) as Partial<ValoresAvisos> })),
    onSuccess: () => { void clientes.invalidateQueries({ queryKey: ['configuracion'] }); setRevisando(false); avisar('Avisos por WhatsApp guardados. Solo cambia esta privada.') },
  })
  const editar = <T,>(fijar: (v: T) => void) => (v: T) => { fijar(v); setRevisando(false) }

  return (
    <>
      <Panel aria-label="Avisos por WhatsApp">
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 3, flexWrap: 'wrap', mb: 3 }}>
          <Typography variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700 }}>Avisos por WhatsApp</Typography>
          <FormControlLabel
            sx={{ m: 0, gap: 2 }}
            control={<Interruptor checked={disponible && activos} disabled={bloqueado} onChange={(e) => editar(setActivos)(e.target.checked)} />}
            label={<Typography sx={{ fontWeight: 600 }}>Enviar avisos</Typography>}
          />
        </Box>
        {bloqueado && (
          <Box role="note" sx={{ display: 'flex', gap: 2, mb: 3, px: 3, py: 2, border: 1, borderLeft: 4, borderColor: 'primary.main', borderRadius: 1 }}>
            <InfoOutlinedIcon aria-hidden="true" sx={{ fontSize: 20, color: 'primary.main', mt: '2px' }} />
            <Box>
              <Typography sx={{ fontWeight: 700 }}>WhatsApp todavía no está listo en este servidor.</Typography>
              <Typography>Mientras, no se envía ningún aviso y aquí no se puede cambiar nada. La caja y el portal sí pueden ir anotando quién acepta los avisos. Para activarlo, pídelo a soporte.</Typography>
            </Box>
          </Box>
        )}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 200px)' }, rowGap: 3, columnGap: 6 }}>
          <Campo etiqueta="Hora de envío" select value={hora} disabled={bloqueado} onChange={(e) => editar(setHora)(Number(e.target.value))}
            helperText="De 6:00 a 20:00, hora de la privada.">
            {HORAS.map((h) => <MenuItem key={h} value={h}>{textoHora(h)}</MenuItem>)}
          </Campo>
          <Campo id={idVence} etiqueta="Avisar días antes del vencimiento" type="number" value={vence} disabled={bloqueado}
            error={'error' in vv} helperText={'error' in vv ? vv.error : `De 1 a ${VENCE_MAXIMO} días.`}
            onChange={(e) => editar(setVence)(e.target.value)} slotProps={{ htmlInput: { ...NUMERO_A_LA_DERECHA, min: 1, max: VENCE_MAXIMO } }} />
        </Box>
        <Divider sx={{ mx: -4, my: 4 }} />
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 3 }}>
          <Box>
            <Typography id={idSegundo} sx={{ fontWeight: 600 }}>Segundo aviso, antes del último día para pagar</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>Solo a quien siga sin pagar el periodo.</Typography>
          </Box>
          <Interruptor checked={plazoActivo} disabled={bloqueado} onChange={(e) => editar(setPlazoActivo)(e.target.checked)} slotProps={{ input: { 'aria-labelledby': idSegundo } }} />
        </Box>
        <Box sx={{ mt: 3, maxWidth: 300 }}>
          <Campo id={idPlazo} etiqueta="Días antes del último día para pagar" type="number" value={plazo} disabled={bloqueado || !plazoActivo}
            error={plazoActivo && 'error' in pv} helperText={plazoActivo && 'error' in pv ? pv.error : ayudaPlazo(contexto.diasParaPagar)}
            onChange={(e) => editar(setPlazo)(e.target.value)} slotProps={{ htmlInput: { ...NUMERO_A_LA_DERECHA, min: 1, max: contexto.diasParaPagar } }} />
        </Box>
        {!bloqueado && (
          <>
            <Typography sx={{ mt: 3 }}>{ejemplo.antesPrimero} <strong>{ejemplo.primero}</strong>{ejemplo.despuesPrimero}</Typography>
            <Typography sx={{ mt: 2 }}>
              {ejemplo.antesSegundo}{ejemplo.segundo && <> <strong>{ejemplo.segundo}</strong>{ejemplo.despuesSegundo}</>}
            </Typography>
          </>
        )}
        <Typography variant="body2" sx={{ mt: 3, color: 'text.secondary' }}>
          {!bloqueado && 'Solo se avisa a quien aceptó en la caja o en el portal y tiene celular. Un aviso por titular, por periodo y por tipo. Meta cobra cada aviso enviado. '}
          <Button variant="text" size="small" onClick={() => setViendoTextos(true)} sx={{ p: 0, minWidth: 0, minHeight: 0, verticalAlign: 'baseline', fontWeight: 700 }}>Ver el texto de los avisos</Button>
        </Typography>
        {/* Solo con un cambio pendiente, como en Modalidad de cobro: un tercer «Revisar cambio» siempre visible en Cobranza se confundiría
            con el de la tarjeta Cobranza (y con los e2e de la spec 007, que lo buscan por nombre). */}
        {cambios.length > 0 && (
          <Button variant="contained" sx={{ mt: 3 }} onClick={() => setRevisando(true)}>
            Revisar cambio
          </Button>
        )}
      </Panel>
      {revisando && cambios.length > 0 && (
        <PanelConfirmar
          titulo={cambios.length === 1 ? `Confirmar cambio: ${cambios[0]!.etiqueta.toLowerCase()} de ${cambios[0]!.antes} a ${cambios[0]!.despues}` : `Confirmar ${cambios.length} cambios`}
          filas={cambios.length > 1 ? cambios.map((c) => [c.etiqueta, `de ${c.antes} a ${c.despues}`]) : undefined}
          nota="Empieza en la próxima corrida. Los avisos que ya se enviaron no se repiten. Solo cambia esta privada."
          textoConfirmar="Confirmar"
          cargando={guardar.isPending}
          error={mensajeDe(guardar.error)}
          onConfirmar={() => guardar.mutate()}
          onVolver={() => setRevisando(false)}
        />
      )}
      {viendoTextos && <TextoDeLosAvisos valores={borrador} contexto={contexto} onCerrar={() => setViendoTextos(false)} />}
    </>
  )
}

// Totales del ejemplo (D-8): son de muestra, no de un titular.
const TOTAL_VENCE = 60000
const TOTAL_PLAZO = 90000

/** D-8: las 2 plantillas de utilidad, de solo lectura y con los datos de un ejemplo. */
function TextoDeLosAvisos({ valores, contexto, onCerrar }: { valores: ValoresAvisos; contexto: Contexto; onCerrar: () => void }) {
  const completo = useDialogoCompleto()
  const dd = String(contexto.diaInicioPeriodo).padStart(2, '0')
  const vence = `${contexto.periodoEnCurso}-${dd}`
  const [a, m] = contexto.periodoEnCurso.split('-').map(Number) as [number, number]
  const ultimo = new Date(Date.UTC(a, m - 1, contexto.diaInicioPeriodo + contexto.diasParaPagar)).toISOString().slice(0, 10)
  const datos = [formatoFecha(vence), formatoFecha(ultimo)]
  const tarjetas = [
    { p: PLANTILLAS.vence, dias: valores.avisoVenceDias, total: TOTAL_VENCE },
    { p: PLANTILLAS.plazo, dias: valores.avisoPlazoDias, total: TOTAL_PLAZO },
  ]
  return (
    <Dialog open onClose={onCerrar} maxWidth="md" fullWidth fullScreen={completo} aria-labelledby="texto-avisos">
      <TituloDeDialogo id="texto-avisos" onCerrar={onCerrar}>Texto de los avisos</TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gap: 4, pt: 1 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          Así le llega al residente, con los datos de un ejemplo. El texto lo aprueba Meta como mensaje de utilidad: no se edita aquí y no lleva el nombre del titular ni promociones.
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, gap: 4, alignItems: 'start' }}>
          {tarjetas.map(({ p, dias, total }) => (
            <Box key={p.titulo} component="section" aria-label={p.titulo}>
              <Typography component="h3" sx={{ fontWeight: 700 }}>{p.titulo}</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>{p.cuando(dias)}</Typography>
              <Box sx={{ bgcolor: 'paper', borderRadius: 1.5, p: 2 }}>
                <Typography variant="body2" sx={{ textAlign: 'center', color: 'text.secondary', mb: 1.5 }}>InnovAccess · WhatsApp</Typography>
                <Box sx={{ bgcolor: 'background.paper', borderRadius: 1.5, p: 2.5, display: 'grid', gap: 1.5 }}>
                  <Typography sx={{ fontWeight: 700 }}>{p.encabezado} · {contexto.privada}</Typography>
                  <Typography>{p.lineas[0]} <strong>{datos[0]}</strong>.</Typography>
                  <Typography>{p.lineas[1]} <strong>{datos[1]}</strong>.</Typography>
                  <Typography>{p.lineas[2]} <strong>{formatoMoneda(total)}</strong></Typography>
                  <Typography>{CIERRE_PLANTILLA[0]}</Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>{CIERRE_PLANTILLA[1]}</Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'right', fontSize: 12 }}>{textoHora(valores.recordatoriosHora)}</Typography>
                </Box>
              </Box>
              <Typography variant="body2" sx={{ mt: 1.5 }}>
                Datos que cambian: <Box component="span" sx={{ fontFamily: fuentes.mono }}>privada · vence · último día para pagar · total</Box> ({p.total}).
              </Typography>
            </Box>
          ))}
        </Box>
      </DialogContent>
      <DialogActions sx={pieDeFormulario}>
        <Button variant="contained" onClick={onCerrar}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  )
}

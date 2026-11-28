import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/cliente'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel, PanelConfirmar } from '../../componentes/Panel'
import { useAviso } from '../../componentes/Avisos'
import { exigir } from '../../sesion/sesion'
import { mensajeDe, useConfiguracion } from './datos'

const entero = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t) : null)

// Captura B6. El conteo de TAGs que cambian de estado (D-7) llega en la E2 con `POST /configuracion/impacto`.
function FormCobranza({ gracia, aviso }: { gracia: number; aviso: number }) {
  const clientes = useQueryClient()
  const [g, setG] = useState(String(gracia))
  const [a, setA] = useState(String(aviso))
  const [revisando, setRevisando] = useState(false)
  const avisar = useAviso()
  const gn = entero(g)
  const an = entero(a)
  const cambia = (gn !== null && gn !== gracia) || (an !== null && an !== aviso)

  const guardar = useMutation({
    mutationFn: () => exigir(api.PATCH('/api/v1/configuracion', { body: { mesesGracia: gn!, diasAviso: an! } })),
    onSuccess: () => { void clientes.invalidateQueries({ queryKey: ['configuracion'] }); setRevisando(false); avisar('Cobranza guardada. Solo cambia esta privada.') },
  })

  return (
    <Box sx={{ display: 'grid', gap: 4, maxWidth: 640 }}>
      <Panel titulo="Cobranza">
        <Box sx={{ display: 'flex', gap: 3 }}>
          <Box sx={{ width: { xs: '100%', md: 160 } }}>
            <Campo etiqueta="Meses de gracia" type="number" value={g} error={gn === null} helperText={gn === null ? 'Escribe un entero, 0 o más.' : undefined}
              onChange={(e) => { setG(e.target.value); setRevisando(false)}} slotProps={{ htmlInput: { style: { textAlign: 'right' } } }} />
          </Box>
          <Box sx={{ width: { xs: '100%', md: 160 } }}>
            <Campo etiqueta="Días de aviso" type="number" value={a} error={an === null} helperText={an === null ? 'Escribe un entero, 0 o más.' : undefined}
              onChange={(e) => { setA(e.target.value); setRevisando(false)}} slotProps={{ htmlInput: { style: { textAlign: 'right' } } }} />
          </Box>
        </Box>
        <Typography sx={{ mt: 3 }}>
          Con {gn ?? gracia} {gn === 1 ? 'mes' : 'meses'} de gracia, un TAG con {gn === 0 ? 'cualquier' : `hasta ${gn ?? gracia}`} {gn === 1 ? 'mes' : 'meses'} de atraso queda en MOROSO y sigue en la carga; con más atraso pasa a SUSPENDER y sale.
        </Typography>
        <Typography sx={{ mt: 2 }}>
          Con {an ?? aviso} días de aviso, un TAG que vence este mes o en los próximos {an ?? aviso} días queda en AVISAR.
        </Typography>
        <Button variant="contained" sx={{ mt: 3 }} disabled={gn === null || an === null || !cambia} onClick={() => setRevisando(true)}>
          Revisar cambio
        </Button>
      </Panel>
      {revisando && gn !== null && an !== null && (
        <PanelConfirmar
          titulo={`Confirmar cambio: ${gn !== gracia ? `meses de gracia de ${gracia} a ${gn}` : `días de aviso de ${aviso} a ${an}`}`}
          nota="Cambia el estado de cobranza de los TAGs de esta privada y, con él, quién entra a la carga al panel. Solo cambia esta privada."
          cargando={guardar.isPending}
          error={mensajeDe(guardar.error)}
          onConfirmar={() => guardar.mutate()}
          onVolver={() => setRevisando(false)}
        />
      )}
    </Box>
  )
}

export function Cobranza() {
  const config = useConfiguracion()
  if (config.isPending) return <Cargando />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
  return <FormCobranza key={config.dataUpdatedAt} gracia={config.data.mesesGracia} aviso={config.data.diasAviso} />
}

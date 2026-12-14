import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Typography from '@mui/material/Typography'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import { api } from '../../api/cliente'
import { useAviso } from '../../componentes/Avisos'
import { Panel, PanelConfirmar } from '../../componentes/Panel'
import { advertenciaPorCasa, type Modalidad } from '../../lib/casa'
import { formatoMoneda } from '../../lib/formato'
import { colores } from '../../tema/tokens'
import { exigir } from '../../sesion/sesion'
import { mensajeDe, useTarifa } from './datos'

export const NOMBRE_MODALIDAD: Record<Modalidad, string> = { por_tag: 'Por TAG', por_unidad: 'Por casa' }

const OPCIONES: { valor: Modalidad; descripcion: string }[] = [
  { valor: 'por_tag', descripcion: 'Cada TAG paga su propia mensualidad.' },
  {
    valor: 'por_unidad',
    descripcion: 'Cada casa paga una cuota mensual fija que cubre los TAGs de sus residentes. Un TAG nuevo de la casa se cobra solo por el plástico. Proveedores, escolares, personal especial y visitas siguen pagando por TAG.',
  },
]

/** Dos opciones excluyentes con su descripción (D-4): radio nativo (flechas), la elegida con borde de 2 px además del radio lleno. */
export function OpcionesDeModalidad({ valor, opciones, idEtiqueta, idAyuda, columnas, onCambio }: {
  valor: Modalidad; opciones: { valor: Modalidad; descripcion: string }[]; idEtiqueta: string; idAyuda?: string; columnas?: boolean; onCambio: (m: Modalidad) => void
}) {
  const id = useId()
  return (
    <RadioGroup aria-labelledby={idEtiqueta} aria-describedby={idAyuda} value={valor} onChange={(e) => onCambio(e.target.value as Modalidad)}
      sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: columnas ? '1fr 1fr' : '1fr' }, gap: 2 }}>
      {opciones.map((o) => (
        <FormControlLabel key={o.valor} value={o.valor}
          control={<Radio slotProps={{ input: { 'aria-describedby': `${id}-${o.valor}` } }} />}
          label={<><Box component="span" sx={{ display: 'block', fontWeight: 700 }}>{NOMBRE_MODALIDAD[o.valor]}</Box><Box component="span" id={`${id}-${o.valor}`} sx={{ display: 'block', color: 'text.secondary', fontSize: 14 }}>{o.descripcion}</Box></>}
          sx={{ m: 0, alignItems: 'flex-start', p: 2, pl: 1, borderRadius: 1.5, border: valor === o.valor ? 2 : 1, borderColor: valor === o.valor ? 'primary.main' : 'hairline', '& .MuiRadio-root': { mt: -0.5 } }} />
      ))}
    </RadioGroup>
  )
}

// Spec 008 (pantalla 1, D-3): panel propio arriba de Cobranza, con su propia confirmación; P-13 se avisa con el conteo antes de guardar.
export function ModalidadCobro({ guardada }: { guardada: Modalidad }) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const idTitulo = useId()
  const [elegida, setElegida] = useState<Modalidad>(guardada)
  const [revisando, setRevisando] = useState(false)
  const revisar = useRef<HTMLButtonElement>(null)
  const aPorCasa = elegida === 'por_unidad'
  const impacto = useQuery({
    queryKey: ['modalidad-impacto'],
    queryFn: () => exigir(api.GET('/api/v1/configuracion/modalidad/impacto')),
    enabled: revisando && aPorCasa,
    gcTime: 0,
    retry: false,
  })
  // Sin precios (404) la cuota cuenta como $0.00: se avisa, no se bloquea.
  const tarifa = useTarifa()
  const cuota = tarifa.data?.mensualUnidad ?? 0

  // Al volver, el foco regresa a "Revisar cambio"; al guardar ese botón ya no está (no hay cambio pendiente) y va a la opción guardada.
  const cerrar = () => { setRevisando(false); setTimeout(() => revisar.current?.focus(), 0) }
  const guardar = useMutation({
    mutationFn: () => exigir(api.PATCH('/api/v1/configuracion', { body: { modalidadCobro: elegida } })),
    onSuccess: () => {
      void clientes.invalidateQueries({ queryKey: ['configuracion'] })
      avisar(`Modalidad de cobro guardada: ${NOMBRE_MODALIDAD[elegida]}. Solo cambia esta privada.`)
      setRevisando(false)
      setTimeout(() => document.querySelector<HTMLElement>(`[aria-labelledby="${CSS.escape(idTitulo)}"] input:checked`)?.focus(), 0)
    },
  })

  const conteo = impacto.isPending ? 'contando' : impacto.isError ? null : impacto.data.casasDisparejas
  const titulo = `Confirmar cambio: modalidad de cobro de ${NOMBRE_MODALIDAD[guardada]} a ${NOMBRE_MODALIDAD[elegida]}`
  return (
    <>
      <Panel titulo="Modalidad de cobro" idTitulo={idTitulo}>
        <OpcionesDeModalidad valor={elegida} opciones={OPCIONES} idEtiqueta={idTitulo} onCambio={(m) => { setElegida(m); setRevisando(false) }} />
        <Typography sx={{ mt: 3 }}>Solo el administrador cambia la modalidad. La cuota mensual por casa se captura en Precios.</Typography>
        {/* Solo con un cambio pendiente: un segundo "Revisar cambio" siempre visible en la pantalla de Cobranza se confundiría con el del
            panel de abajo (y con los e2e de la spec 007, que lo buscan por nombre). */}
        {elegida !== guardada && (
          <Button ref={revisar} variant="contained" sx={{ mt: 3 }} onClick={() => { guardar.reset(); setRevisando(true) }}>
            Revisar cambio
          </Button>
        )}
      </Panel>
      {revisando && elegida !== guardada && (aPorCasa ? (
        <PanelConfirmar
          titulo={titulo}
          filas={[['Cuota', cuota > 0
            ? `Cuota mensual por casa: ${formatoMoneda(cuota)} (en Precios)`
            : <Box component="span" sx={{ color: colores.faltaDato, fontWeight: 600 }}>Cuota mensual por casa: {formatoMoneda(0)}. Captúrala en Precios antes de cobrar.</Box>]]}
          advertencia={advertenciaPorCasa(conteo)}
          nota="Proveedores, escolares, personal especial y visitas siguen pagando por TAG. Los tickets ya emitidos no cambian. Solo cambia esta privada."
          sinListo={conteo === 'contando'}
          cargando={guardar.isPending}
          error={mensajeDe(guardar.error)}
          enfocarVolver
          onConfirmar={() => guardar.mutate()}
          onVolver={cerrar}
        />
      ) : (
        <PanelConfirmar
          titulo={titulo}
          advertencia={{
            titulo: 'Cada TAG conserva lo pagado de su casa.',
            cuerpo: 'Al guardar, cada TAG de residente queda pagado hasta el mismo mes que su casa y vuelve a pagar su propia mensualidad, con el precio de Residente · mensualidad. Los plásticos vendidos y los tickets ya emitidos no cambian.',
          }}
          nota="Solo cambia esta privada."
          cargando={guardar.isPending}
          error={mensajeDe(guardar.error)}
          enfocarVolver
          onConfirmar={() => guardar.mutate()}
          onVolver={cerrar}
        />
      ))}
    </>
  )
}

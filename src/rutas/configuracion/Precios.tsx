import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/cliente'
import { Campo } from '../../componentes/Campo'
import { CampoMonto } from '../../componentes/CampoMonto'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel, PanelConfirmar } from '../../componentes/Panel'
import { formatoMoneda } from '../../lib/formato'
import { useAviso } from '../../componentes/Avisos'
import { exigir } from '../../sesion/sesion'
import { esPorCasa } from '../../lib/casa'
import { colores } from '../../tema/tokens'
import { esSinTarifa, mensajeDe, useConfiguracion, useTarifa, type MetodoPago, type Tarifa } from './datos'

type Precios = Omit<Tarifa, 'id' | 'vigenteDesde'>

const MONTOS: { campo: keyof Precios; etiqueta: string }[] = [
  { campo: 'mensualResidente', etiqueta: 'Residente · mensualidad' },
  { campo: 'mensualProveedor', etiqueta: 'Proveedor · mensualidad' },
  { campo: 'mensualPersonalEspecial', etiqueta: 'Personal especial · mensualidad' },
  { campo: 'cicloEscolar', etiqueta: 'Escolar · ciclo' },
  { campo: 'nuevoTag', etiqueta: 'Nuevo TAG' },
  { campo: 'reposicion', etiqueta: 'Reposición' },
  { campo: 'portaTag', etiqueta: 'Porta tag' },
]

// Spec 008 (D-2): la cuota de la casa solo existe en una privada por casa, primero en la lista. En por TAG no viaja (la API la copia
// de la tarifa vigente, R-3) y la pantalla queda igual que antes.
const CUOTA_CASA = { campo: 'mensualUnidad', etiqueta: 'Cuota mensual por casa' } as const
const montosDe = (porCasa: boolean) => (porCasa ? [CUOTA_CASA, ...MONTOS] : MONTOS)
const todosDe = (porCasa: boolean): (keyof Precios)[] => [...montosDe(porCasa).map((m) => m.campo), 'anualidadMesesCobrados', 'ivaBp']
/** Ayudas que solo se ven en una privada por casa (spec 008, pantalla 3). */
const AYUDA_POR_CASA: Partial<Record<keyof Precios, string>> = {
  mensualUnidad: 'Una sola cuota para todas las casas.',
  mensualResidente: 'No se cobra mientras la privada sea por casa; se usa si regresa a Por TAG.',
  nuevoTag: 'En una casa, un TAG nuevo cobra solo este plástico.',
}

const ETIQUETA: Record<string, string> = {
  ...Object.fromEntries(montosDe(true).map((m) => [m.campo, m.etiqueta])),
  anualidadMesesCobrados: 'Anualidad · meses que se cobran de 12',
  ivaBp: 'Tasa de IVA',
}

const comoTexto = (campo: keyof Precios, v: number) =>
  campo === 'ivaBp' ? `${v / 100} %` : campo === 'anualidadMesesCobrados' ? `${v} de 12` : formatoMoneda(v)

// Captura B5. Un cambio pide revisar el antes y el después, y desde cuándo aplica (REQ-94).
// Con `tarifa` nula la privada aún no tiene precios: se capturan los primeros, sin "antes".
function FormPrecios({ tarifa, porCasa }: { tarifa: Tarifa | null; porCasa: boolean }) {
  const clientes = useQueryClient()
  const TODOS = todosDe(porCasa)
  const [vals, setVals] = useState<Record<keyof Precios, number | null>>(() =>
    Object.fromEntries(TODOS.map((c) => [c, tarifa?.[c] ?? null])) as Record<keyof Precios, number | null>,
  )
  const [desde, setDesde] = useState('')
  const [revisando, setRevisando] = useState(false)
  const avisar = useAviso()

  const cambios = TODOS.filter((c) => vals[c] !== null && vals[c] !== tarifa?.[c])
  const invalidos = TODOS.some((c) => vals[c] === null)
  const meses = vals.anualidadMesesCobrados
  const mesesMal = meses !== null && (!Number.isInteger(meses) || meses < 1 || meses > 12)

  const guardar = useMutation({
    mutationFn: () => {
      const body = Object.fromEntries(TODOS.map((c) => [c, vals[c]])) as unknown as Precios
      return exigir(api.POST('/api/v1/tarifas', { body: { ...body, ...(desde ? { vigenteDesde: desde } : {}) } }))
    },
    onSuccess: () => {
      void clientes.invalidateQueries({ queryKey: ['tarifa'] })
      setRevisando(false)
      avisar('Precios guardados. Los tickets ya emitidos no cambian.')
    },
  })

  return (
    <Panel titulo="Precios por tipo de titular y esquema">
      {!tarifa && (
        <Typography role="status" sx={{ mb: 3 }}>
          Esta privada aún no tiene precios. Captúralos para poder cobrar.
        </Typography>
      )}
      {porCasa && (
        <Typography sx={{ mb: 3 }}>Esta privada cobra <b>por casa</b>: la cuota de cada casa cubre los TAGs de sus residentes.</Typography>
      )}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 4, maxWidth: 640 }}>
        {montosDe(porCasa).map((m) => {
          const campo = (
            <CampoMonto key={m.campo} etiqueta={m.etiqueta} valor={vals[m.campo]} helperText={porCasa ? AYUDA_POR_CASA[m.campo] : undefined}
              onCambio={(c) => { setVals({ ...vals, [m.campo]: c }); setRevisando(false) }} />
          )
          // Cuota guardada en $0.00: las casas no pagan cuota hasta que se capture (no bloquea).
          return m.campo === 'mensualUnidad' && tarifa && tarifa.mensualUnidad === 0 ? (
            <Box key={m.campo}>
              {campo}
              <Typography role="status" sx={{ mt: 1, color: colores.faltaDato, fontWeight: 600 }}>La cuota está en $0.00: las casas no pagan cuota hasta que la captures.</Typography>
            </Box>
          ) : campo
        })}
        <Campo
          etiqueta={ETIQUETA.anualidadMesesCobrados!}
          type="number"
          value={meses ?? ''}
          error={mesesMal}
          helperText={mesesMal ? 'Escribe un número entero de 1 a 12.' : porCasa ? 'Solo para TAGs que pagan su mensualidad; la cuota de la casa se cobra por meses.' : 'La anualidad cubre 12 meses; esto es cuántos se cobran.'}
          onChange={(e) => { setVals({ ...vals, anualidadMesesCobrados: e.target.value === '' ? null : Number(e.target.value) }); setRevisando(false) }}
        />
        <Campo
          etiqueta="Tasa de IVA (%, solo con factura)"
          type="number"
          value={vals.ivaBp === null ? '' : vals.ivaBp / 100}
          onChange={(e) => { setVals({ ...vals, ivaBp: e.target.value === '' ? null : Math.round(Number(e.target.value) * 100) }); setRevisando(false) }}
        />
        <Campo
          etiqueta="Aplica desde (opcional)"
          type="date"
          value={desde}
          helperText="Vacío: desde ahora. Si ya hay tickets con los precios actuales, elige una fecha posterior."
          onChange={(e) => setDesde(e.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
        {tarifa ? 'Editar un valor pide revisar antes y después. Cada precio tiene su historial.' : 'Todos los campos son obligatorios.'}
      </Typography>
      <Button
        variant="contained"
        sx={{ mt: 3 }}
        disabled={invalidos || mesesMal || cambios.length === 0}
        onClick={() => setRevisando(true)}
      >
        {tarifa ? 'Revisar cambio' : 'Revisar precios'}
      </Button>
      {revisando && (
        <Box sx={{ mt: 4, maxWidth: 520 }}>
          <PanelConfirmar
            titulo={tarifa ? `Confirmar cambio: ${cambios.map((c) => ETIQUETA[c]!.toLowerCase()).join(', ')}` : 'Confirmar los primeros precios'}
            filas={cambios.map((c) => [ETIQUETA[c]!, tarifa ? `${comoTexto(c, tarifa[c])} → ${comoTexto(c, vals[c]!)}` : comoTexto(c, vals[c]!)])}
            nota={`Aplica ${desde ? `desde el ${desde}` : 'desde ahora'}. Los tickets ya emitidos no cambian. El cambio es solo de esta privada.`}
            cargando={guardar.isPending}
            error={mensajeDe(guardar.error)}
            onConfirmar={() => guardar.mutate()}
            onVolver={() => setRevisando(false)}
          />
        </Box>
      )}
    </Panel>
  )
}

const METODOS: { id: MetodoPago; etiqueta: string }[] = [
  { id: 'efectivo', etiqueta: 'Efectivo' },
  { id: 'tarjeta', etiqueta: 'Tarjeta' },
  { id: 'transferencia', etiqueta: 'Transferencia' },
]

function MetodosDePago({ activos: activosIniciales, porOmision: omisionInicial }: { activos: MetodoPago[]; porOmision: MetodoPago }) {
  const clientes = useQueryClient()
  const [activos, setActivos] = useState(activosIniciales)
  const [porOmision, setPorOmision] = useState(omisionInicial)
  const avisar = useAviso()
  const valido = activos.length > 0 && activos.includes(porOmision)

  const guardar = useMutation({
    mutationFn: () => exigir(api.PATCH('/api/v1/configuracion', { body: { metodosPago: { activos, porOmision } } })),
    onSuccess: () => {
      void clientes.invalidateQueries({ queryKey: ['configuracion'] })
      avisar('Métodos de pago guardados.')
    },
  })

  return (
    <Panel titulo="Métodos de pago">
      <Box role="group" aria-label="Métodos habilitados">
        {METODOS.map((m) => (
          <FormControlLabel
            key={m.id}
            sx={{ display: 'flex' }}
            label={m.etiqueta + (m.id === porOmision ? ' · por omisión' : '')}
            control={
              <Checkbox
                checked={activos.includes(m.id)}
                onChange={(e) => {
                  setActivos(e.target.checked ? [...activos, m.id] : activos.filter((a) => a !== m.id))
                }}
              />
            }
          />
        ))}
      </Box>
      <Typography variant="subtitle2" sx={{ mt: 3 }} id="omision">
        Método por omisión
      </Typography>
      <RadioGroup row aria-labelledby="omision" value={porOmision} onChange={(e) => { setPorOmision(e.target.value as MetodoPago) }}>
        {METODOS.filter((m) => activos.includes(m.id)).map((m) => (
          <FormControlLabel key={m.id} value={m.id} control={<Radio />} label={m.etiqueta} />
        ))}
      </RadioGroup>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
        El cobro solo ofrece los métodos habilitados, con el de omisión seleccionado.
      </Typography>
      {!valido && (
        <Typography role="alert" color="error" sx={{ mt: 1 }}>
          Habilita al menos un método y elige uno por omisión entre los habilitados.
        </Typography>
      )}
      {mensajeDe(guardar.error) && (
        <Typography role="alert" color="error" sx={{ mt: 1 }}>
          {mensajeDe(guardar.error)}
        </Typography>
      )}
      <Button variant="contained" sx={{ mt: 3 }} disabled={!valido || guardar.isPending} onClick={() => guardar.mutate()}>
        Guardar métodos
      </Button>
    </Panel>
  )
}

export function Precios() {
  const tarifa = useTarifa()
  const config = useConfiguracion()
  if (tarifa.isPending || config.isPending) return <Cargando />
  // Una privada nueva no tiene tarifa (404): se capturan los primeros precios. Otros errores sí son errores.
  const sinTarifa = esSinTarifa(tarifa.error)
  if (tarifa.isError && !sinTarifa) return <ErrorConReintento error={tarifa.error} onReintentar={() => void tarifa.refetch()} />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.4fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
      <FormPrecios key={`${tarifa.data?.id ?? 'nueva'}-${config.data.modalidadCobro}`} tarifa={tarifa.data ?? null} porCasa={esPorCasa(config.data)} />
      <MetodosDePago key={config.dataUpdatedAt} {...config.data.metodosPago} />
    </Box>
  )
}

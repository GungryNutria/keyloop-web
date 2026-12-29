import BlockIcon from '@mui/icons-material/Block'
import CardGiftcardOutlinedIcon from '@mui/icons-material/CardGiftcardOutlined'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined'
import DoNotDisturbOnIcon from '@mui/icons-material/DoNotDisturbOn'
import ScheduleIcon from '@mui/icons-material/Schedule'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormGroup from '@mui/material/FormGroup'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { api } from '../../api/cliente'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Interruptor } from '../../componentes/Interruptor'
import { Panel, PanelConfirmar } from '../../componentes/Panel'
import { esPorCasa } from '../../lib/casa'
import { exigir } from '../../sesion/sesion'
import { cobranza, colores } from '../../tema/tokens'
import { esSinTarifa, mensajeDe, useConfiguracion, usePromos, useTarifa, type ListaPromos, type Promo } from './datos'
import {
  cambiosDePromo, diaSinAnio, ejemploDePromo, fechasValidas, franjaHoy, listaDeMetodos, METODOS_PROMO, notaDeConfirmar, TEXTOS_PROMO, type EstadoHoy, type MetodoPromo,
  type TipoPromo, type ValoresPromo,
} from './textosPromos'

const ERROR_FECHAS = 'La fecha «Hasta» no puede ser antes de «Desde».'
// La API rechaza una promo sin métodos (400): la última casilla marcada no se puede quitar; para que no aplique está el switch.
const ULTIMO_METODO = 'Necesita al menos un método. Para que no aplique, apaga la promo.'

// D-3: «Aplica hoy» con el par cobranza.ok; «Empieza» con contorno primario; «Terminó» en gris (no es un error); «Apagada» con contorno gris.
const PILDORA: Record<EstadoHoy, { icono: typeof ScheduleIcon; sx: object }> = {
  aplica: { icono: CheckCircleOutlineIcon, sx: { bgcolor: cobranza.ok.bg, color: cobranza.ok.ink } },
  empieza: { icono: ScheduleIcon, sx: { border: 1, borderColor: colores.primary, color: colores.primary } },
  termino: { icono: DoNotDisturbOnIcon, sx: { bgcolor: cobranza.sinPago.bg, color: cobranza.sinPago.ink } },
  apagada: { icono: DoNotDisturbOnIcon, sx: { border: 1, borderColor: colores.inputBorder, color: colores.ink } },
}

/** D-3: lo que hace la caja hoy con lo guardado (`aplicaHoy` y `hoy` de la API). */
function FranjaHoy({ promo, hoy, pendiente }: { promo: Promo; hoy: string; pendiente: boolean }) {
  const { estado, pildora, texto } = franjaHoy(promo.tipo, promo, hoy)
  const { icono: Icono, sx } = PILDORA[estado]
  return (
    <Box role="status" sx={{ display: 'flex', gap: 3, alignItems: 'flex-start', mt: 3, p: 3, border: 1, borderColor: 'hairline', borderRadius: 1.5, bgcolor: 'background.default' }}>
      <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap', lineHeight: '26px' }}>Hoy, {diaSinAnio(hoy)}</Typography>
      <Box sx={{ minWidth: 0 }}>
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, height: 26, px: 1.5, borderRadius: 999, fontSize: 13, fontWeight: 600, ...sx }}>
          <Icono aria-hidden="true" sx={{ fontSize: 16 }} />
          {pildora}
        </Box>
        <Typography variant="body2" sx={{ mt: 1 }}>{texto}</Typography>
        {pendiente && <Typography variant="body2" sx={{ mt: 0.5 }}>Es lo guardado. Tus cambios aplican cuando los confirmes.</Typography>}
      </Box>
    </Box>
  )
}

/** D-2 (y spec 033): la tarjeta de una promo, con el patrón Revisar cambio → Confirmar (D-5). */
function TarjetaPromo({ promo, hoy, porCasa, mensualResidente }: { promo: Promo; hoy: string; porCasa: boolean; mensualResidente: number | null }) {
  const { titulo, descripcion, enLinea } = TEXTOS_PROMO[promo.tipo]
  const esMesRegalo = promo.tipo === 'mes_regalo'
  const clientes = useQueryClient()
  const avisar = useAviso()
  const idTitulo = useId()
  const [activa, setActiva] = useState(promo.activa)
  const [inicio, setInicio] = useState(promo.inicio ?? '')
  const [fin, setFin] = useState(promo.fin ?? '')
  // Una API anterior no manda los métodos: no hay casillas y la promo aplica con todos los de caja, como antes.
  const [metodos, setMetodos] = useState<MetodoPromo[] | undefined>(promo.metodos)
  const [revisando, setRevisando] = useState(false)
  const [verError, setVerError] = useState(false)

  const borrador: ValoresPromo = { activa, inicio: inicio || null, fin: fin || null, ...(metodos ? { metodos } : {}) }
  const validas = fechasValidas(borrador.inicio, borrador.fin)
  const idUltimo = useId()
  const marcar = (m: MetodoPromo, marcado: boolean) => editar(setMetodos)(METODOS_PROMO.map((x) => x.metodo).filter((x) => (x === m ? marcado : !!metodos?.includes(x))))
  const cambios = cambiosDePromo(promo, borrador)
  const editar = <T,>(fijar: (v: T) => void) => (v: T) => { fijar(v); setRevisando(false) }
  const ejemplo = esMesRegalo && mensualResidente !== null ? ejemploDePromo(mensualResidente) : null

  const guardar = useMutation({
    mutationFn: () => exigir(api.PUT('/api/v1/promos/{tipo}', { params: { path: { tipo: promo.tipo } }, body: borrador })),
    onSuccess: (guardada) => {
      // Lo guardado se ve aunque falle la relectura.
      clientes.setQueryData<ListaPromos>(['promos'], (l) => l && { ...l, promos: l.promos.map((p) => (p.tipo === guardada.tipo ? guardada : p)) })
      void clientes.invalidateQueries({ queryKey: ['promos'] })
      // Spec 033: la caja lee de la configuración si el porta TAG va gratis.
      void clientes.invalidateQueries({ queryKey: ['configuracion'] })
      setRevisando(false)
      avisar('Promo guardada. Los tickets ya emitidos no cambian.')
    },
  })

  return (
    <>
      <Panel aria-label={titulo}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 3, flexWrap: 'wrap', mb: 3 }}>
          <Typography id={idTitulo} variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 2 }}>
            <CardGiftcardOutlinedIcon aria-hidden="true" sx={{ fontSize: 20 }} />
            {titulo}
          </Typography>
          <FormControlLabel
            sx={{ m: 0, gap: 2 }}
            control={<Interruptor checked={activa} onChange={(e) => editar(setActiva)(e.target.checked)} slotProps={{ input: { 'aria-labelledby': idTitulo } }} />}
            label={<Typography sx={{ fontWeight: 600 }}>{activa ? 'Activa' : 'Apagada'}</Typography>}
          />
        </Box>
        <Typography>{descripcion}</Typography>
        {esMesRegalo && porCasa && <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>Solo para TAGs que pagan su mensualidad; la cuota de la casa se cobra por meses.</Typography>}
        <Box component="ul" aria-label="Dónde aplica" sx={{ listStyle: 'none', p: 0, m: 0, mt: 3, display: 'grid', gap: 1.5 }}>
          <Box component="li" sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
            <CheckCircleOutlineIcon aria-hidden="true" sx={{ fontSize: 20, color: cobranza.ok.ink, mt: '2px' }} />
            <span>Aplica en <b>caja</b>, con {metodos ? listaDeMetodos(metodos) : 'efectivo, transferencia y tarjeta'}.</span>
          </Box>
          {/* El «no» va en gris: no es un error (D-2). */}
          <Box component="li" sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start', color: 'text.secondary' }}>
            <BlockIcon aria-hidden="true" sx={{ fontSize: 20, mt: '2px' }} />
            <span>No aplica en el <Box component="b" sx={{ color: 'text.primary' }}>pago en línea</Box> del portal: {enLinea}</span>
          </Box>
        </Box>
        {metodos && (
          <Box component="fieldset" sx={{ border: 0, p: 0, m: 0, mt: 3 }}>
            <Typography component="legend" sx={{ fontWeight: 600, p: 0 }}>Métodos de pago con los que aplica</Typography>
            <FormGroup row sx={{ columnGap: 3 }}>
              {METODOS_PROMO.map(({ metodo, etiqueta }) => {
                const ultimo = metodos.length === 1 && metodos[0] === metodo
                return (
                  // La última no se apaga con `disabled`: con el foco se lee por qué no se puede quitar.
                  <FormControlLabel key={metodo} label={etiqueta}
                    control={<Checkbox checked={metodos.includes(metodo)} onChange={(e) => { if (!ultimo) marcar(metodo, e.target.checked) }}
                      slotProps={ultimo ? { input: { 'aria-disabled': true, 'aria-describedby': idUltimo } } : undefined} />} />
                )
              })}
            </FormGroup>
            {metodos.length === 1 && <Typography id={idUltimo} variant="body2" sx={{ color: 'text.secondary' }}>{ULTIMO_METODO}</Typography>}
          </Box>
        )}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 200px)' }, columnGap: 6, rowGap: 3, mt: 4 }}>
          <Campo etiqueta="Desde (opcional)" type="date" value={inicio}
            helperText={inicio ? undefined : 'Vacío: sin fecha de inicio.'}
            onChange={(e) => editar(setInicio)(e.target.value)} onBlur={() => setVerError(true)}
            slotProps={{ inputLabel: { shrink: true } }} />
          <Campo etiqueta="Hasta (opcional)" type="date" value={fin}
            error={verError && !validas}
            helperText={verError && !validas ? ERROR_FECHAS : fin ? undefined : 'Vacío: sin fecha de fin.'}
            onChange={(e) => editar(setFin)(e.target.value)} onBlur={() => setVerError(true)}
            slotProps={{ inputLabel: { shrink: true } }} />
        </Box>
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>
          Las dos fechas cuentan. Manda el día del cobro, en la hora de la privada. Fuera de las fechas no aplica, aunque esté activa.
        </Typography>
        <FranjaHoy promo={promo} hoy={hoy} pendiente={cambios.length > 0} />
        {promo.regaladosMes !== undefined && <Typography sx={{ mt: 3 }}>Regalados este mes: <b>{promo.regaladosMes}</b></Typography>}
        {ejemplo && (
          <Typography sx={{ mt: 3 }}>
            Ejemplo: con la mensualidad de residente de {ejemplo.mensualidad}, la anualidad cuesta <b>{ejemplo.conPromo}</b> en lugar de {ejemplo.sinPromo}.
          </Typography>
        )}
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 3 }}>Los tickets ya emitidos no cambian. Cada cambio queda registrado con tu nombre.</Typography>
        <Button variant="contained" sx={{ mt: 3 }} disabled={!validas || cambios.length === 0} onClick={() => setRevisando(true)}>
          Revisar cambio
        </Button>
      </Panel>
      {revisando && validas && cambios.length > 0 && (
        <PanelConfirmar
          titulo={cambios.length === 1 ? `Confirmar cambio: ${cambios[0]!.etiqueta.toLowerCase()} de ${cambios[0]!.antes} a ${cambios[0]!.despues}` : `Confirmar ${cambios.length} cambios`}
          filas={cambios.length > 1 ? cambios.map((c) => [c.etiqueta, `de ${c.antes} a ${c.despues}`]) : undefined}
          nota={notaDeConfirmar(promo.tipo, borrador.inicio, hoy)}
          textoConfirmar="Confirmar"
          cargando={guardar.isPending}
          error={mensajeDe(guardar.error)}
          onConfirmar={() => guardar.mutate()}
          onVolver={() => setRevisando(false)}
        />
      )}
    </>
  )
}

/** Specs 024 (D-1) y 033: Configuración › Promos, una tarjeta por tipo de promo. */
export function Promos() {
  const promos = usePromos()
  const config = useConfiguracion()
  const tarifa = useTarifa()
  if (promos.isPending || config.isPending || tarifa.isPending) return <Cargando />
  // Con datos en pantalla, una relectura que falla no quita las tarjetas: se perdería lo que se está editando.
  if (!promos.data) return <ErrorConReintento error={promos.error} onReintentar={() => void promos.refetch()} />
  if (!config.data) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
  // Sin tarifa (privada nueva, 404) la tarjeta sale sin el ejemplo; otro error de la tarifa sí es un error.
  if (tarifa.isError && !tarifa.data && !esSinTarifa(tarifa.error)) return <ErrorConReintento error={tarifa.error} onReintentar={() => void tarifa.refetch()} />
  const { hoy, promos: guardadas } = promos.data
  return (
    <Box sx={{ display: 'grid', gap: 4, maxWidth: 640 }}>
      {(Object.keys(TEXTOS_PROMO) as TipoPromo[]).map((tipo) => {
        const promo: Promo = guardadas.find((p) => p.tipo === tipo) ?? { tipo, activa: false, inicio: null, fin: null, aplicaHoy: false }
        // La tarjeta se rearma solo si cambió lo guardado de su promo: guardar una no borra lo que se edita en la otra.
        return (
          <TarjetaPromo key={`${tipo}|${promo.activa}|${promo.inicio}|${promo.fin}|${promo.metodos?.join() ?? ''}`} promo={promo} hoy={hoy} porCasa={esPorCasa(config.data)}
            mensualResidente={tarifa.data?.mensualResidente ?? null} />
        )
      })}
    </Box>
  )
}

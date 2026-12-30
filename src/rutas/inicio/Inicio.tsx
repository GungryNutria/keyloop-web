import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { formatoFechaConDia } from '../../lib/formato'
import type { SesionVista } from '../../sesion/sesion'
import { TarjetaDeAvisos } from '../avisos-equipo/TarjetaDeAvisos'
import { useConfiguracion } from '../configuracion/datos'
import { useCorteDeHoy } from '../corte/datos'
import { claveReportePeriodo } from '../reportes/periodo/datos'
import { useShell } from '../shell/Shell'
import { CorteDeHoy } from './CorteDeHoy'
import { fraseDeReserva } from './frases'
import { MiRitmo } from './MiRitmo'
import { MisTickets } from './MisTickets'
import { PorAtender } from './PorAtender'
import { Resumen } from './Resumen'

const Columna = ({ children }: { children: ReactNode }) => <Box sx={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>{children}</Box>

/**
 * `/inicio` (spec 056, E2a y E3; diseño docs/diseno/056): cómo va el día, según el rol. El cajero ve el corte de hoy y lo suyo: no se monta nada que pida
 * `/reportes` ni `/pagos-en-linea`. Cada tarjeta carga y falla por su cuenta.
 */
export function Inicio({ sesion }: { sesion: SesionVista }) {
  const { enfocarBusqueda } = useShell()
  const config = useConfiguracion()
  const cajero = sesion.usuario.rol === 'cajero'
  const hoy = config.data?.hoy
  const zona = config.data?.zonaHoraria

  // Como en Caja: se busca y se cobra sin salir de Inicio. En táctil no, para no abrir el teclado encima.
  useEffect(() => { if (window.matchMedia('(min-width: 1024px) and (pointer: fine)').matches) enfocarBusqueda() }, [enfocarBusqueda])

  // Se elige una vez, al saber qué día es (o que no se pudo saber), y no cambia con la pantalla abierta.
  const [frase, setFrase] = useState<string | null>(null)
  if (frase === null && !config.isPending) setFrase(fraseDeReserva(hoy))

  // La pantalla se quedó abierta desde ayer: el corte se relee al volver a la ventana y trae otro hoy.
  const clientes = useQueryClient()
  const hoyDelCorte = useCorteDeHoy(sesion.privadaActiva?.id).data?.hoy
  const atrasada = !!hoy && !!hoyDelCorte && hoyDelCorte > hoy
  useEffect(() => {
    if (!atrasada) return
    void clientes.invalidateQueries({ queryKey: ['configuracion'], exact: true })
    void clientes.invalidateQueries({ queryKey: claveReportePeriodo })
  }, [atrasada, clientes])

  return (
    <Box sx={{ maxWidth: 1240 }}>
      <Box sx={{ display: 'flex', alignItems: 'baseline', columnGap: 3, flexWrap: 'wrap' }}>
        <Typography variant="h1" component="h1">Inicio</Typography>
        <Typography sx={{ color: 'text.secondary' }}>{sesion.privadaActiva?.nombre}{hoy && ` · ${formatoFechaConDia(hoy)}`}</Typography>
      </Box>
      <Typography sx={{ fontSize: { xs: 18, md: 20 }, lineHeight: 1.35, minHeight: '1.35em', color: 'primary.dark', mt: 2, mb: 5, maxWidth: '64ch', textWrap: 'balance' }}>{frase}</Typography>
      <Box sx={{ display: 'grid', gap: 4, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1.7fr)' } }}>
        {cajero ? (
          <>
            <Columna><CorteDeHoy sesion={sesion} zona={zona} /><TarjetaDeAvisos sesion={sesion} hoy={hoy} zona={zona} /></Columna>
            <Columna><MisTickets sesion={sesion} hoy={hoy} /><MiRitmo sesion={sesion} hoy={hoy} /></Columna>
          </>
        ) : (
          <>
            <Columna><PorAtender sesion={sesion} /><CorteDeHoy sesion={sesion} zona={zona} /></Columna>
            <Columna><Resumen sesion={sesion} config={config} /><TarjetaDeAvisos sesion={sesion} hoy={hoy} zona={zona} /></Columna>
          </>
        )}
      </Box>
    </Box>
  )
}

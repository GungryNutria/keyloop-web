import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Ruta } from '../../componentes/Ruta'
import { formatoFechaConDia } from '../../lib/formato'
import type { SesionVista } from '../../sesion/sesion'
import { useConfiguracion } from '../configuracion/datos'
import type { Gasto } from './gastos'
import { ListaDeGastos } from './ListaDeGastos'
import { RegistrarGasto } from './RegistrarGasto'

const FECHA = /^\d{4}-\d{2}-\d{2}$/

/** El día de `?dia=`; uno inválido o futuro vale hoy (el "hoy" es el de la privada, nunca el del navegador). */
const diaDeLaUrl = (valor: string | null, hoy: string) => (valor && FECHA.test(valor) && valor <= hoy ? valor : hoy)

/**
 * `/corte` según el rol (UX-D1). Cajero: "Gastos del día", solo los suyos y solo de hoy (Q4). Supervisor y admin: "Corte de caja"
 * con selector de día. El panel Cierre del día (spec 011) entra a la izquierda de los gastos cuando exista su API.
 */
export function Corte({ sesion }: { sesion: SesionVista }) {
  const config = useConfiguracion()
  const [params, setParams] = useSearchParams()
  const [resaltado, setResaltado] = useState<string | null>(null)
  useEffect(() => {
    if (!resaltado) return
    const t = setTimeout(() => setResaltado(null), 3000)
    return () => clearTimeout(t)
  }, [resaltado])

  if (config.isPending) return <Cargando />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />

  const { hoy, zonaHoraria: zona } = config.data
  const supervisa = sesion.usuario.rol !== 'cajero'
  const dia = supervisa ? diaDeLaUrl(params.get('dia'), hoy) : hoy
  const privadaId = sesion.privadaActiva?.id
  const registrado = (g: Gasto) => setResaltado(g.id)

  // Solo se registran gastos en hoy: el alta toma la fecha y hora del servidor (D-4). El día cerrado lo dirá el cierre (011).
  const cerrado = dia === hoy ? undefined : 'Los gastos se registran con la fecha y hora de hoy. Elige hoy para registrar uno.'

  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Corte de caja' }]} />
      {supervisa ? (
        <>
          <Typography variant="h1" component="h1">Corte de caja</Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>Cierre de la caja de {sesion.privadaActiva?.nombre} y gastos en efectivo del día.</Typography>
          <Box sx={{ width: { xs: '100%', sm: 200 }, mb: 3 }}>
            <Campo
              etiqueta="Día" type="date" value={dia}
              slotProps={{ htmlInput: { max: hoy }, inputLabel: { shrink: true } }}
              // El día va en la URL para que Atrás y los enlaces al reporte (012) lo conserven.
              onChange={(e) => {
                const v = e.target.value
                if (FECHA.test(v)) setParams(v === hoy ? {} : { dia: v }, { replace: true })
              }}
            />
          </Box>
        </>
      ) : (
        <>
          <Typography variant="h1" component="h1">Gastos del día</Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            Gastos en efectivo que salen de la caja hoy, {formatoFechaConDia(hoy)}. Solo ves los que registraste tú.
          </Typography>
        </>
      )}
      {/* UX-D3: formulario de 360 px y la lista desde md; una columna por debajo. */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '360px minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
        <RegistrarGasto cerrado={cerrado} onRegistrado={registrado} />
        <ListaDeGastos dia={dia} privadaId={privadaId} zona={zona} deSupervision={supervisa} resaltado={resaltado} />
      </Box>
    </>
  )
}

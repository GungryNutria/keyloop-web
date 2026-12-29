import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useEffect, useState } from 'react'
import { Link as RouterLink, useSearchParams } from 'react-router-dom'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Ruta } from '../../componentes/Ruta'
import { formatoFechaConDia } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
import type { SesionVista } from '../../sesion/sesion'
import { useConfiguracion } from '../configuracion/datos'
import { CierreDelDia } from './CierreDelDia'
import { useCierreDia } from './datos'
import { AnuladosSinAutorizacion } from './AnuladosSinAutorizacion'
import { DineroRetenido } from './DineroRetenido'
import { EstadoDelDia } from './Etiquetas'
import type { Gasto } from './gastos'
import { ListaDeGastos } from './ListaDeGastos'
import { ReembolsosDelDia } from './ReembolsosDelDia'
import { RegistrarGasto } from './RegistrarGasto'

const FECHA = /^\d{4}-\d{2}-\d{2}$/

/** El día de `?dia=`; uno inválido o futuro vale hoy (el "hoy" es el de la privada, nunca el del navegador). */
const diaDeLaUrl = (valor: string | null, hoy: string) => (valor && FECHA.test(valor) && valor <= hoy ? valor : hoy)

/** La pantalla del reporte del día (spec 012) vive en otra rama; aquí solo se enlaza. */
const rutaDelReporte = (dia: string) => `/corte/reporte?fecha=${dia}`

/**
 * `/corte` según el rol (UX-D1). Cajero: "Gastos del día", solo los suyos y solo de hoy (Q4); nunca ve el cierre. Supervisor y
 * admin: "Corte de caja" con selector de día, el panel Cierre del día (spec 011) y la columna de Gastos.
 */
export function Corte({ sesion }: { sesion: SesionVista }) {
  const config = useConfiguracion()
  const [params, setParams] = useSearchParams()
  const [resaltado, setResaltado] = useState<string | null>(null)
  const movil = useBajoSm()
  const supervisa = sesion.usuario.rol !== 'cajero'
  const privadaId = sesion.privadaActiva?.id
  const hoyConfig = config.data?.hoy
  const dia = hoyConfig ? (supervisa ? diaDeLaUrl(params.get('dia'), hoyConfig) : hoyConfig) : ''
  const cierre = useCierreDia(dia, privadaId, supervisa && !!dia)
  useEffect(() => {
    if (!resaltado) return
    const t = setTimeout(() => setResaltado(null), 3000)
    return () => clearTimeout(t)
  }, [resaltado])

  if (config.isPending) return <Cargando />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />

  const { hoy, zonaHoraria: zona } = config.data
  const registrado = (g: Gasto) => setResaltado(g.id)
  const diaCerrado = cierre.data?.estado === 'cerrado'

  // Q3: en un día cerrado no se capturan gastos. Fuera de eso, solo en hoy: el alta toma la fecha y hora del servidor (D-4).
  const sinAlta = diaCerrado ? 'Este día ya está cerrado: no se registran gastos nuevos en él.'
    : dia === hoy ? undefined : 'Los gastos se registran con la fecha y hora de hoy. Elige hoy para registrar uno.'
  const gastos = (
    <>
      <RegistrarGasto cerrado={sinAlta} onRegistrado={registrado} />
      <ListaDeGastos dia={dia} privadaId={privadaId} zona={zona} deSupervision={supervisa} admin={sesion.usuario.rol === 'administrador'} resaltado={resaltado} />
    </>
  )

  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Corte de caja' }]} />
      {supervisa ? (
        <>
          <Typography variant="h1" component="h1">Corte de caja</Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>Cierre de la caja de {sesion.privadaActiva?.nombre} y gastos en efectivo del día.</Typography>
          <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 3, mb: 3, flexWrap: 'wrap' }}>
            <Box sx={{ width: { xs: 1, sm: 200 } }}>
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
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flex: 1, minHeight: 44 }}>
              <Box sx={{ minHeight: 44, display: 'flex', alignItems: 'center' }}>{cierre.data && <EstadoDelDia cerrado={diaCerrado} />}</Box>
              <Button component={RouterLink} to={rutaDelReporte(dia)} variant={movil ? 'text' : 'outlined'} sx={{ minHeight: 44 }}>
                {movil ? 'Ver reporte' : 'Ver reporte del día'}
              </Button>
            </Box>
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
      {supervisa ? (
        // UX-D3: Cierre (1.1fr) | Gastos (1fr) desde lg; por debajo, una columna con el Cierre primero.
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.1fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
          <CierreDelDia consulta={cierre} privada={sesion.privadaActiva?.nombre ?? ''} privadaId={privadaId} admin={sesion.usuario.rol === 'administrador'} zona={zona} />
          {/* `minmax(0, 1fr)`: sin él, una tabla ancha estira la columna y a 360 px se corta todo lo demás. */}
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4, minWidth: 0 }}>
            {gastos}
            {/* Spec 019 (UX-7, frame 23): se registran al aprobar la solicitud; aquí solo se leen. */}
            <ReembolsosDelDia reembolsos={cierre.data?.reembolsos ?? []} rol={sesion.usuario.rol} />
            <DineroRetenido filas={cierre.data?.dineroRetenido ?? []} dia={dia} />
            {/* Spec 052 (16): informativo, no suma al efectivo. */}
            <AnuladosSinAutorizacion anulados={cierre.data?.anuladosSinAutorizacion} />
          </Box>
        </Box>
      ) : (
        // UX-D3: formulario de 360 px y la lista desde md; una columna por debajo.
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '360px minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
          {gastos}
        </Box>
      )}
    </>
  )
}

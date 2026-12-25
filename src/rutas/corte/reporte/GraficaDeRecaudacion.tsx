import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { MuestraDeMetodo } from '../../../componentes/graficas/rellenos'
import { Panel } from '../../../componentes/Panel'
import { formatoMes, formatoMoneda, formatoPorcentaje } from '../../../lib/formato'
import { GraficaPorDia } from './GraficaPorDia'
import { Nota } from './piezas'
import { METODO, type Metodo, type Reporte } from './textos'

const CAMPO = { efectivo: 'efectivoCentavos', tarjeta: 'tarjetaCentavos', transferencia: 'transferenciaCentavos', en_linea: 'enLineaCentavos' } as const satisfies Record<Metodo, string>

/** Spec 037 (R-1): la recaudación del mes en columnas apiladas; la tabla de abajo trae los montos por forma de pago. */
export function GraficaDeRecaudacion({ reporte }: { reporte: Reporte }) {
  const { dias, total } = reporte.recaudacionDiaria
  const { metodos, fecha } = reporte
  const conCobros = dias.filter((d) => d.totalCentavos > 0)
  return (
    <Panel titulo={`Recaudación por día y forma de pago · ${formatoMes(fecha)}`}>
      {total.totalCentavos === 0 ? (
        <Typography variant="body2">Sin cobros en el mes.</Typography>
      ) : (
        <>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 5, rowGap: 1, mb: 2, fontSize: 14 }}>
            <Box component="span" sx={{ color: 'text.secondary' }}>De abajo hacia arriba:</Box>
            {metodos.map((m) => <span key={m}><MuestraDeMetodo clave={m} />{METODO[m]}</span>)}
          </Box>
          <GraficaPorDia
            nombre="Recaudación por día y forma de pago"
            resumen={`Recaudación por día y forma de pago: ${conCobros.map((d) => `día ${d.dia} ${formatoMoneda(d.totalCentavos)}, ${formatoPorcentaje(d.porcentajeDecimas)}`).join('; ')}`}
            dias={dias.map((d) => ({ dia: d.dia, totalCentavos: d.totalCentavos, porcentajeDecimas: d.porcentajeDecimas, segmentos: metodos.map((m) => ({ clave: m, centavos: d[CAMPO[m]] })) }))}
            fecha={fecha}
            forma="montos"
          />
          <Nota>Arriba de cada columna, el total del día; abajo, su % del total del mes. Los montos por forma de pago están en la tabla de abajo.</Nota>
        </>
      )}
    </Panel>
  )
}

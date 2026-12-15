import Box from '@mui/material/Box'
import { useId } from 'react'
import { Columnas } from '../../../componentes/graficas/Columnas'
import { Panel } from '../../../componentes/Panel'
import { formatoMoneda, formatoPorcentaje, mesAbreviado } from '../../../lib/formato'
import { useBajoSm } from '../../../lib/medidas'
import { NOTA_REDONDEO, NUM, Nota, TABLA, TOTAL } from './piezas'
import { mesLargo, type Reporte } from './textos'

const MUDO = { color: 'text.secondary', textAlign: 'right' } as const

/**
 * B5 · Gastos YTD por mes (R-4, UX-D10): tabla y columnas en el mismo bloque, la gráfica a la derecha desde `md`. Los meses
 * anteriores a los datos registrados dicen "Sin datos" y "—", sin barra; nunca $0.00.
 */
export function GastosYtd({ reporte }: { reporte: Reporte }) {
  const idTitulo = useId()
  const movil = useBajoSm()
  const { meses, totalCentavos } = reporte.gastosYtdPorMes
  return (
    <Panel titulo={`Gastos YTD por mes · ${reporte.fecha.slice(0, 4)}`} idTitulo={idTitulo}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 2fr) minmax(0, 3fr)' }, gap: 6, alignItems: 'end' }}>
        <Box component="table" aria-labelledby={idTitulo} sx={TABLA}>
          <thead>
            <tr><th scope="col" style={{ textAlign: 'left' }}>Mes</th><Box component="th" scope="col" sx={{ textAlign: 'right' }}>Gasto</Box><Box component="th" scope="col" sx={{ textAlign: 'right' }}>% del año</Box></tr>
          </thead>
          <tbody>
            {meses.map((m) => (
              <tr key={m.mes}>
                <th scope="row">{mesLargo(m.mes)}</th>
                {m.centavos === null
                  ? <><Box component="td" sx={MUDO}>Sin datos</Box><Box component="td" sx={MUDO}>—</Box></>
                  : <><Box component="td" sx={NUM}>{formatoMoneda(m.centavos)}</Box><Box component="td" sx={NUM}>{formatoPorcentaje(m.porcentajeDecimas)}</Box></>}
              </tr>
            ))}
            <Box component="tr" sx={TOTAL}>
              <th scope="row">Total YTD</th>
              <Box component="td" sx={NUM}>{formatoMoneda(totalCentavos)}</Box>
              <Box component="td" sx={NUM}>{formatoPorcentaje(totalCentavos === 0 ? null : 1000)}</Box>
            </Box>
          </tbody>
        </Box>
        <Columnas
          ancho={movil ? 340 : 520}
          barras={meses.map((m) => ({ etiqueta: mesAbreviado(m.mes), valorCentavos: m.centavos, porcentajeDecimas: m.porcentajeDecimas }))}
          pie="Porcentaje de cada mes sobre el gasto del año. Los montos están en la tabla."
        />
      </Box>
      <Nota>{NOTA_REDONDEO}</Nota>
    </Panel>
  )
}

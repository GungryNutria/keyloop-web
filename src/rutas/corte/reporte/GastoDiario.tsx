import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { Panel } from '../../../componentes/Panel'
import { formatoMes, formatoMoneda, formatoPorcentaje } from '../../../lib/formato'
import { GraficaPorDia } from './GraficaPorDia'
import { MONO, NOTA_REDONDEO, NUM, Nota, TABLA, TOTAL } from './piezas'
import type { Reporte } from './textos'

const DIA = { textAlign: 'center', width: 72 } as const

/** Spec 037 (R-4): el gasto de cada día del mes, tabla y columnas; desde `md` la gráfica va a la derecha y acompaña al desplazarse. */
export function GastoDiario({ gasto, fecha }: { gasto: Reporte['gastoDiario']; fecha: string }) {
  const idTitulo = useId()
  const { dias, totalCentavos } = gasto
  return (
    <Panel titulo={`Gasto diario del mes · ${formatoMes(fecha)}`} idTitulo={idTitulo}>
      {totalCentavos === 0 ? (
        <Typography variant="body2">Sin gastos en el mes.</Typography>
      ) : (
        <>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 2fr) minmax(0, 3fr)' }, gap: 6, alignItems: 'start' }}>
            <Box component="table" aria-labelledby={idTitulo} sx={TABLA}>
              <thead>
                <tr>
                  <Box component="th" scope="col" sx={DIA}>Día</Box>
                  <Box component="th" scope="col" sx={{ textAlign: 'right' }}>Gasto</Box>
                  <Box component="th" scope="col" sx={{ textAlign: 'right' }}>% del mes</Box>
                </tr>
              </thead>
              <tbody>
                {dias.map((d) => {
                  const esHoy = d.fecha === fecha
                  return (
                    <Box component="tr" key={d.fecha} aria-current={esHoy ? 'date' : undefined} sx={esHoy ? { bgcolor: 'rgba(56,88,144,.08)', '& > *': { fontWeight: 700 } } : undefined}>
                      <Box component="td" sx={{ ...MONO, ...DIA }}>{d.dia}</Box>
                      <Box component="td" sx={NUM}>{formatoMoneda(d.centavos)}</Box>
                      <Box component="td" sx={NUM}>{formatoPorcentaje(d.porcentajeDecimas)}</Box>
                    </Box>
                  )
                })}
                <Box component="tr" sx={TOTAL}>
                  <Box component="td" sx={DIA}>Total</Box>
                  <Box component="td" sx={NUM}>{formatoMoneda(totalCentavos)}</Box>
                  <Box component="td" sx={NUM}>{formatoPorcentaje(1000)}</Box>
                </Box>
              </tbody>
            </Box>
            <Box sx={{ minWidth: 0, position: { md: 'sticky' }, top: 24 }}>
              <GraficaPorDia
                nombre="Gráfica del gasto diario"
                resumen={`Gasto por día, porcentaje del gasto del mes: ${dias.filter((d) => d.centavos > 0).map((d) => `día ${d.dia} ${formatoPorcentaje(d.porcentajeDecimas)}`).join('; ')}`}
                dias={dias.map((d) => ({ dia: d.dia, totalCentavos: d.centavos, porcentajeDecimas: d.porcentajeDecimas, segmentos: [{ clave: 'gasto', centavos: d.centavos }] }))}
                fecha={fecha}
                forma="porcentajes"
              />
              <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>Porcentaje de cada día sobre el gasto del mes. Los montos están en la tabla.</Typography>
            </Box>
          </Box>
          <Nota>No incluye los gastos cancelados. {NOTA_REDONDEO}</Nota>
        </>
      )}
    </Panel>
  )
}

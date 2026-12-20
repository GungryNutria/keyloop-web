import Box from '@mui/material/Box'
import { useId } from 'react'
import { Panel } from '../../../componentes/Panel'
import { formatoMes, formatoMoneda, formatoPorcentaje } from '../../../lib/formato'
import { Desplazable, MONO, NOTA_REDONDEO, NUM, Nota, TABLA, TOTAL } from './piezas'
import type { Reporte } from './textos'

// AC-5 (prompt 6): la columna DÍA va centrada en el encabezado, las celdas y la fila Total, con ancho fijo.
const DIA = { textAlign: 'center', width: 104 } as const

/** B4 · Recaudación diaria MTD (R-6): del día 1 al del reporte, incluidos los días en cero; el día del reporte resaltado. */
export function Recaudacion({ reporte }: { reporte: Reporte }) {
  const idTitulo = useId()
  const { dias, total } = reporte.recaudacionDiaria
  const hoy = Number(reporte.fecha.slice(8, 10))
  // Spec 020 F2: la columna «En línea» solo si la API manda el método (hubo pagos en línea en el año, AC-20).
  const enLinea = reporte.metodos.includes('en_linea')
  const columnas = ['Efectivo', 'Tarjeta', 'Transferencia', ...(enLinea ? ['En línea'] : []), 'Total del día', '% del mes']
  return (
    <Panel titulo={`Recaudación diaria MTD · ${formatoMes(reporte.fecha)}`} idTitulo={idTitulo}>
      <Desplazable nombre="Recaudación diaria">
        <Box component="table" aria-labelledby={idTitulo} sx={{ ...TABLA, minWidth: 640 }}>
          <thead>
            <tr>
              <Box component="th" scope="col" sx={DIA}>DÍA</Box>
              {columnas.map((k) => <Box component="th" key={k} scope="col" sx={{ textAlign: 'right' }}>{k}</Box>)}
            </tr>
          </thead>
          <tbody>
            {dias.map((d) => {
              const esHoy = d.dia === hoy
              return (
                <Box component="tr" key={d.fecha} aria-current={esHoy ? 'date' : undefined} sx={esHoy ? { bgcolor: 'rgba(56,88,144,.08)', '& > *': { fontWeight: 700 } } : undefined}>
                  <Box component="td" sx={{ ...MONO, ...DIA }}>{d.dia}</Box>
                  <Box component="td" sx={NUM}>{formatoMoneda(d.efectivoCentavos)}</Box>
                  <Box component="td" sx={NUM}>{formatoMoneda(d.tarjetaCentavos)}</Box>
                  <Box component="td" sx={NUM}>{formatoMoneda(d.transferenciaCentavos)}</Box>
                  {enLinea && <Box component="td" sx={NUM}>{formatoMoneda(d.enLineaCentavos)}</Box>}
                  <Box component="td" sx={NUM}>{formatoMoneda(d.totalCentavos)}</Box>
                  <Box component="td" sx={NUM}>{formatoPorcentaje(d.porcentajeDecimas)}</Box>
                </Box>
              )
            })}
            <Box component="tr" sx={TOTAL}>
              <Box component="td" sx={DIA}>Total MTD</Box>
              <Box component="td" sx={NUM}>{formatoMoneda(total.efectivoCentavos)}</Box>
              <Box component="td" sx={NUM}>{formatoMoneda(total.tarjetaCentavos)}</Box>
              <Box component="td" sx={NUM}>{formatoMoneda(total.transferenciaCentavos)}</Box>
              {enLinea && <Box component="td" sx={NUM}>{formatoMoneda(total.enLineaCentavos)}</Box>}
              <Box component="td" sx={NUM}>{formatoMoneda(total.totalCentavos)}</Box>
              <Box component="td" sx={NUM}>{formatoPorcentaje(total.totalCentavos === 0 ? null : 1000)}</Box>
            </Box>
          </tbody>
        </Box>
      </Desplazable>
      <Nota>{NOTA_REDONDEO}</Nota>
    </Panel>
  )
}

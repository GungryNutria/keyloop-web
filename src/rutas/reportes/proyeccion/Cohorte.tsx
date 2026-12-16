import Box from '@mui/material/Box'
import { formatoNumero, formatoPorcentaje } from '../../../lib/formato'
import { NUM, Nota, TABLA, TOTAL } from '../../corte/reporte/piezas'
import { cohorte, fueraDeLaProyeccion, type Proyeccion } from '../textosProyeccion'
import { Bloque, DosColumnas } from './piezas'

/** B4 · Quiénes entran (la tabla P4 del PDF) | Supuestos, pintados tal cual desde `supuestos[]` (DV-8: una sola fuente con el PDF). */
export function CohorteYSupuestos({ proyeccion }: { proyeccion: Proyeccion }) {
  const c = cohorte(proyeccion)
  const filas: [string, number, number | null][] = [
    ['Al corriente', c.alCorriente, c.porcentajeAlCorrienteDecimas],
    ['Con 1 periodo de atraso', c.atraso, c.porcentajeAtrasoDecimas],
    ['Con algún pago atípico (más de 24 meses)', c.outliers, c.porcentajeOutliersDecimas],
  ]
  const total = c.alCorriente + c.atraso
  return (
    <DosColumnas>
      <Bloque titulo="Quiénes entran" id="proyeccion-quienes">
        <Box component="table" aria-labelledby="proyeccion-quienes" sx={TABLA}>
          <thead>
            <tr>
              <th scope="col" style={{ textAlign: 'left' }}>Cohorte</th>
              <Box component="th" scope="col" sx={{ textAlign: 'right' }}>Cantidad</Box>
              <Box component="th" scope="col" sx={{ textAlign: 'right' }}>%</Box>
            </tr>
          </thead>
          <tbody>
            {filas.map(([nombre, n, d]) => (
              <tr key={nombre}>
                <th scope="row" style={{ whiteSpace: 'normal' }}>{nombre}</th>
                <Box component="td" sx={NUM}>{formatoNumero(n)}</Box>
                <Box component="td" sx={NUM}>{formatoPorcentaje(d)}</Box>
              </tr>
            ))}
            <Box component="tr" sx={TOTAL}>
              <th scope="row">En la proyección</th>
              <Box component="td" sx={NUM}>{formatoNumero(total)}</Box>
              <Box component="td" sx={NUM}>{formatoPorcentaje(total === 0 ? null : 1000)}</Box>
            </Box>
          </tbody>
        </Box>
        <Nota>{fueraDeLaProyeccion(c.excluidos)}</Nota>
      </Bloque>
      <Bloque titulo="Supuestos" id="proyeccion-supuestos">
        <Box component="ul" sx={{ pl: 4, m: 0, fontSize: 14, display: 'grid', gap: 1.5 }}>
          {proyeccion.supuestos.map((s) => <li key={s}>{s}</li>)}
        </Box>
      </Bloque>
    </DosColumnas>
  )
}

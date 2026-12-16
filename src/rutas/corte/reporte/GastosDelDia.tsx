import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { Panel } from '../../../componentes/Panel'
import { formatoMoneda } from '../../../lib/formato'
import { Desplazable, MONO, NUM, TABLA, TOTAL } from './piezas'
import type { Reporte } from './textos'

/** B6 · Gastos del día: también los cancelados (atenuados, con el monto tachado y el estado escrito), por folio. */
export function GastosDelDia({ gastos }: { gastos: Reporte['gastosDelDia'] }) {
  const idTitulo = useId()
  return (
    <Panel titulo="Gastos del día" idTitulo={idTitulo}>
      {gastos.items.length === 0 ? (
        <Typography variant="body2">Sin gastos registrados este día.</Typography>
      ) : (
        <Desplazable nombre="Gastos del día">
          <Box component="table" aria-labelledby={idTitulo} sx={{ ...TABLA, minWidth: 640, '& th, & td': { ...TABLA['& th, & td'], textAlign: 'left' } }}>
            <thead>
              <tr>
                {['Folio', 'Hora', 'Concepto', 'Autorizó', 'Registró', 'Estado'].map((k) => <th key={k} scope="col">{k}</th>)}
                <Box component="th" scope="col" sx={{ textAlign: 'right !important' }}>Monto</Box>
              </tr>
            </thead>
            <tbody>
              {[...gastos.items].sort((a, b) => a.folio - b.folio).map((g) => {
                const cancelado = g.estado === 'cancelado'
                return (
                  <Box component="tr" key={g.folio} sx={cancelado ? { '& > *': { color: 'text.secondary' } } : undefined}>
                    <Box component="td" sx={MONO}>{g.folio}</Box>
                    <Box component="td" sx={MONO}>{g.hora}</Box>
                    <td>{g.concepto}</td>
                    <td>{g.autorizo || '—'}</td>
                    <td>{g.registradoPor.nombre}</td>
                    <td>{cancelado ? 'Cancelado' : 'Registrado'}</td>
                    <Box component="td" sx={{ ...NUM, textAlign: 'right !important', ...(cancelado ? { textDecoration: 'line-through' } : {}) }}>{formatoMoneda(g.montoCentavos)}</Box>
                  </Box>
                )
              })}
              <Box component="tr" sx={TOTAL}>
                <td colSpan={6}>Total del día (sin cancelados)</td>
                <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>{formatoMoneda(gastos.totalCentavos)}</Box>
              </Box>
            </tbody>
          </Box>
        </Desplazable>
      )}
    </Panel>
  )
}

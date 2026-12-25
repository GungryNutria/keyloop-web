import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { Panel } from '../../../componentes/Panel'
import { formatoMoneda } from '../../../lib/formato'
import { MONO, NUM, Nota, TABLA, TOTAL } from './piezas'
import { NOTA_HORAS, rangoDeHora, type Productividad } from './textos'

// A 360 las cuatro columnas caben sin desplazarse, con la letra y el margen más chicos.
const DENSA = { ...TABLA, '& th, & td': { ...TABLA['& th, & td'], px: { xs: 0.75, sm: 1.5 } } } as const
const TAMANO = { xs: 12, sm: 13 } as const
const CIFRA = { ...NUM, fontSize: TAMANO } as const

/** Spec 037 (R-2): cada hora del día con clientes, tickets y cobrado. Los clientes no se suman: el total es `clientesAtendidos`. */
export function ProductividadPorHora({ p }: { p: Productividad }) {
  const idTitulo = useId()
  return (
    <Panel titulo="Productividad hora por hora" idTitulo={idTitulo}>
      {p.horas.length === 0 ? (
        <Typography variant="body2">Sin tickets este día.</Typography>
      ) : (
        <>
          <Box component="table" aria-labelledby={idTitulo} sx={DENSA}>
            <thead>
              <tr>
                <Box component="th" scope="col" sx={{ textAlign: 'left' }}>Hora</Box>
                {['Clientes', 'Tickets', 'Cobrado'].map((k) => <Box component="th" key={k} scope="col" sx={{ textAlign: 'right' }}>{k}</Box>)}
              </tr>
            </thead>
            <tbody>
              {p.horas.map((h) => (
                <Box component="tr" key={h.hora} sx={h.tickets === 0 ? { '& > *': { color: 'text.secondary' } } : undefined}>
                  <Box component="th" scope="row" sx={{ ...MONO, fontSize: TAMANO }}>{rangoDeHora(h.hora)}</Box>
                  <Box component="td" sx={CIFRA}>{h.clientes}</Box>
                  <Box component="td" sx={CIFRA}>{h.tickets}</Box>
                  <Box component="td" sx={CIFRA}>{formatoMoneda(h.totalCentavos)}</Box>
                </Box>
              ))}
              <Box component="tr" sx={TOTAL}>
                <th scope="row">Total del día</th>
                <Box component="td" sx={CIFRA}>{p.clientesAtendidos}</Box>
                <Box component="td" sx={CIFRA}>{p.tickets}</Box>
                <Box component="td" sx={CIFRA}>{formatoMoneda(p.totalCentavos)}</Box>
              </Box>
            </tbody>
          </Box>
          <Nota>{NOTA_HORAS}</Nota>
        </>
      )}
    </Panel>
  )
}

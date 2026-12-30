import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { formatoMoneda } from '../../lib/formato'
import { cara, enLista, sumaDe, TODAS, type Piezas } from '../corte/denominaciones'
import { MONO, NUM, TABLA, TOTAL } from '../corte/reporte/piezas'
import { Renglon } from '../corte/Renglon'
import { conMenos, lineasDeLaCuenta } from './cajaInicial'

const CIFRA = { ...NUM, fontSize: 14 } as const

/** Lo contado por pieza, con su importe; las que están en cero, en un renglón. */
export function TablaDelConteo({ piezas }: { piezas: Piezas }) {
  const hay = TODAS.filter((d) => piezas[d] !== 0)
  const enCero = TODAS.filter((d) => piezas[d] === 0)
  return (
    <>
      {hay.length > 0 && (
        <Box component="table" aria-label="Billetes y monedas" sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], px: { xs: 0.5, sm: 1 }, py: 0.75 } }}>
          <thead>
            <tr>
              <Box component="th" scope="col" sx={{ textAlign: 'left' }}>Pieza</Box>
              <Box component="th" scope="col" sx={{ textAlign: 'right' }}>Cuántas</Box>
              <Box component="th" scope="col" sx={{ textAlign: 'right' }}>Importe</Box>
            </tr>
          </thead>
          <tbody>
            {hay.map((d) => (
              <tr key={d}>
                <Box component="th" scope="row" sx={{ ...MONO, fontSize: 14, textAlign: 'left' }}>{cara(d)}</Box>
                <Box component="td" sx={CIFRA}>{piezas[d]}</Box>
                <Box component="td" sx={CIFRA}>{formatoMoneda(piezas[d] * d)}</Box>
              </tr>
            ))}
            <Box component="tr" sx={TOTAL}>
              <Box component="th" scope="row" colSpan={2} sx={{ textAlign: 'left' }}>Total</Box>
              <Box component="td" sx={CIFRA}>{formatoMoneda(sumaDe(piezas))}</Box>
            </Box>
          </tbody>
        </Box>
      )}
      {enCero.length > 0 && <Typography variant="body2" sx={{ mt: 1.5, color: 'text.secondary' }}>En cero: {enLista(enCero.map(cara))}.</Typography>}
    </>
  )
}

/** De lo contado a con cuánto empezó la caja (frames 02c y 02d). Sin movimientos, solo lo contado, y nada si `guardada`, que ya lo dice arriba. */
export function CuentaDeLaCaja({ contado, neto, fecha, hoy, guardada = false }: { contado: number; neto: number; fecha: string; hoy: string; guardada?: boolean }) {
  const l = lineasDeLaCuenta(contado, neto, fecha, hoy, guardada)
  if (!l && guardada) return null
  return (
    <Box sx={{ mb: 3 }}>
      <Box component="dl" sx={{ m: 0 }}>
        <Renglon etiqueta={guardada ? 'Se contó' : 'Contaste ahora'}>{formatoMoneda(contado)}</Renglon>
        {l && <Renglon op={l.op} etiqueta={l.movido} sub={l.nota}>{formatoMoneda(l.montoCentavos)}</Renglon>}
        {l && <Renglon etiqueta={l.empezo} fuerte>{conMenos(contado - neto)}</Renglon>}
      </Box>
      {l?.explicacion && <Typography variant="body2" sx={{ mt: 1 }}>{l.explicacion}</Typography>}
    </Box>
  )
}

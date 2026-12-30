import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { formatoMoneda } from '../../lib/formato'
import { conSigno } from './AnuladosSinAutorizacion'
import { calcularPiezas, cantidadConSigno, cara, enLista, sumaDe, TODAS, type Denominacion, type Piezas } from './denominaciones'
import { MONO, NUM, TABLA, TOTAL } from './reporte/piezas'

interface Columna {
  titulo: string
  celda: (d: Denominacion) => string
  total: string
  /** En celular, con las cuatro columnas, su total se desborda; ya está arriba, en las cifras del cierre. */
  sinTotalEnCelular?: boolean
}

/** Contado, retiro, ajuste y lo que queda, por denominación; retiro y ajuste, solo si los hubo. Las que están en cero van en un renglón. */
export function TablaDePiezas({ nombre, contado, retiro, ajuste, sinQueda = false }: {
  nombre: string
  contado: Piezas
  retiro: Piezas | null
  ajuste: Piezas | null
  /** Hay algo que quien mira no ve (el ajuste, para el cajero) y «Queda» no cuadraría con las otras columnas. */
  sinQueda?: boolean
}) {
  const vistas = TODAS.filter((d) => contado[d] !== 0 || (ajuste?.[d] ?? 0) !== 0)
  const enCero = TODAS.filter((d) => !vistas.includes(d))
  const queda = calcularPiezas((d) => contado[d] - (retiro?.[d] ?? 0) + (ajuste?.[d] ?? 0))
  const columnas: Columna[] = [{ titulo: 'Contado', celda: (d) => String(contado[d]), total: formatoMoneda(sumaDe(contado)) }]
  if (retiro) columnas.push({ titulo: 'Retiro', celda: (d) => cantidadConSigno(-retiro[d]), total: conSigno(-sumaDe(retiro)), sinTotalEnCelular: !!ajuste })
  if (ajuste) columnas.push({ titulo: 'Ajuste', celda: (d) => cantidadConSigno(ajuste[d]), total: conSigno(sumaDe(ajuste)), sinTotalEnCelular: true })
  if ((retiro || ajuste) && !sinQueda) columnas.push({ titulo: 'Queda', celda: (d) => String(queda[d]), total: formatoMoneda(sumaDe(queda)) })
  return (
    <Box>
      <Box component="table" aria-label={nombre} sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], px: { xs: 0.5, sm: 1 }, py: 0.75 } }}>
        <thead>
          <tr>
            <Box component="th" scope="col" sx={{ textAlign: 'left' }}>Pieza</Box>
            {columnas.map((c) => <Box component="th" key={c.titulo} scope="col" sx={{ textAlign: 'right' }}>{c.titulo}</Box>)}
          </tr>
        </thead>
        <tbody>
          {vistas.map((d) => (
            <tr key={d}>
              <Box component="th" scope="row" sx={{ ...MONO, fontSize: 14 }}>{cara(d)}</Box>
              {columnas.map((c) => <Box component="td" key={c.titulo} sx={{ ...NUM, fontSize: 14 }}>{c.celda(d)}</Box>)}
            </tr>
          ))}
          <Box component="tr" sx={TOTAL}>
            <th scope="row">Total</th>
            {columnas.map((c) => (
              <Box component="td" key={c.titulo} sx={NUM}><Box component="span" sx={{ display: { xs: c.sinTotalEnCelular ? 'none' : 'inline', sm: 'inline' } }}>{c.total}</Box></Box>
            ))}
          </Box>
        </tbody>
      </Box>
      {enCero.length > 0 && <Typography variant="body2" sx={{ mt: 1.5, color: 'text.secondary' }}>En cero: {enLista(enCero.map(cara))}.</Typography>}
    </Box>
  )
}

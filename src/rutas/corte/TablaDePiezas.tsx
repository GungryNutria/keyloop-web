import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { formatoMoneda } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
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

/** Contado, retiro, ajuste, corrección y lo que queda, por denominación; los tres de en medio, solo si los hubo. Las que están en cero van en un renglón. */
export function TablaDePiezas({ nombre, contado, retiro, ajuste, correccion = null, sinQueda = false }: {
  nombre: string
  contado: Piezas
  retiro: Piezas | null
  ajuste: Piezas | null
  /** Spec 057: la suma de las correcciones. En celular se junta con el ajuste en «Cambio». */
  correccion?: Piezas | null
  /** Hay algo que quien mira no ve (el ajuste o la corrección, para el cajero) y «Queda» no cuadraría con las otras columnas. */
  sinQueda?: boolean
}) {
  const movil = useBajoSm()
  const vistas = TODAS.filter((d) => contado[d] !== 0 || (ajuste?.[d] ?? 0) !== 0 || (correccion?.[d] ?? 0) !== 0)
  const enCero = TODAS.filter((d) => !vistas.includes(d))
  const queda = calcularPiezas((d) => contado[d] - (retiro?.[d] ?? 0) + (ajuste?.[d] ?? 0) + (correccion?.[d] ?? 0))
  const columnas: Columna[] = [{ titulo: 'Contado', celda: (d) => String(contado[d]), total: formatoMoneda(sumaDe(contado)) }]
  if (retiro) columnas.push({ titulo: 'Retiro', celda: (d) => cantidadConSigno(-retiro[d]), total: conSigno(-sumaDe(retiro)), sinTotalEnCelular: !!ajuste || !!correccion })
  const cambio = (titulo: string, p: Piezas) => columnas.push({ titulo, celda: (d) => cantidadConSigno(p[d]), total: conSigno(sumaDe(p)), sinTotalEnCelular: true })
  if (movil && correccion) cambio('Cambio', ajuste ? calcularPiezas((d) => ajuste[d] + correccion[d]) : correccion)
  else {
    if (ajuste) cambio('Ajuste', ajuste)
    if (correccion) cambio('Corrección', correccion)
  }
  if ((retiro || ajuste || correccion) && !sinQueda) columnas.push({ titulo: 'Queda', celda: (d) => String(queda[d]), total: formatoMoneda(sumaDe(queda)) })
  // Con ajuste y corrección son seis columnas: donde no caben se juntan y, más angosto, se quitan los totales de en medio, que ya están en las cifras del cierre.
  const angosta = ajuste && correccion ? { '@container (max-width: 579px)': { '& th, & td': { px: 0.5 } }, '@container (max-width: 519px)': { '& .de-en-medio': { display: 'none' } } } : {}
  return (
    <Box sx={{ containerType: 'inline-size' }}>
      <Box component="table" aria-label={nombre} sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], px: { xs: 0.5, sm: 1 }, py: 0.75 }, ...angosta }}>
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
              <Box component="td" key={c.titulo} sx={NUM}><Box component="span" className={c.sinTotalEnCelular ? 'de-en-medio' : undefined} sx={{ display: { xs: c.sinTotalEnCelular ? 'none' : 'inline', sm: 'inline' } }}>{c.total}</Box></Box>
            ))}
          </Box>
        </tbody>
      </Box>
      {enCero.length > 0 && <Typography variant="body2" sx={{ mt: 1.5, color: 'text.secondary' }}>En cero: {enLista(enCero.map(cara))}.</Typography>}
    </Box>
  )
}

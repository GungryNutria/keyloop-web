import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { formatoMoneda } from '../../lib/formato'
import { Casilla } from './Casilla'
import { idContado } from './cierre'
import { cara, nombreDe, piezasEscritas, sumaDe, type Captura, type Denominacion } from './denominaciones'
import { MONO } from './Etiquetas'

/** Billetes o monedas: denominación, casilla e importe, con su total. */
export function GrupoDePiezas({ titulo, lista, piezas, onCambio, idFaltan, conTeclado, enfocar = false }: {
  titulo: 'Billetes' | 'Monedas'
  lista: readonly Denominacion[]
  piezas: Captura
  onCambio: (d: Denominacion, v: string) => void
  /** El texto que dice cuáles faltan, cuando ya se marcan en rojo. */
  idFaltan?: string
  conTeclado: boolean
  enfocar?: boolean
}) {
  const id = useId()
  const cuantas = piezasEscritas(piezas)
  return (
    <Box role="group" aria-labelledby={id} sx={{ minWidth: 0 }}>
      <Typography id={id} variant="subtitle2" component="h2" sx={{ mb: 1 }}>{titulo}</Typography>
      {lista.map((d) => {
        const vacia = piezas[d] === ''
        const falta = !!idFaltan && vacia
        return (
          <Box key={d} sx={{ display: 'grid', gridTemplateColumns: '64px 76px minmax(0, 1fr)', columnGap: 2, alignItems: 'center', minHeight: 50 }}>
            <Typography aria-hidden="true" sx={{ ...MONO, fontSize: 16, fontWeight: 600 }}>{cara(d)}</Typography>
            <Casilla
              id={idContado(d)} nombre={nombreDe(d)} valor={piezas[d]} onCambio={(v) => onCambio(d, v)} error={falta} describe={falta ? idFaltan : undefined}
              conTeclado={conTeclado} autoFocus={enfocar && d === lista[0]}
            />
            <Typography sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap', fontSize: 14, color: cuantas[d] ? 'text.primary' : 'text.secondary' }}>
              {vacia ? '—' : formatoMoneda(cuantas[d] * d)}
            </Typography>
          </Box>
        )
      })}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, borderTop: 1, borderColor: 'hairline', mt: 1, pt: 1.5 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>Total en {titulo.toLowerCase()}</Typography>
        <Typography sx={{ ...MONO, fontWeight: 600, whiteSpace: 'nowrap', fontSize: 14 }}>{formatoMoneda(sumaDe(cuantas, lista))}</Typography>
      </Box>
    </Box>
  )
}

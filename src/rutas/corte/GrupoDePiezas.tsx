import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { formatoMoneda } from '../../lib/formato'
import { Casilla } from './Casilla'
import { idContado } from './cierre'
import { cara, nombreDe, piezasEscritas, sumaDe, type Captura, type Denominacion, type Piezas } from './denominaciones'
import { MONO } from './Etiquetas'

/** Billetes o monedas: denominación, casilla e importe, con su total. Con `hay` se quitan de las que hay, y se dice cuando no alcanzan. */
export function GrupoDePiezas({ titulo, lista, piezas, onCambio, idFaltan, conTeclado, enfocar = false, idDe = idContado, hay }: {
  titulo: 'Billetes' | 'Monedas'
  lista: readonly Denominacion[]
  piezas: Captura
  onCambio: (d: Denominacion, v: string) => void
  /** El texto que dice cuáles faltan, cuando ya se marcan en rojo. */
  idFaltan?: string
  conTeclado: boolean
  enfocar?: boolean
  idDe?: (d: Denominacion) => string
  hay?: Piezas | null
}) {
  const id = useId()
  const cuantas = piezasEscritas(piezas)
  return (
    <Box role="group" aria-labelledby={id} sx={{ minWidth: 0 }}>
      <Typography id={id} variant="subtitle2" component="h2" sx={{ mb: 1 }}>{titulo}</Typography>
      {lista.map((d) => {
        const vacia = piezas[d] === ''
        const falta = !!idFaltan && vacia
        const pasa = !!hay && cuantas[d] > hay[d]
        const idPasa = `${idDe(d)}-error`
        return (
          <Box key={d} sx={{ display: 'grid', gridTemplateColumns: '64px 76px minmax(0, 1fr)', columnGap: 2, alignItems: 'center', minHeight: 50 }}>
            <Box aria-hidden="true">
              <Typography sx={{ ...MONO, fontSize: 16, fontWeight: 600 }}>{cara(d)}</Typography>
              {hay && <Typography sx={{ fontSize: 13, color: 'text.secondary', lineHeight: 1.2 }}>hay {hay[d]}</Typography>}
            </Box>
            <Casilla
              id={idDe(d)} nombre={hay ? `${nombreDe(d)}, hay ${hay[d]}` : nombreDe(d)} valor={piezas[d]} onCambio={(v) => onCambio(d, v)} error={falta || pasa} describe={pasa ? idPasa : falta ? idFaltan : undefined}
              conTeclado={conTeclado} autoFocus={enfocar && d === lista[0]}
            />
            {pasa ? <Typography id={idPasa} role="alert" sx={{ color: 'error.main', fontWeight: 600, fontSize: 14, textAlign: 'right' }}>Solo hay {hay[d]}</Typography> : (
              <Typography sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap', fontSize: 14, color: cuantas[d] ? 'text.primary' : 'text.secondary' }}>
                {vacia ? '—' : formatoMoneda(cuantas[d] * d)}
              </Typography>
            )}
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

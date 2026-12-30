import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { sinContar, textoSinContar } from './cierre'
import { BILLETES, calcularCaptura, MONEDAS, TODAS, type Captura } from './denominaciones'
import { GrupoDePiezas } from './GrupoDePiezas'

/** Las casillas de billetes y monedas y, abajo, lo que falta por contar. Las usan Contar la caja y Configuración › Caja. */
export function PiezasPorContar({ piezas, onCambio, onCeros, error, conTeclado, enfocar = true }: {
  piezas: Captura
  onCambio: (p: Captura) => void
  /** «Poner 0 en las vacías». */
  onCeros: (p: Captura) => void
  /** Se quiso revisar con casillas vacías: se marcan. */
  error: boolean
  conTeclado: boolean
  enfocar?: boolean
}) {
  const falta = sinContar(piezas)
  const empezo = falta.length < TODAS.length
  return (
    <>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', columnGap: 6, rowGap: 4 }}>
        {([['Billetes', BILLETES], ['Monedas', MONEDAS]] as const).map(([titulo, lista]) => (
          <GrupoDePiezas
            key={titulo} titulo={titulo} lista={lista} piezas={piezas} idFaltan={error ? 'faltan' : undefined} conTeclado={conTeclado}
            enfocar={enfocar && titulo === 'Billetes'} onCambio={(x, v) => onCambio({ ...piezas, [x]: v })}
          />
        ))}
      </Box>
      {falta.length > 0 && (empezo || error) && (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mt: 3, pt: 2, borderTop: 1, borderColor: 'hairline' }}>
          <Typography id="faltan" role={error ? 'alert' : undefined} sx={{ flex: '1 1 200px', ...(error ? { color: 'error.main' } : {}) }}>{textoSinContar(falta)}</Typography>
          {empezo && <Button variant="outlined" onClick={() => onCeros(calcularCaptura((x) => piezas[x] || '0'))} sx={{ minHeight: 44 }}>Poner 0 en las vacías</Button>}
        </Box>
      )}
    </>
  )
}

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { createContext, useContext, useState, type ReactNode } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { useAnchoMinimo } from '../lib/medidas'

// Una pantalla dentro de otra de escritorio (Importación en Configuración) no repite la banda.
const DentroDeAviso = createContext(false)

// UX-D7, "Solo escritorio": por debajo de `minimo` px la pantalla no se monta (no hace peticiones) y
// aparece este aviso. Se decide al montar: si la ventana se angosta con la pantalla ya abierta no se
// pierde nada y solo aparece una banda no bloqueante.
export function SoloEscritorio({ minimo, pantalla, children, encabezado = 1 }: { minimo: number; pantalla: string; children: ReactNode; encabezado?: 1 | 2 }) {
  const ancho = useAnchoMinimo(minimo)
  const dentro = useContext(DentroDeAviso)
  // Para qué ancho ya se vio: al pasar a otra pestaña que pide más, se decide otra vez.
  const [visto, setVisto] = useState(ancho ? minimo : null)
  if (ancho && visto !== minimo) setVisto(minimo)

  if (!ancho && visto !== minimo) {
    return (
      <Box role="region" aria-label="Solo escritorio" sx={{ maxWidth: 480, p: 5, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 }}>
        <Typography variant="h1" component={encabezado === 1 ? 'h1' : 'h2'} sx={{ mb: 2 }}>Esta pantalla es para escritorio</Typography>
        <Typography sx={{ color: 'text.secondary', mb: 3 }}>
          {pantalla} necesita una pantalla de al menos {minimo} px de ancho. Ábrela en una computadora.
        </Typography>
        <Button variant="contained" fullWidth component={EnlaceRuta} to="/" sx={{ minHeight: 48 }}>Ir a la caja</Button>
      </Box>
    )
  }
  return (
    <>
      {!ancho && !dentro && (
        <Typography role="status" variant="body2" sx={{ mb: 3, p: 2, border: 1, borderColor: 'text.primary', borderRadius: 1 }}>
          Esta pantalla es para escritorio: amplía la ventana para verla completa.
        </Typography>
      )}
      <DentroDeAviso.Provider value>{children}</DentroDeAviso.Provider>
    </>
  )
}

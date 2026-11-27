import ErrorIcon from '@mui/icons-material/Error'
import Box from '@mui/material/Box'
import { colores } from '../tema/tokens'

/** DESIGN.md, "Falta dato": ícono y texto en `falta-dato`, sin fondo ni píldora. El ícono no se anuncia; la palabra sí. */
export function FaltaDato() {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, color: colores.faltaDato, fontWeight: 600 }}>
      <ErrorIcon aria-hidden="true" sx={{ fontSize: 16 }} />
      Falta dato
    </Box>
  )
}

/** Un dato opcional vacío: "Falta dato" si la caja debe completarlo, o su texto neutro ("Sin correo") si no. */
export function VacioDeDato({ marcar, texto }: { marcar: boolean; texto: string }) {
  return marcar ? <FaltaDato /> : <Box component="span" sx={{ color: 'text.secondary' }}>{texto}</Box>
}

import Box from '@mui/material/Box'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { RELACIONES } from '../../lib/accesoPadres'
import { ID_RELACION } from './relacion'

/** Spec 028 (frames 16 y 17): «Relación con la escuela» del alta de un escolar. Obligatorio y sin opción marcada. */
export function CampoRelacion({ valor, error, onElegir }: { valor: string; error?: string; onElegir: (v: string) => void }) {
  const idEtiqueta = `${ID_RELACION}-etiqueta`
  const idAyuda = `${ID_RELACION}-ayuda`
  return (
    <Box>
      <Typography variant="subtitle2" id={idEtiqueta} sx={{ display: 'block', mb: 1, color: error ? 'error.main' : 'text.primary' }}>Relación con la escuela</Typography>
      <ToggleButtonGroup exclusive fullWidth size="small" color="primary" value={valor || null} aria-labelledby={idEtiqueta}
        // Volver a pulsar la elegida no la quita: es obligatorio.
        onChange={(_, v: string | null) => { if (v) onElegir(v) }}
        sx={{ bgcolor: 'background.paper', '& .MuiToggleButton-root': { borderColor: error ? 'error.main' : 'inputBorder', borderWidth: error ? 2 : 1 },
          // El divisor queda fino y neutro también con error (frame 17).
          '& .MuiToggleButton-root:not(:first-of-type)': { ml: 0, borderLeftWidth: 0 }, '& .MuiToggleButton-root:not(:last-of-type)': { borderRightWidth: 1, borderRightColor: 'hairline' } }}>
        {RELACIONES.map(([v, texto], i) => (
          // El foco del error va a la primera opción.
          <ToggleButton key={v} value={v} id={i === 0 ? ID_RELACION : undefined} aria-describedby={idAyuda}
            sx={{ textTransform: 'none', height: { xs: 44, md: 40 }, fontWeight: 600, color: 'text.primary' }}>{texto}</ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Typography id={idAyuda} role={error ? 'alert' : undefined} sx={{ mt: 1, fontSize: 13, color: error ? 'error.main' : 'text.secondary' }}>
        {error ?? 'Personal escolar: profesores y directores.'}
      </Typography>
    </Box>
  )
}

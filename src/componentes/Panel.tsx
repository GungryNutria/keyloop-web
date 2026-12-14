import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import { useId, type ReactNode } from 'react'
import { Tecla } from './Tecla'

/** Tarjeta blanca con título, la unidad de composición de las pantallas de administración. */
export function Panel({ titulo, idTitulo, children, destacado, ...resto }: { titulo?: string; /** Id del h2, para `aria-labelledby` de un grupo del panel. */ idTitulo?: string; children: ReactNode; destacado?: boolean; 'aria-label'?: string }) {
  return (
    <Box
      component="section"
      aria-label={titulo}
      {...resto}
      sx={{
        p: 4,
        bgcolor: 'background.paper',
        border: destacado ? 2 : 1,
        borderColor: destacado ? 'primary.main' : 'hairline',
        borderRadius: 1.5,
        boxShadow: destacado ? 8 : 'none',
        m: destacado ? 0 : '1px',
      }}
    >
      {titulo && (
        <Typography id={idTitulo} variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700, mb: 3 }}>
          {titulo}
        </Typography>
      )}
      {children}
    </Box>
  )
}

/** Confirmación "antes y después" de un cambio de configuración (capturas B5, B6, B15). */
export function PanelConfirmar({
  titulo,
  filas,
  advertencia,
  nota,
  cargando,
  error,
  onConfirmar,
  onVolver,
  textoConfirmar = 'Guardar',
  teclaEnter = true,
  sinListo,
  enfocarVolver,
}: {
  titulo: string
  filas?: [string, ReactNode][]
  /** Consecuencia que hay que leer antes de guardar; Guardar la anuncia con `aria-describedby`. */
  advertencia?: { titulo: string; cuerpo: string }
  nota: string
  cargando?: boolean
  error?: string | null
  onConfirmar: () => void
  onVolver: () => void
  textoConfirmar?: string
  /** Sin la tecla Enter cuando la acción no confirma sino que abre otro panel (SPEC 009, atajo de Eliminar). */
  teclaEnter?: boolean
  /** Falta un dato para confirmar (p. ej. un conteo que se está pidiendo): Guardar queda deshabilitado, sin spinner. */
  sinListo?: boolean
  /** Al abrir, el foco va a Volver (AC-UX-10: nunca a la acción que confirma). */
  enfocarVolver?: boolean
}) {
  const idAdvertencia = useId()
  return (
    <Panel titulo={titulo} destacado aria-label={titulo}>
      {filas?.map(([k, v]) => (
        <Typography key={k} sx={{ display: 'flex', gap: 3 }}>
          <Box component="span" sx={{ minWidth: 64, color: 'text.secondary' }}>
            {k}
          </Box>
          {v}
        </Typography>
      ))}
      {advertencia && (
        // Sin colores de cobranza: es la consecuencia del cambio, no el estado de un TAG.
        <Box role="note" id={idAdvertencia} sx={{ mt: 3, px: 3, py: 2, border: 1, borderColor: 'text.primary', borderRadius: 1 }}>
          <Typography sx={{ fontWeight: 700 }}>{advertencia.titulo}</Typography>
          <Typography>{advertencia.cuerpo}</Typography>
        </Box>
      )}
      <Typography sx={{ mt: 3 }}>{nota}</Typography>
      {error && (
        <Typography role="alert" color="error" sx={{ mt: 2 }}>
          {error}
        </Typography>
      )}
      <Box sx={{ display: 'flex', gap: 3, mt: 4, justifyContent: 'flex-end' }}>
        <Button variant="outlined" onClick={onVolver} autoFocus={enfocarVolver}>
          Volver
        </Button>
        {/* El foco inicial no va en la acción que confirma (patrón de confirmaciones, AC-UX-10). */}
        <Button variant="contained" onClick={onConfirmar} disabled={cargando || sinListo} sx={{ gap: 2 }} aria-describedby={advertencia ? idAdvertencia : undefined}>
          {cargando ? <CircularProgress size={18} color="inherit" aria-label="Guardando" /> : textoConfirmar}
          {teclaEnter && <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>}
        </Button>
      </Box>
    </Panel>
  )
}

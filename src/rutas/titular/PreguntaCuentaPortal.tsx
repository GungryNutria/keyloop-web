import Box from '@mui/material/Box'
import FormHelperText from '@mui/material/FormHelperText'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { DECISIONES, PREGUNTA, REVISA_EL_NUMERO, type CuentaPortal } from './cuentaPortal'

/** SCRUM-84: al cambiar el teléfono de quien ya usa el portal. Es la única pantalla que lo pregunta; no hay una opción marcada de antemano. */
export function PreguntaCuentaPortal({ id, valor, onCambio, error }: {
  /** Id del primer botón, para llevarle el foco. */
  id: string; valor: CuentaPortal | null; onCambio: (valor: CuentaPortal) => void; error?: string | null
}) {
  const base = useId()
  return (
    <Box>
      <Typography id={`${base}-titulo`} sx={{ fontWeight: 700 }}>{PREGUNTA}</Typography>
      <Typography id={`${base}-aviso`} variant="body2" sx={{ mt: 1, mb: 2 }}>{REVISA_EL_NUMERO}</Typography>
      <RadioGroup aria-labelledby={`${base}-titulo`} aria-describedby={error ? `${base}-error ${base}-aviso` : `${base}-aviso`} aria-required aria-invalid={!!error}
        value={valor ?? ''} onChange={(_, v) => onCambio(v as CuentaPortal)} sx={{ gap: 2, flexWrap: 'nowrap' }}>
        {DECISIONES.map(([v, texto, detalle], i) => {
          const marcado = valor === v
          return (
            <Box key={v} component="label" sx={{
              display: 'flex', alignItems: 'flex-start', gap: 2, p: marcado ? '11px' : '12px', cursor: 'pointer', borderRadius: 1.5,
              border: marcado ? 2 : 1, borderColor: marcado ? 'primary.main' : error ? 'error.main' : 'hairline',
            }}>
              <Radio value={v} size="small" sx={{ p: 0, mt: '2px' }} slotProps={{ input: { ...(i === 0 ? { id } : {}), 'aria-label': texto, 'aria-describedby': `${base}-${v}` } }} />
              <span>
                <Box component="span" sx={{ display: 'block', fontWeight: 600 }}>{texto}</Box>
                <Box component="span" id={`${base}-${v}`} sx={{ display: 'block', fontSize: 14, color: 'text.secondary' }}>{detalle}</Box>
              </span>
            </Box>
          )
        })}
      </RadioGroup>
      {error && <FormHelperText id={`${base}-error`} role="alert" error sx={{ mx: 0 }}>{error}</FormHelperText>}
    </Box>
  )
}

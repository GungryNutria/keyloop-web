import Box from '@mui/material/Box'
import TextField, { type TextFieldProps } from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useId } from 'react'

type Props = Omit<TextFieldProps, 'label' | 'variant' | 'id'> & { etiqueta: string }

// Campo con la etiqueta fija arriba (DESIGN.md, Inputs): se lee de un vistazo, no flota.
export function Campo({ etiqueta, helperText, error, slotProps, ...resto }: Props) {
  const id = useId()
  return (
    <Box>
      <Typography component="label" htmlFor={id} variant="subtitle2" sx={{ display: 'block', mb: 1, color: 'text.primary' }}>
        {etiqueta}
      </Typography>
      <TextField
        id={id}
        fullWidth
        error={error}
        helperText={helperText}
        slotProps={{ ...slotProps, formHelperText: { role: error ? 'alert' : undefined } }}
        {...resto}
      />
    </Box>
  )
}

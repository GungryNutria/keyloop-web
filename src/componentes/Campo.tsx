import Box from '@mui/material/Box'
import TextField, { type TextFieldProps } from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useId } from 'react'

type Props = Omit<TextFieldProps, 'label' | 'variant'> & { etiqueta: string }

// Campo con la etiqueta fija arriba (DESIGN.md, Inputs): se lee de un vistazo, no flota.
export function Campo({ etiqueta, helperText, error, slotProps, id: idPropio, ...resto }: Props) {
  const generado = useId()
  const id = idPropio ?? generado
  return (
    <Box>
      <Typography component="label" id={`${id}-etiqueta`} htmlFor={id} variant="subtitle2" sx={{ display: 'block', mb: 1, color: 'text.primary' }}>
        {etiqueta}
      </Typography>
      <TextField
        id={id}
        fullWidth
        error={error}
        helperText={helperText}
        slotProps={{
          ...slotProps,
          formHelperText: { role: error ? 'alert' : undefined, ...(slotProps?.formHelperText as object | undefined) },
          // El selector de MUI no es un input: se nombra con la etiqueta de arriba.
          ...(resto.select ? { select: { ...(slotProps as { select?: object } | undefined)?.select, labelId: `${id}-etiqueta` } } : {}),
        }}
        {...resto}
      />
    </Box>
  )
}

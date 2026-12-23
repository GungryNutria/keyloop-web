import Visibility from '@mui/icons-material/Visibility'
import VisibilityOff from '@mui/icons-material/VisibilityOff'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import { useState, type ComponentProps } from 'react'
import { Campo } from './Campo'

type Props = { etiqueta: string; error?: string; readOnly?: boolean } & Omit<ComponentProps<typeof Campo>, 'etiqueta' | 'error' | 'type'>

/** Campo de contraseña con el botón de ojo para mostrarla u ocultarla. */
export function CampoClave({ etiqueta, error, helperText, readOnly, ...resto }: Props) {
  const [visible, setVisible] = useState(false)
  return (
    <Campo
      etiqueta={etiqueta}
      type={visible ? 'text' : 'password'}
      error={!!error}
      helperText={error ?? helperText}
      slotProps={{
        htmlInput: { readOnly },
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton edge="end" aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${etiqueta.toLowerCase()}`} aria-pressed={visible} onClick={() => setVisible((v) => !v)}>
                {visible ? <VisibilityOff aria-hidden="true" /> : <Visibility aria-hidden="true" />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
      {...resto}
    />
  )
}

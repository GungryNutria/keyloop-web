import Switch, { type SwitchProps } from '@mui/material/Switch'
import { colores } from '../tema/tokens'

/**
 * Interruptor de encendido/apagado (spec 021, maquetas 01, 05 y 13): pista llena en los dos estados para que el apagado se distinga
 * del fondo (contraste no textual ≥ 3:1 con `inputBorder`); encendido en `primary`. Mantiene el rol `switch` de MUI.
 */
export function Interruptor({ sx, ...resto }: SwitchProps) {
  return (
    <Switch
      disableRipple
      {...resto}
      sx={[{
        width: 40, height: 22, p: 0, overflow: 'visible',
        '& .MuiSwitch-switchBase': {
          p: '3px', color: colores.surface,
          '&.Mui-checked': { transform: 'translateX(18px)', color: colores.surface, '& + .MuiSwitch-track': { bgcolor: colores.primary, opacity: 1 } },
          '&.Mui-disabled + .MuiSwitch-track': { opacity: 0.4 },
          '&.Mui-disabled .MuiSwitch-thumb': { color: colores.surface },
          '&.Mui-focusVisible + .MuiSwitch-track': { outline: `2px solid ${colores.focus}`, outlineOffset: 2 },
        },
        // El área que se toca mide 66 × 44 aunque se vea de 40 × 22 (AC-UX-87, 44 px en pantallas táctiles).
        '& .MuiSwitch-input': { top: -11, height: 44 },
        '& .MuiSwitch-thumb': { width: 16, height: 16, boxShadow: 'none' },
        '& .MuiSwitch-track': { borderRadius: 11, bgcolor: colores.inputBorder, opacity: 1 },
      }, ...(Array.isArray(sx) ? sx : [sx])]}
    />
  )
}

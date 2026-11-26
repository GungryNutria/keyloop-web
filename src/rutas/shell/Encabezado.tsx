import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import InputBase from '@mui/material/InputBase'
import { useState, type RefObject } from 'react'
import { Tecla } from '../../componentes/Tecla'
import { colores } from '../../tema/tokens'

// Encabezado de 56 px: la búsqueda siempre visible (DESIGN.md) y el acceso al mapa de atajos.
// La búsqueda real llega con T-24; aquí solo es el campo, con su foco y su pista.
export function Encabezado({ busqueda, onAtajos }: { busqueda: RefObject<HTMLInputElement | null>; onAtajos: () => void }) {
  const [texto, setTexto] = useState('')
  return (
    <Box
      component="header"
      sx={{
        height: 56,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 4,
        px: 6,
        bgcolor: 'background.paper',
        borderBottom: 1,
        borderColor: 'hairline',
      }}
    >
      <Box
        role="search"
        sx={{
          flex: 1,
          maxWidth: 640,
          height: 36,
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          px: 3,
          border: 1,
          borderColor: 'inputBorder',
          borderRadius: 1.5,
          bgcolor: 'background.paper',
          '&:focus-within': { outline: `2px solid ${colores.focus}`, outlineOffset: 0, borderColor: colores.focus },
        }}
      >
        <InputBase
          inputRef={busqueda}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setTexto('')
          }}
          placeholder="Buscar por nombre, TAG, placas, teléfono, unidad o folio"
          inputProps={{ 'aria-label': 'Buscar', spellCheck: false, autoComplete: 'off' }}
          sx={{ flex: 1, fontSize: 15 }}
        />
        <Tecla>Ctrl K</Tecla>
      </Box>
      <Button variant="outlined" onClick={onAtajos} sx={{ gap: 2, color: 'text.primary', borderColor: 'inputBorder' }}>
        Atajos <Tecla>?</Tecla>
      </Button>
    </Box>
  )
}

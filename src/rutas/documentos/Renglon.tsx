import MoreVertIcon from '@mui/icons-material/MoreVert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import { useId, useState, type ReactNode } from 'react'
import { FALTA, IconoDeEstado, TOCA } from './piezas'

// Spec 048: en la ficha manda lo que mide la tarjeta (su contenedor), no la ventana. Si mide menos, las acciones van debajo.
const TARJETA_ANCHA = '@container (min-width: 480px)'

/** Un documento, para subir o para firmar: su estado, qué dice y qué se puede hacer. */
export function Renglon({ nombre, idFoco, titulo, nota, listo, falta, enFicha, detalle, acciones, children }: {
  nombre: string; idFoco: string; titulo: string; /** Junto al título. */ nota?: string; listo: boolean
  /** Dice «· Falta» junto al título. */
  falta: boolean
  enFicha: boolean; detalle: ReactNode; acciones?: ReactNode; children?: ReactNode
}) {
  return (
    <Box role="group" aria-label={nombre} sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 3, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
      <Box sx={{ display: 'flex', flexDirection: enFicha ? 'column' : { xs: 'column', sm: 'row' }, alignItems: enFicha ? 'stretch' : { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between', flexWrap: enFicha ? 'nowrap' : { sm: 'wrap' }, gap: enFicha ? 0 : 3, ...(enFicha ? { [TARJETA_ANCHA]: { flexDirection: 'row', alignItems: 'center', gap: 2 } } : {}) }}>
        {/* Con letra muy grande las acciones bajan, en vez de partir las palabras. */}
        <Box sx={{ display: 'flex', gap: 2, minWidth: 0, ...(enFicha ? {} : { flex: { sm: '1 1 10em' } }) }}>
          <IconoDeEstado listo={listo} />
          <Box sx={{ minWidth: 0 }}>
            <Box id={idFoco} tabIndex={-1} sx={{ outline: 'none', overflowWrap: 'anywhere' }}><strong>{titulo}</strong>{falta && <Box component="span" sx={FALTA}> · Falta</Box>}{nota && <Box component="span" sx={{ color: 'error.main', fontWeight: 600 }}> · {nota}</Box>}</Box>
            <Box sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>{detalle}</Box>
          </Box>
        </Box>
        {acciones && <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: enFicha ? 0 : 2, alignItems: 'center', flexShrink: 0, ...(enFicha ? { ml: 6, [TARJETA_ANCHA]: { ml: 0, flexWrap: 'nowrap' } } : { '& .MuiButton-root': { flex: { xs: 1, sm: 'none' }, minWidth: 'max-content', whiteSpace: 'nowrap' } }) }}>{acciones}</Box>}
      </Box>
      {children}
    </Box>
  )
}

export const Accion = ({ etiqueta, enFicha, apagado, principal, onClick, children }: { etiqueta?: string; enFicha: boolean; apagado: boolean; principal?: boolean; onClick: () => void; children: ReactNode }) => (
  <Button variant={enFicha ? 'text' : principal ? 'contained' : 'outlined'} aria-label={etiqueta} disabled={apagado} onClick={onClick} sx={{ ...TOCA, ...(enFicha ? { px: 2 } : {}) }}>{children}</Button>
)

export function Reemplazar({ que, enFicha, apagado, onElegir }: { que: string; enFicha: boolean; apagado: boolean; onElegir: (x: 'fotos' | 'pdf') => void }) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  const id = useId()
  const elegir = (x: 'fotos' | 'pdf') => { setAncla(null); onElegir(x) }
  return (
    <>
      <Button id={id} variant={enFicha ? 'text' : 'outlined'} aria-label={`Reemplazar ${que}`} aria-haspopup="menu" aria-expanded={!!ancla} disabled={apagado} onClick={(e) => setAncla(e.currentTarget)} sx={{ ...TOCA, ...(enFicha ? { px: 2 } : {}) }}>Reemplazar</Button>
      <Menu anchorEl={ancla} open={!!ancla} onClose={() => setAncla(null)} slotProps={{ list: { 'aria-labelledby': id } }}>
        <MenuItem onClick={() => elegir('fotos')} sx={TOCA}>Tomar fotos</MenuItem>
        <MenuItem onClick={() => elegir('pdf')} sx={TOCA}>Subir PDF</MenuItem>
      </Menu>
    </>
  )
}

export function MasAcciones({ que, apagado, onEliminar }: { que: string; apagado: boolean; onEliminar: () => void }) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  return (
    <>
      <IconButton aria-label={`Más acciones de ${que}`} aria-haspopup="menu" aria-expanded={!!ancla} disabled={apagado} onClick={(e) => setAncla(e.currentTarget)} sx={{ width: 44, height: 44, color: 'text.primary' }}><MoreVertIcon aria-hidden="true" fontSize="small" /></IconButton>
      <Menu anchorEl={ancla} open={!!ancla} onClose={() => setAncla(null)}>
        <MenuItem onClick={() => { setAncla(null); onEliminar() }} sx={{ ...TOCA, color: 'error.main' }}>Eliminar</MenuItem>
      </Menu>
    </>
  )
}

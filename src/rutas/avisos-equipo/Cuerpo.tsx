import CampaignIcon from '@mui/icons-material/CampaignOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState, type MouseEvent, type ReactNode } from 'react'
import { colores } from '../../tema/tokens'
import { largo } from './textos'

/** El texto va como texto, con sus saltos de línea. Uno con muchos renglones se desplaza: el botón nunca sale de la pantalla. */
export const COMO_SE_ESCRIBIO = { whiteSpace: 'pre-line', overflowWrap: 'anywhere' } as const
const SE_DESPLAZA = { maxHeight: '40vh', overflowY: 'auto' } as const
const renglones = (t: string) => t.split('\n').length
/** Con más renglones que estos puede desplazarse, y tiene que poderse con el teclado. */
const conTeclado = (t: string) => (renglones(t) > 6 ? { tabIndex: 0 } : {})

interface Props { titulo: string; texto: string; autor: string; cuenta?: string | null }
interface Accion { onEntendido: (e: MouseEvent) => void }

/** Con el ratón o el dedo, el foco se queda donde estaba. Un Enter que se dejó oprimido no cierra los que siguen. */
const SIN_MOVER_EL_FOCO = {
  onMouseDown: (e: MouseEvent) => e.preventDefault(),
  onKeyDown: (e: { key: string; repeat: boolean; preventDefault: () => void }) => { if (e.key === 'Enter' && e.repeat) e.preventDefault() },
}

const ALTO_DEL_BOTON = 44

/** Desde 1024 px, y la vista previa de «Nuevo aviso», que no lleva acción. */
export function CuerpoDelAviso({ titulo, texto, autor, cuenta, onEntendido }: Props & Partial<Accion>) {
  return (
    <Box sx={{ bgcolor: 'background.paper', borderRadius: 1.5, overflow: 'hidden', border: `1px solid ${colores.rail}`, boxShadow: '0 12px 32px rgba(22, 28, 38, 0.28)' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 4, py: 1.5, bgcolor: 'rail.main', color: '#FFFFFF' }}>
        <CampaignIcon aria-hidden="true" sx={{ fontSize: 22 }} />
        <Typography noWrap sx={{ fontWeight: 600 }}>Aviso de {autor}</Typography>
        {cuenta && <Typography variant="body2" sx={{ ml: 'auto', flexShrink: 0 }}>{cuenta}</Typography>}
      </Box>
      <Box sx={{ px: 4, py: 3 }}>
        <Typography sx={{ fontSize: 18, fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{titulo}</Typography>
        <Typography {...conTeclado(texto)} sx={{ mt: 1, fontSize: 16, ...COMO_SE_ESCRIBIO, ...SE_DESPLAZA }}>{texto}</Typography>
        <Box sx={{ mt: 3, display: 'flex', justifyContent: 'flex-end' }}>
          {onEntendido
            ? <Button variant="contained" {...SIN_MOVER_EL_FOCO} onClick={onEntendido} sx={{ minHeight: ALTO_DEL_BOTON }}>Entendido</Button>
            : <Box aria-hidden="true" sx={{ px: 4, height: ALTO_DEL_BOTON, display: 'grid', placeItems: 'center', borderRadius: 1.5, bgcolor: 'primary.main', color: '#FFFFFF', fontWeight: 600 }}>Entendido</Box>}
        </Box>
      </Box>
    </Box>
  )
}

const LARGO = 90
const DOS_RENGLONES = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } as const

/** Por debajo de 1024 px: sin franja, y un texto largo se abre con «Ver todo», para tapar lo menos posible. */
export function AvisoCompacto({ titulo, texto, autor, cuenta, onEntendido }: Props & Accion): ReactNode {
  const [abierto, setAbierto] = useState<string | null>(null)
  const recortado = abierto !== texto && (largo(texto) > LARGO || renglones(texto) > 2)
  return (
    <Box sx={{ bgcolor: 'background.paper', borderRadius: 1.5, border: `1px solid ${colores.rail}`, borderTopWidth: 4, boxShadow: '0 8px 24px rgba(22, 28, 38, 0.28)', pl: 3, pr: 2, pt: 2, pb: 1.5 }}>
      <Typography sx={{ fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{titulo}</Typography>
      <Typography {...(recortado ? {} : conTeclado(texto))} sx={{ mt: 0.5, lineHeight: 1.35, ...COMO_SE_ESCRIBIO, ...(recortado ? DOS_RENGLONES : SE_DESPLAZA) }}>{texto}</Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
        <Typography variant="body2" noWrap sx={{ color: 'text.secondary', mr: 'auto' }}>{autor}{cuenta && ` · ${cuenta}`}</Typography>
        {recortado && (
          <Button variant="text" onMouseDown={SIN_MOVER_EL_FOCO.onMouseDown} sx={{ px: 2, minHeight: ALTO_DEL_BOTON, flexShrink: 0 }}
            // El botón se va: si se llegó con el teclado, el foco pasa al que queda.
            onClick={(e) => { if (document.activeElement === e.currentTarget) (e.currentTarget.nextElementSibling as HTMLElement).focus(); setAbierto(texto) }}>
            Ver todo
          </Button>
        )}
        <Button variant="contained" {...SIN_MOVER_EL_FOCO} onClick={onEntendido} sx={{ minHeight: ALTO_DEL_BOTON, flexShrink: 0 }}>Entendido</Button>
      </Box>
    </Box>
  )
}

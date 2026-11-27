import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { NavLink } from 'react-router-dom'
import { atajoPorId } from '../../lib/atajos'
import { seccionesDe } from '../../sesion/navegacion'
import { ROL_ETIQUETA, type SesionVista } from '../../sesion/sesion'
import { alturas, colores } from '../../tema/tokens'
import { useContadorBandeja } from '../solicitudes/datos'
import { SelectorPrivada } from './SelectorPrivada'

interface Props {
  sesion: SesionVista
  selectorAbierto: boolean
  onAbrirSelector: () => void
  onCerrarSelector: () => void
  onSalir: () => void
  onCambiarContrasena: () => void
}

const foco = { '&:focus-visible': { outline: `2px solid ${colores.railText}`, outlineOffset: 2 } }

// Riel fijo de 232 px (DESIGN.md): privada activa arriba, navegación por rol y el usuario al pie.
export function Riel({ sesion, selectorAbierto, onAbrirSelector, onCerrarSelector, onSalir, onCambiarContrasena }: Props) {
  const { usuario } = sesion
  const pendientes = useContadorBandeja(sesion)
  return (
    <Box
      component="nav"
      aria-label="Principal"
      sx={{
        width: alturas.rail,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'rail.main',
        color: 'rail.text',
        px: 3,
        py: 3,
      }}
    >
      {sesion.privadaActiva && (
        <>
          <Typography id="privada-activa-etiqueta" sx={{ fontSize: 13, color: colores.railTextMuted, mb: 1 }}>
            Privada activa
          </Typography>
          <SelectorPrivada sesion={sesion} abierto={selectorAbierto} onAbrir={onAbrirSelector} onCerrar={onCerrarSelector} />
        </>
      )}

      <Box component="ul" sx={{ listStyle: 'none', m: 0, mt: 3, p: 0, display: 'grid', gap: 0.5 }}>
        {seccionesDe(usuario.rol).map((s) => {
          const tecla = s.atajo ? atajoPorId(s.atajo)?.teclas[0] : undefined
          return (
            <li key={s.id}>
              <Box
                component={NavLink}
                to={s.ruta}
                end={s.ruta === '/'}
                sx={{
                  ...foco,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  height: 40,
                  px: 3,
                  borderRadius: 1.5,
                  color: 'inherit',
                  textDecoration: 'none',
                  '&:hover': { bgcolor: colores.railBlock },
                  '&.active': { bgcolor: colores.railActive },
                }}
              >
                <span>
                  {s.etiqueta}
                  {s.id === 'solicitudes' && pendientes > 0 && (<Box component="span" sx={{ ml: 2, px: 1.5, borderRadius: 3, bgcolor: colores.railText, color: colores.rail, fontSize: 13, fontWeight: 700 }}>{pendientes}<Box component="span" sx={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}> por autorizar</Box></Box>)}
                </span>
                {tecla && <Typography component="span" sx={{ fontSize: 13, color: colores.railTextMuted }}>{tecla}</Typography>}
              </Box>
            </li>
          )
        })}
      </Box>

      <Box sx={{ mt: 'auto', px: 3, fontSize: 14 }}>
        <Typography sx={{ fontSize: 14 }}>
          {usuario.nombre} · {ROL_ETIQUETA[usuario.rol]}
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 4 }}>
          <Button variant="text" onClick={onCambiarContrasena} sx={{ ...foco, p: 0, minWidth: 0, height: 28, color: colores.railTextMuted, fontWeight: 400 }}>
            Cambiar contraseña
          </Button>
          <Button variant="text" onClick={onSalir} sx={{ ...foco, p: 0, minWidth: 0, height: 28, color: colores.railTextMuted, fontWeight: 400 }}>
            Salir
          </Button>
        </Box>
        <Typography sx={{ fontSize: 13, color: colores.railTextMuted }}>Keyloop</Typography>
      </Box>
    </Box>
  )
}

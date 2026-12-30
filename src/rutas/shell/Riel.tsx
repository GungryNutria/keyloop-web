import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { Logo } from '../../componentes/Logo'
import { Link, useLocation } from 'react-router-dom'
import { useBajoSm } from '../../lib/medidas'
import { atajoPorId } from '../../lib/atajos'
import { seccionesDe } from '../../sesion/navegacion'
import { ROL_ETIQUETA, type SesionVista } from '../../sesion/sesion'
import { alturas, colores, pagoEnLinea } from '../../tema/tokens'
import { useAlertasAbiertas } from '../pagos/datos'
import { useContadorBandeja } from '../solicitudes/datos'
import { SelectorPrivada } from './SelectorPrivada'
import { useLogoEstado } from './useLogo'
import { useVersionLogo } from './versionLogo'

export interface PropsRiel {
  sesion: SesionVista
  selectorAbierto: boolean
  onAbrirSelector: () => void
  onCerrarSelector: () => void
  onSalir: () => void
  onCambiarContrasena: () => void
}

interface PropsContenido extends PropsRiel {
  /** En el cajón de móvil y tableta: filas táctiles, sin teclas y con "Solo escritorio". */
  cajon?: boolean
  /** El cajón se cierra al elegir una sección. */
  onElegir?: () => void
}

// Qué fila del riel está activa (UX-D10): la sección de la raíz de la ruta. La ficha, la unidad, el cobro, el
// ticket y el alta son de Caja. `page` solo en la pantalla misma; dentro de una pantalla hija, `true`.
const DE_CAJA = /^\/(titular|unidad|alta|ticket)(\/|$)/
function actividad(ruta: string, pathname: string): 'page' | 'true' | undefined {
  if (pathname === ruta) return 'page'
  if (ruta === '/') return DE_CAJA.test(pathname) ? 'true' : undefined
  // Los avisos al equipo no llevan entrada propia: se llega desde su tarjeta en Inicio (spec 056).
  if (ruta === '/inicio') return /^\/avisos-equipo(\/|$)/.test(pathname) ? 'true' : undefined
  return pathname.startsWith(`${ruta}/`) ? 'page' : undefined
}

const foco = { '&:focus-visible': { outline: `2px solid ${colores.railText}`, outlineOffset: 2 } }

/** Lo que lleva el riel y también el cajón (UX-D7: el mismo componente, solo cambia el contenedor). */
export function ContenidoRiel({ sesion, selectorAbierto, onAbrirSelector, onCerrarSelector, onSalir, onCambiarContrasena, cajon, onElegir }: PropsContenido) {
  const { usuario } = sesion
  const pendientes = useContadorBandeja(sesion)
  const alertas = useAlertasAbiertas(sesion)
  const movil = useBajoSm()
  const { pathname } = useLocation()
  const privada = sesion.privadaActiva
  const { url: logoPropio, cargando: cargandoLogo } = useLogoEstado('color', !!privada?.tieneLogo, useVersionLogo(), privada?.id)
  const accion = (f: () => void) => () => { onElegir?.(); f() }
  return (
    <>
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
          const tecla = !cajon && s.atajo ? atajoPorId(s.atajo)?.teclas[0] : undefined
          const soloEscritorio = cajon && movil && s.soloEscritorioBajo !== undefined
          return (
            <li key={s.id}>
              <Box
                component={Link}
                to={s.ruta}
                className={actividad(s.ruta, pathname) ? 'active' : undefined}
                aria-current={actividad(s.ruta, pathname)}
                onClick={onElegir}
                sx={{
                  ...foco,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  minHeight: cajon ? 48 : 40,
                  height: cajon ? undefined : 40,
                  py: cajon ? 1 : 0,
                  px: 3,
                  borderRadius: 1.5,
                  color: 'inherit',
                  textDecoration: 'none',
                  '&:hover': { bgcolor: colores.railBlock },
                  '&.active': { bgcolor: colores.railActive, fontWeight: 700, boxShadow: `inset 3px 0 0 ${colores.railText}` }, // UX-D9: negrita y barra de 3 px, no solo color
                }}
              >
                <span>
                  {s.etiqueta}
                  {soloEscritorio && <Typography component="span" sx={{ display: 'block', fontSize: 13, color: colores.railTextMuted }}>Solo escritorio</Typography>}
                  {s.id === 'solicitudes' && pendientes > 0 && (<Box component="span" sx={{ position: 'relative', ml: 2, px: 1.5, borderRadius: 3, bgcolor: colores.railText, color: colores.rail, fontSize: 13, fontWeight: 700 }}>{pendientes}<Box component="span" sx={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}> por autorizar</Box></Box>)}
                  {/* Spec 020 F2 (frame 12): las alertas abiertas del pago en línea, en rojo. */}
                  {s.id === 'pagos-en-linea' && alertas > 0 && (<Box component="span" sx={{ position: 'relative', ml: 2, px: 1.5, borderRadius: 3, bgcolor: pagoEnLinea.alertaRiel.bg, color: pagoEnLinea.alertaRiel.ink, fontSize: 13, fontWeight: 700 }}>{alertas}<Box component="span" sx={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}> {alertas === 1 ? 'alerta abierta' : 'alertas abiertas'}</Box></Box>)}
                </span>
                {tecla && <Typography component="span" sx={{ fontSize: 13, color: colores.railTextMuted }}>{tecla}</Typography>}
              </Box>
            </li>
          )
        })}
      </Box>

      <Box sx={{ mt: 'auto', px: 3, fontSize: 14, ...(cajon ? { pt: 3, borderTop: 1, borderColor: colores.railBlockBorder } : {}) }}>
        <Box sx={{ mb: 2 }}>
          {/* Logo propio de la privada si lo tiene (AC-8); si no, el de InnovAccess. Mientras llega, una placa vacía: no se pinta uno equivocado. */}
          {cargandoLogo
            ? <Box sx={{ display: 'inline-block', width: 64, height: 44, bgcolor: 'background.paper', borderRadius: 1.5 }} />
            : <Logo alto={32} placa={{ pad: '6px 8px' }} src={logoPropio ?? undefined} alt={privada?.nombre} />}
        </Box>
        <Typography sx={{ fontSize: 14 }}>
          {usuario.nombre} · {ROL_ETIQUETA[usuario.rol]}
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 4, ...(cajon ? { flexDirection: 'column', alignItems: 'flex-start' } : {}) }}>
          <Button variant="text" onClick={accion(onCambiarContrasena)} sx={{ ...foco, p: 0, minWidth: 0, height: cajon ? 44 : 28, justifyContent: 'flex-start', color: colores.railTextMuted, fontWeight: 400 }}>
            Cambiar contraseña
          </Button>
          <Button variant="text" onClick={accion(onSalir)} sx={{ ...foco, p: 0, minWidth: 0, height: cajon ? 44 : 28, justifyContent: 'flex-start', color: colores.railTextMuted, fontWeight: 400 }}>
            Salir
          </Button>
        </Box>
      </Box>
    </>
  )
}

// Riel fijo de 232 px (DESIGN.md), de 1024 px en adelante: privada activa arriba, navegación por rol y el usuario al pie.
export function Riel(props: PropsRiel) {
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
      <ContenidoRiel {...props} />
    </Box>
  )
}

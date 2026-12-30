import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import MenuIcon from '@mui/icons-material/Menu'
import SearchIcon from '@mui/icons-material/Search'
import Badge from '@mui/material/Badge'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Typography from '@mui/material/Typography'
import type { RefObject } from 'react'
import { Tecla } from '../../componentes/Tecla'
import { useBajoMd, useBajoSm } from '../../lib/medidas'
import type { SesionVista } from '../../sesion/sesion'
import { colores } from '../../tema/tokens'
import { useContadorBandeja } from '../solicitudes/datos'
import { Buscador } from './Buscador'
import { PlacaLogo } from './PlacaLogo'

export const ID_CAJON = 'cajon-principal'

interface Props {
  busqueda: RefObject<HTMLInputElement | null>
  onAtajos: () => void
  sesion: SesionVista
  cajonAbierto: boolean
  onAbrirCajon: () => void
  /** Móvil: el campo de búsqueda ocupa la barra. */
  buscando: boolean
  onBuscando: (abierta: boolean) => void
  botonMenu: RefObject<HTMLButtonElement | null>
  botonBuscar: RefObject<HTMLButtonElement | null>
  /** Alto de ventana menor a 500 px: la barra se desplaza con el contenido. */
  fija: boolean
  /** Caja e Inicio: en móvil la búsqueda viene abierta en una fila bajo la barra, que conserva el menú y la privada. */
  busquedaAparte: boolean
  onVerEnLaLista: (q: string) => void
}

// Escritorio: encabezado de 56 px con la búsqueda siempre visible (DESIGN.md) y el acceso al mapa de atajos.
// Por debajo de 1024 px (UX-D7): barra superior de 56 px con menú, placa y nombre de la privada, y búsqueda.
export function Encabezado(props: Props) {
  return useBajoMd() ? <BarraSuperior {...props} /> : <EncabezadoEscritorio busqueda={props.busqueda} onAtajos={props.onAtajos} onVerEnLaLista={props.onVerEnLaLista} />
}

function EncabezadoEscritorio({ busqueda, onAtajos, onVerEnLaLista }: Pick<Props, 'busqueda' | 'onAtajos' | 'onVerEnLaLista'>) {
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
      <Buscador campo={busqueda} onVerEnLaLista={onVerEnLaLista} />
      <Button variant="outlined" onClick={onAtajos} sx={{ gap: 2, color: 'text.primary', borderColor: 'inputBorder' }}>
        Atajos <Tecla>?</Tecla>
      </Button>
    </Box>
  )
}

const enBarra = { color: 'rail.text', '&:focus-visible': { outline: `2px solid ${colores.railText}`, outlineOffset: 2 } }

function BarraSuperior({ busqueda, sesion, cajonAbierto, onAbrirCajon, buscando, onBuscando, botonMenu, botonBuscar, fija, busquedaAparte, onVerEnLaLista }: Props) {
  const movil = useBajoSm()
  const pendientes = useContadorBandeja(sesion)
  const privada = sesion.privadaActiva
  const nombreMenu = pendientes > 0 ? `Abrir menú, ${pendientes} ${pendientes === 1 ? 'solicitud' : 'solicitudes'} por autorizar` : 'Abrir menú'

  const campoAparte = movil && busquedaAparte
  return (
    <>
    <Box
      component="header"
      sx={{
        height: 56,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        px: 2,
        pt: 'env(safe-area-inset-top)',
        boxSizing: 'content-box',
        bgcolor: 'rail.main',
        color: 'rail.text',
        position: fija ? 'relative' : 'static',
      }}
    >
      {movil && buscando && !campoAparte ? (
        <>
          <IconButton aria-label="Cerrar búsqueda" ref={botonBuscar as RefObject<HTMLButtonElement>} onClick={() => onBuscando(false)} sx={enBarra}>
            <ArrowBackIcon aria-hidden="true" />
          </IconButton>
          <Buscador campo={busqueda} onVerEnLaLista={onVerEnLaLista} movil onCerrar={() => onBuscando(false)} />
        </>
      ) : (
        <>
          <IconButton
            ref={botonMenu as RefObject<HTMLButtonElement>}
            aria-label={nombreMenu}
            aria-expanded={cajonAbierto}
            aria-controls={ID_CAJON}
            aria-haspopup="dialog"
            onClick={onAbrirCajon}
            sx={enBarra}
          >
            <Badge
              // Sin pendientes, nada: MUI deja un «0» invisible que no está en el nombre del botón. Sin tope: con «99+» tampoco coincidiría.
              badgeContent={pendientes || null}
              max={Infinity}
              slotProps={{ badge: { 'aria-hidden': true } as object }}
              sx={{ '& .MuiBadge-badge': { bgcolor: colores.railText, color: colores.rail, fontWeight: 700 } }}
            >
              <MenuIcon aria-hidden="true" />
            </Badge>
          </IconButton>
          {privada && <PlacaLogo privada={privada} />}
          <Typography noWrap sx={{ fontWeight: 600, flex: movil ? 1 : '0 1 auto', minWidth: 0, maxWidth: movil ? undefined : 200 }}>
            {privada?.nombre}
          </Typography>
          {movil ? (
            <IconButton aria-label={campoAparte ? 'Ir a la búsqueda' : 'Buscar'} ref={botonBuscar as RefObject<HTMLButtonElement>} onClick={() => onBuscando(true)} sx={enBarra}>
              <SearchIcon aria-hidden="true" />
            </IconButton>
          ) : (
            <Buscador campo={busqueda} onVerEnLaLista={onVerEnLaLista} />
          )}
        </>
      )}
    </Box>
    {campoAparte && (
      <Box sx={{ flexShrink: 0, display: 'flex', alignItems: 'center', px: 2, pb: 2, bgcolor: 'rail.main' }}>
        <Buscador campo={busqueda} onVerEnLaLista={onVerEnLaLista} movil topResultados={112} />
      </Box>
    )}
    </>
  )
}

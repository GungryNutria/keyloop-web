import DirectionsCarIcon from '@mui/icons-material/DirectionsCar'
import HomeIcon from '@mui/icons-material/Home'
import PersonIcon from '@mui/icons-material/Person'
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong'
import Box from '@mui/material/Box'
import type { ReactNode } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { AvisosProvider } from '../componentes/Avisos'
import { Logo } from '../componentes/Logo'
import { useBajoSm } from '../lib/medidas'
import { colores } from '../tema/tokens'
import { titularActivo, type Yo } from './api'
import { PieResidente } from './aviso-privacidad/PieResidente'

// ShellResidente (spec de diseño 020, Breakpoints). xs: barra con logo y privada, y los 4 destinos abajo (64 px).
// sm y md: los 4 destinos en la barra superior; md añade el nombre del titular. Contenido hasta 1200 px en md.

export const RUTA_BASE = '/residente'
/** Spec 023: la página pública del aviso y la re-aceptación (con sesión). */
export const RUTA_AVISO = `${RUTA_BASE}/aviso-privacidad`
export const RUTA_ACEPTAR_AVISO = `${RUTA_AVISO}/aceptar`
/** Spec 025: los términos y condiciones del portal (pública, como el aviso). Spec 020 F2: Pagar y el regreso del pago. */
export const RUTA_TERMINOS = `${RUTA_BASE}/terminos`
export const RUTA_PAGAR = `${RUTA_BASE}/pagar`
export const rutaDelPago = (id: string) => `${RUTA_BASE}/pagos/${id}`

/**
 * A dónde va una sesión: primero los documentos (el aviso, spec 023, y los términos y condiciones, spec 025; la misma re-aceptación para
 * los dos, como el orden de la API), después elegir titular y, si no, Inicio.
 */
export function destinoDe(yo: Pick<Yo, 'titularActivoId' | 'avisoPrivacidad' | 'terminos'>): string {
  if (faltanDocumentos(yo)) return RUTA_ACEPTAR_AVISO
  return yo.titularActivoId ? RUTA_BASE : `${RUTA_BASE}/elegir`
}

/** ¿Le falta aceptar el aviso o los términos vigentes? (las dos compuertas 409 de la API). */
export const faltanDocumentos = (yo: Pick<Yo, 'avisoPrivacidad' | 'terminos'>): boolean => !yo.avisoPrivacidad.aceptado || !yo.terminos.aceptado

const DESTINOS = [
  { texto: 'Inicio', ruta: RUTA_BASE, Icono: HomeIcon, activo: (p: string) => p === RUTA_BASE || p.startsWith(`${RUTA_BASE}/tags/`) || p === RUTA_PAGAR || p.startsWith(`${RUTA_BASE}/pagos/`) },
  { texto: 'Tickets', ruta: `${RUTA_BASE}/tickets`, Icono: ReceiptLongIcon },
  { texto: 'Vehículos', ruta: `${RUTA_BASE}/vehiculos`, Icono: DirectionsCarIcon },
  { texto: 'Perfil', ruta: `${RUTA_BASE}/perfil`, Icono: PersonIcon },
] as const

const esActivo = (d: (typeof DESTINOS)[number], pathname: string) => ('activo' in d ? d.activo(pathname) : pathname.startsWith(d.ruta))

const textoBarra = { fontSize: 14, color: colores.railTextMuted, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 } as const

/**
 * Barra del riel con el logo de InnovAccess en su placa blanca. Sin `yo` (elegir titular) no hay navegación. `accion` va a la derecha
 * (spec 023: «Entrar al portal» en la página pública del aviso).
 */
export function BarraResidente({ yo, navegacion, accion }: { yo: Yo | null; navegacion: boolean; accion?: ReactNode }) {
  const bajoSm = useBajoSm()
  const { pathname } = useLocation()
  const t = yo ? titularActivo(yo) : null
  const unidad = t?.unidad ? `Unidad ${t.unidad}` : ''
  return (
    <Box component="header" sx={{ height: 56, flexShrink: 0, bgcolor: 'rail.main', color: 'rail.text', display: 'flex', alignItems: 'center', gap: 3, px: { xs: 4, sm: 6 } }}>
      <Logo alto={24} placa={{ pad: '4px 6px' }} />
      {bajoSm || !navegacion ? (
        t && (
          <Box sx={textoBarra}>
            <Box component="strong" sx={{ display: 'block', color: 'rail.text', fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.privada.nombre}</Box>
            {unidad}
          </Box>
        )
      ) : (
        <>
          <Box component="nav" aria-label="Secciones" sx={{ display: 'flex', gap: 1, ml: { sm: 2, md: 6 }, height: 56, alignSelf: 'stretch' }}>
            {DESTINOS.map((d) => {
              const activo = esActivo(d, pathname)
              return (
                <Box
                  key={d.ruta}
                  component={Link}
                  to={d.ruta}
                  aria-current={activo ? 'page' : undefined}
                  sx={{
                    display: 'flex', alignItems: 'center', gap: 2, px: { sm: 3, md: 4 }, color: 'rail.text', fontWeight: 600, textDecoration: 'none',
                    borderBottom: '3px solid', borderColor: activo ? '#FFFFFF' : 'transparent', bgcolor: activo ? colores.railActive : 'transparent',
                  }}
                >
                  <d.Icono aria-hidden="true" sx={{ fontSize: 20 }} />
                  {d.texto}
                </Box>
              )
            })}
          </Box>
          {t && (
            <Box sx={{ ...textoBarra, ml: 'auto', textAlign: 'right' }}>
              <Box component="strong" sx={{ display: 'block', color: 'rail.text', fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {/* md: quién eres; sm: solo la privada */}
                <Box component="span" sx={{ display: { sm: 'none', md: 'inline' } }}>{t.nombre}</Box>
                <Box component="span" sx={{ display: { sm: 'inline', md: 'none' } }}>{t.privada.nombre}</Box>
              </Box>
              <Box component="span" sx={{ display: { sm: 'none', md: 'inline' } }}>{t.privada.nombre} · {unidad}</Box>
              <Box component="span" sx={{ display: { sm: 'inline', md: 'none' } }}>{t.unidad ?? ''}</Box>
            </Box>
          )}
        </>
      )}
      {accion && <Box sx={{ ml: 'auto' }}>{accion}</Box>}
    </Box>
  )
}

function NavInferior() {
  const { pathname } = useLocation()
  return (
    <Box
      component="nav"
      aria-label="Secciones"
      sx={{ position: 'sticky', bottom: 0, zIndex: 2, height: 64, flexShrink: 0, bgcolor: 'background.paper', borderTop: 1, borderColor: 'hairline', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)' }}
    >
      {DESTINOS.map((d) => {
        const activo = esActivo(d, pathname)
        return (
          <Box
            key={d.ruta}
            component={Link}
            to={d.ruta}
            aria-current={activo ? 'page' : undefined}
            sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 0.5, fontSize: 12, fontWeight: 600, textDecoration: 'none', color: activo ? 'primary.main' : 'text.secondary' }}
          >
            <Box component="span" sx={{ px: 4.5, py: 0.5, lineHeight: 0, borderRadius: 3.5, bgcolor: activo ? '#E3E8F3' : 'transparent' }}>
              <d.Icono aria-hidden="true" sx={{ fontSize: 24 }} />
            </Box>
            {d.texto}
          </Box>
        )
      })}
    </Box>
  )
}

/** Marco de las pantallas con sesión y titular. */
export function ShellResidente({ yo }: { yo: Yo }) {
  const bajoSm = useBajoSm()
  return (
    <AvisosProvider>
      <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100dvh' }}>
        <BarraResidente yo={yo} navegacion />
        <Box component="main" sx={{ flex: 1, width: '100%', maxWidth: { md: 1200 }, mx: 'auto', p: { xs: 4, sm: 6 }, display: 'grid', gap: { xs: 3, sm: 4 }, alignContent: 'start' }}>
          <Outlet />
        </Box>
        <PieResidente />
        {bajoSm && <NavInferior />}
      </Box>
    </AvisosProvider>
  )
}

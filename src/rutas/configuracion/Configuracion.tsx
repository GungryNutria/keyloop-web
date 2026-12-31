import Box from '@mui/material/Box'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'
import { Link, Navigate, useParams } from 'react-router-dom'
import { SinPermiso } from '../../componentes/Estados'
import { Ruta } from '../../componentes/Ruta'
import { SoloEscritorio } from '../../componentes/SoloEscritorio'
import type { SesionVista } from '../../sesion/sesion'
import { Caja } from './Caja'
import { Ciclos } from './Ciclos'
import { Cobranza } from './Cobranza'
import { Domicilios } from './domicilios/Domicilios'
import { Importacion } from './Importacion'
import { Logo } from './Logo'
import { Precios } from './Precios'
import { Promos } from './Promos'
import { Ticket } from './Ticket'
import { Privadas } from './Privadas'
import { Usuarios } from './Usuarios'

const PESTANAS = [
  { id: 'precios', etiqueta: 'Precios' },
  // Spec 024 (D-1): después de Precios.
  { id: 'promos', etiqueta: 'Promos' },
  { id: 'ciclos', etiqueta: 'Ciclos' },
  { id: 'cobranza', etiqueta: 'Cobranza' },
  // SCRUM-82: se abre en celular, como Domicilios.
  { id: 'caja', etiqueta: 'Caja' },
  { id: 'logo', etiqueta: 'Logo' },
  { id: 'ticket', etiqueta: 'Ticket' },
  { id: 'domicilios', etiqueta: 'Domicilios' },
  { id: 'usuarios', etiqueta: 'Usuarios' },
  { id: 'privadas', etiqueta: 'Privadas' },
  { id: 'importar', etiqueta: 'Importar' },
] as const

const SUBTITULO: Record<string, (privada: string, empresa: string) => string> = {
  precios: () => 'Todo lo de esta pantalla es de esta privada; no cambia las otras privadas.',
  promos: () => 'Todo lo de esta pantalla es de esta privada; no cambia las otras privadas.',
  ciclos: () => 'Todo lo de esta pantalla es de esta privada; no cambia las otras privadas.',
  cobranza: () => 'Todo lo de esta pantalla es de esta privada; no cambia las otras privadas.',
  caja: (p) => `El dinero con el que empieza la caja de ${p}. No cambia las otras privadas.`,
  logo: () => 'El logo de la empresa lo usan todas las privadas que no tienen uno propio.',
  ticket: () => 'El espacio publicitario es de esta privada; no cambia las otras privadas.',
  domicilios: (p) => `Las colonias, calles, edificios y departamentos de ${p}. De aquí salen las listas de la caja.`,
  usuarios: (_p, e) => `Los usuarios son de la empresa ${e}; aquí se les asignan privadas.`,
  privadas: (_p, e) => `Las privadas son de ${e}. Dar de alta una no cambia la privada que estás usando.`,
  importar: () => 'Sube domicilios, titulares, vehículos, TAGs o el historial de pagos de un Excel o CSV; antes de guardar ves qué pasaría.',
}

// FX-14 y FX-15: configuración de la privada activa, en pestañas. Solo el administrador (AC-56).
export function Configuracion({ sesion }: { sesion: SesionVista }) {
  const { pestana } = useParams()
  if (sesion.usuario.rol !== 'administrador') return <SinPermiso pantalla="Configuración" quien="del administrador" rol={sesion.usuario.rol} />
  const privada = sesion.privadaActiva?.nombre ?? ''
  // La pestaña se llamaba «Calles» hasta la spec 058 (E4).
  if (pestana === 'calles') return <Navigate to="/configuracion/domicilios" replace />
  if (!PESTANAS.some((p) => p.id === pestana)) return <Navigate to="/configuracion/precios" replace />
  const id = pestana as (typeof PESTANAS)[number]['id']
  const etiqueta = PESTANAS.find((p) => p.id === id)!.etiqueta

  return (
    <SoloEscritorio minimo={id === 'caja' || id === 'domicilios' ? 0 : 600} pantalla="La configuración">
      <Ruta tramos={[{ etiqueta: 'Configuración', a: '/configuracion' }, { etiqueta }]} />
      <Typography variant="h1" component="h1">Configuración · {etiqueta}</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
        {SUBTITULO[id]?.(privada, sesion.empresa?.nombre ?? '')}
      </Typography>
      <Tabs value={id} aria-label="Configuración" variant="scrollable" scrollButtons={false} sx={{ mb: 4, minHeight: 36, '& .MuiTab-root': { minHeight: { xs: 44, md: 36 }, textTransform: 'none', fontSize: 15 } }}>
        {PESTANAS.map((p) => (
          <Tab key={p.id} value={p.id} label={p.etiqueta} component={Link} to={`/configuracion/${p.id}`} />
        ))}
      </Tabs>
      <Box>
        {id === 'precios' && <Precios />}
        {id === 'promos' && <Promos />}
        {id === 'ciclos' && <Ciclos />}
        {id === 'cobranza' && <Cobranza />}
        {id === 'caja' && <Caja key={sesion.privadaActiva?.id} sesion={sesion} />}
        {id === 'logo' && <Logo sesion={sesion} />}
        {id === 'ticket' && <Ticket />}
        {id === 'domicilios' && <Domicilios key={sesion.privadaActiva?.id} />}
        {id === 'usuarios' && <Usuarios sesion={sesion} />}
        {id === 'privadas' && <Privadas />}
        {id === 'importar' && <SoloEscritorio minimo={1024} pantalla="La importación" encabezado={2}><Importacion privada={privada} /></SoloEscritorio>}
      </Box>
    </SoloEscritorio>
  )
}

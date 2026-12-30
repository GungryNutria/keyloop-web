// Maqueta de SCRUM-46 T1: la barra de Reportes. No es código de la app (ver spec/reportes-secciones.md).
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Ruta } from '/src/componentes/Ruta.tsx'

const SA = ['supervisor', 'administrador']
const PESTANAS = [
  { id: 'dia', etiqueta: 'Día', roles: SA },
  { id: 'mes', etiqueta: 'Mes', roles: SA, futura: true },
  { id: 'anio', etiqueta: 'Año', roles: SA, futura: true },
  { id: 'proyeccion', etiqueta: 'Proyección', roles: SA },
  { id: 'tickets', etiqueta: 'Tickets', roles: ['cajero', ...SA] },
  { id: 'sin-telefono', etiqueta: 'Titulares sin teléfono', roles: SA },
]
const visibles = (rol) => PESTANAS.filter((p) => p.roles.includes(rol) && (!p.futura || window.MAQUETA?.conMesYAnio))

export const InicioReportes = ({ sesion }) => <Navigate to={`/reportes/${visibles(sesion.usuario.rol)[0].id}`} replace />
export const ReporteMudado = () => <Navigate to={{ pathname: '/reportes/dia', search: useLocation().search }} replace />

export function Reportes({ sesion, id, children }) {
  const mias = visibles(sesion.usuario.rol)
  const actual = mias.find((p) => p.id === id)
  if (!actual) return children // «sin permiso», como hoy: sin ruta ni pestañas
  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Reportes' }, { etiqueta: actual.etiqueta }]} />
      {mias.length > 1 && (
        <Tabs value={id} aria-label="Reportes" variant="scrollable" scrollButtons={false}
          sx={{ mb: 3, minHeight: { xs: 44, md: 36 }, '& .MuiTab-root': { minHeight: { xs: 44, md: 36 }, minWidth: { xs: 44, md: 64 }, px: { xs: 3, md: 4 }, textTransform: 'none', fontSize: 15 } }}>
          {mias.map((p) => <Tab key={p.id} value={p.id} label={p.etiqueta} component={Link} to={`/reportes/${p.id}`} />)}
        </Tabs>
      )}
      {children}
    </>
  )
}

import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Ruta } from '../../componentes/Ruta'
import type { Rol, SesionVista } from '../../sesion/sesion'

const SA: readonly Rol[] = ['supervisor', 'administrador']

/**
 * Las secciones de Reportes, en orden (SCRUM-46): de aquí salen las pestañas y a dónde lleva `/reportes` según el rol. Para agregar una,
 * su renglón aquí y su ruta `reportes/<id>` en `router.tsx`.
 */
const PESTANAS = [
  { id: 'dia', etiqueta: 'Día', roles: SA },
  { id: 'mes', etiqueta: 'Mes', roles: SA },
  { id: 'anio', etiqueta: 'Año', roles: SA },
  { id: 'proyeccion', etiqueta: 'Proyección', roles: SA },
  { id: 'tickets', etiqueta: 'Tickets', roles: ['cajero', ...SA] },
  { id: 'sin-telefono', etiqueta: 'Titulares sin teléfono', roles: SA },
] as const satisfies readonly { id: string; etiqueta: string; roles: readonly Rol[] }[]

const pestanasDe = (rol: Rol) => PESTANAS.filter((p) => (p.roles as readonly Rol[]).includes(rol))

/** `/reportes`: la primera pestaña que ve el rol. */
export function InicioReportes({ sesion }: { sesion: SesionVista }) {
  return <Navigate to={`/reportes/${pestanasDe(sesion.usuario.rol)[0]!.id}`} replace />
}

/** `/corte/reporte`, donde vivía el reporte del día. Es permanente: la plantilla de WhatsApp registrada en Meta trae esa dirección fija. */
export function ReporteMudado() {
  return <Navigate to={{ pathname: '/reportes/dia', search: useLocation().search }} replace />
}

/** La ruta y la barra de pestañas, arriba de la pantalla de cada sección. Con una sola pestaña (cajero) no hay barra. */
export function Reportes({ sesion, id, children }: { sesion: SesionVista; id: (typeof PESTANAS)[number]['id']; children: ReactNode }) {
  const pestanas = pestanasDe(sesion.usuario.rol)
  const actual = pestanas.find((p) => p.id === id)
  // La pantalla dice «Sin permiso», sin ruta ni pestañas.
  if (!actual) return children
  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Reportes' }, { etiqueta: actual.etiqueta }]} />
      {pestanas.length > 1 && (
        <Tabs
          value={id} aria-label="Reportes" variant="scrollable" scrollButtons={false}
          // La barra lleva el mismo alto mínimo que sus pestañas: con 36 fijo, en celular recorta las de 44.
          sx={{
            mb: 3, minHeight: { xs: 44, md: 36 },
            '& .MuiTab-root': { minHeight: { xs: 44, md: 36 }, minWidth: { xs: 44, md: 64 }, px: { xs: 3, md: 4 }, textTransform: 'none', fontSize: 15 },
          }}
        >
          {pestanas.map((p) => <Tab key={p.id} value={p.id} label={p.etiqueta} component={Link} to={`/reportes/${p.id}`} />)}
        </Tabs>
      )}
      {children}
    </>
  )
}

import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'
import { SinPermiso } from '../componentes/Estados'
import { Ruta } from '../componentes/Ruta'
import { SECCIONES } from '../sesion/navegacion'
import { ROL_ETIQUETA, type Rol, type SesionVista } from '../sesion/sesion'

const quienEs = (roles: readonly Rol[]) =>
  roles.length === 1 ? `del ${ROL_ETIQUETA[roles[0]!].toLowerCase()}` : `de ${roles.map((r) => ROL_ETIQUETA[r].toLowerCase()).join(' y ')}`

// Sección del riel cuya pantalla todavía no existe: respeta el permiso del rol (también por enlace
// directo) y dice con honestidad que aún no está. Cada pantalla real reemplaza a esta con su tarea.
export function Seccion({ id, sesion, children }: { id: string; sesion: SesionVista; children?: ReactNode }) {
  const seccion = SECCIONES.find((s) => s.id === id)
  if (!seccion) return null
  if (!seccion.roles.includes(sesion.usuario.rol)) {
    return <SinPermiso pantalla={seccion.etiqueta} quien={quienEs(seccion.roles)} rol={sesion.usuario.rol} />
  }
  if (children) return <>{children}</>
  return (
    <>
      <Ruta tramos={[{ etiqueta: seccion.etiqueta }]} />
      <Typography variant="h1" component="h1" sx={{ mb: 2 }}>
        {seccion.etiqueta}
      </Typography>
      <Typography sx={{ color: 'text.secondary' }}>Esta pantalla todavía no está disponible.</Typography>
    </>
  )
}

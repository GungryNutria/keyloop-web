import type { Rol } from './sesion'

export interface SeccionDelRiel {
  id: string
  etiqueta: string
  ruta: string
  /** Id del atajo en lib/atajos.ts, si tiene. */
  atajo?: string
  roles: readonly Rol[]
  /** Por debajo de este ancho la pantalla es solo de escritorio y el cajón lo dice (UX-D7). */
  soloEscritorioBajo?: number
}

const CSA: readonly Rol[] = ['cajero', 'supervisor', 'administrador']

// Secciones del riel y quién las ve (matriz de la spec 001: "solo aparece lo que el rol puede usar").
export const SECCIONES: readonly SeccionDelRiel[] = [
  { id: 'caja', etiqueta: 'Caja', ruta: '/', atajo: 'buscar', roles: CSA },
  { id: 'cobranza', etiqueta: 'Cobranza', ruta: '/cobranza', atajo: 'cobranza', roles: CSA },
  { id: 'solicitudes', etiqueta: 'Solicitudes', ruta: '/solicitudes', atajo: 'solicitudes', roles: CSA },
  { id: 'corte', etiqueta: 'Corte de turno', ruta: '/corte', atajo: 'corte', roles: CSA },
  { id: 'carga', etiqueta: 'Carga al panel', ruta: '/carga', roles: ['supervisor', 'administrador'], soloEscritorioBajo: 600 },
  { id: 'reportes', etiqueta: 'Reportes', ruta: '/reportes', roles: CSA },
  { id: 'configuracion', etiqueta: 'Configuración', ruta: '/configuracion', roles: ['administrador'], soloEscritorioBajo: 600 },
  { id: 'plataforma', etiqueta: 'Plataforma', ruta: '/plataforma', roles: ['operador'], soloEscritorioBajo: 600 },
]

export const seccionesDe = (rol: Rol) => SECCIONES.filter((s) => s.roles.includes(rol))

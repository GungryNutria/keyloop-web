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
/** Spec 020 F2 (T-7): quién tiene `pago.ver` en la matriz de keyloop-api (supervisor y administrador; el cajero no). */
export const ROLES_PAGO_VER: readonly Rol[] = ['supervisor', 'administrador']

// Secciones del riel y quién las ve (matriz de la spec 001: "solo aparece lo que el rol puede usar").
export const SECCIONES: readonly SeccionDelRiel[] = [
  // Spec 056: sección aparte; Caja conserva `/`.
  { id: 'inicio', etiqueta: 'Inicio', ruta: '/inicio', roles: CSA },
  { id: 'caja', etiqueta: 'Caja', ruta: '/', atajo: 'buscar', roles: CSA },
  { id: 'solicitudes', etiqueta: 'Solicitudes', ruta: '/solicitudes', atajo: 'solicitudes', roles: CSA },
  { id: 'corte', etiqueta: 'Corte de caja', ruta: '/corte', atajo: 'corte', roles: CSA },
  // Spec 020 F2 (frame 12): entrada propia entre «Corte de caja» y «Carga al panel», con el número de alertas abiertas.
  { id: 'pagos-en-linea', etiqueta: 'Pagos en línea', ruta: '/pagos-en-linea', roles: ROLES_PAGO_VER },
  { id: 'carga', etiqueta: 'Carga al panel', ruta: '/carga', roles: ['supervisor', 'administrador'], soloEscritorioBajo: 600 },
  // Spec 041: `inventario.gestionar` en la matriz de keyloop-api. También en celular.
  { id: 'inventario', etiqueta: 'Inventario', ruta: '/inventario', roles: ['supervisor', 'administrador'] },
  { id: 'reportes', etiqueta: 'Reportes', ruta: '/reportes', roles: CSA },
  { id: 'configuracion', etiqueta: 'Configuración', ruta: '/configuracion', roles: ['administrador'], soloEscritorioBajo: 600 },
]

export const seccionesDe = (rol: Rol) => SECCIONES.filter((s) => s.roles.includes(rol))

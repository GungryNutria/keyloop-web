import type { components } from '../../api/tipos'
import { formatoFecha, formatoFechaHora } from '../../lib/formato'
import type { Rol } from '../../sesion/sesion'

// Spec 056 (E4): avisos del administrador para el equipo. Textos y reglas, sin DOM.

export type Aviso = components['schemas']['AvisoDto']
export type MiAviso = components['schemas']['MiAvisoDto']
export type CuerpoAviso = components['schemas']['CrearAvisoDto']

export const TOPE_TITULO = 60
export const TOPE_TEXTO = 280

export const ROLES: readonly { rol: Rol; varios: string }[] = [
  { rol: 'cajero', varios: 'Cajeros' }, { rol: 'supervisor', varios: 'Supervisores' }, { rol: 'administrador', varios: 'Administradores' },
]

/** Como cuenta la API: por caracteres, no por unidades de JavaScript (un emoji es uno, y `maxLength` lo contaría como dos). */
export const largo = (t: string) => [...t].length
export const recortar = (t: string, tope: number) => (largo(t) > tope ? [...t].slice(0, tope).join('') : t)

/** «todos», «cajeros» o «cajeros y supervisores». */
export function paraQuien(roles: readonly Rol[]): string {
  const suyos = ROLES.filter((r) => roles.includes(r.rol)).map((r) => r.varios.toLowerCase())
  return suyos.length === ROLES.length ? 'todos' : suyos.join(' y ')
}

/** «hasta hoy, 19:00» o «hasta 1 ene 2027, 23:59». */
export function hastaCuando(fin: string, hoy: string | undefined, zona: string | undefined): string {
  const [dia, hora] = formatoFechaHora(fin, zona).split(', ')
  return `hasta ${hoy && dia === formatoFecha(hoy) ? 'hoy' : dia}, ${hora}`
}

/**
 * Los que faltan de leer, en el orden de la API (del más antiguo al más nuevo). `vistos`: los que ya se tocaron aquí, aunque la API todavía no lo sepa.
 * No le sale a quien lo publicó; la API manda su nombre, no su id.
 */
export const porLeer = (avisos: readonly MiAviso[] | undefined, vistos: ReadonlySet<string>, yo: string): MiAviso[] =>
  (avisos ?? []).filter((a) => !a.entendido && !vistos.has(a.id) && a.autor !== yo)

// --- captura ---

export interface Captura {
  titulo: string; texto: string; roles: Rol[]
  programar: boolean
  inicio: { fecha: string; hora: string }
  fin: { fecha: string; hora: string }
}
export type CampoDeAviso = 'titulo' | 'texto' | 'roles' | 'inicio' | 'fin'
export type ErroresDeAviso = Partial<Record<CampoDeAviso, string>>

const junta = (x: { fecha: string; hora: string }) => (x.fecha && x.hora ? `${x.fecha}T${x.hora.slice(0, 5)}` : null)

/** Fecha y hora de pared en la zona de la privada, como las pide la API: «2026-12-29T17:20». Se comparan como texto. */
export const horaLocal = (instante: Date, zona: string): string =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(instante).replace(' ', 'T')

export const cuerpoDelAviso = (c: Captura): CuerpoAviso => ({
  titulo: c.titulo.trim(), texto: c.texto.trim(), roles: c.roles, fin: junta(c.fin)!, ...(c.programar ? { inicio: junta(c.inicio) } : {}),
})

/** `ahora`: `horaLocal`. Si lo que ya pasó es el fin de uno que empieza ahora, lo dice la API con su reloj. */
export function validarAviso(c: Captura, ahora: string): ErroresDeAviso {
  const e: ErroresDeAviso = {}
  if (!c.titulo.trim()) e.titulo = 'Escribe el título.'
  if (!c.texto.trim()) e.texto = 'Escribe el texto.'
  if (!c.roles.length) e.roles = 'Elige al menos un rol.'
  const [inicio, fin] = [c.programar ? junta(c.inicio) : null, junta(c.fin)]
  if (c.programar && !inicio) e.inicio = 'Elige la fecha y la hora.'
  else if (inicio && inicio < ahora) e.inicio = 'Esa hora ya pasó. Elige otra o publícalo ahora.'
  if (!fin) e.fin = 'Elige la fecha y la hora.'
  else if (inicio && fin <= inicio) e.fin = 'Termina antes de empezar. Cambia la fecha o la hora.'
  return e
}

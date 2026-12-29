import { useQuery } from '@tanstack/react-query'
import { api } from '../api/cliente'
import { comoErrorDeApi, errorDeRed } from '../api/errores'
import type { components } from '../api/tipos'
import { borrarAltaEnCurso } from '../lib/altaEnCurso'

export type SesionVista = components['schemas']['SesionVistaDto']
export type Rol = SesionVista['usuario']['rol']

export const claveSesion = ['sesion'] as const

export const ROL_ETIQUETA: Record<Rol, string> = {
  cajero: 'Cajero',
  supervisor: 'Supervisor',
  administrador: 'Administrador',
}

interface Resultado<T> {
  data?: T
  error?: unknown
  response: Response
}

// Cualquier fallo de red o de la API sale como ErrorDeApi, con el mensaje en español de la API.
export async function exigir<T>(llamada: Promise<Resultado<T>>): Promise<T> {
  let r: Resultado<T>
  try {
    r = await llamada
  } catch {
    throw errorDeRed()
  }
  if (!r.response.ok) throw comoErrorDeApi(r.response.status, r.error)
  return r.data as T
}

/** Quién está entrando (GET /sesion). `null` = no hay sesión (401). */
export async function pedirSesion(): Promise<SesionVista | null> {
  let r: Resultado<SesionVista>
  try {
    r = await api.GET('/api/v1/sesion')
  } catch {
    throw errorDeRed()
  }
  if (r.response.status === 401) return null
  if (!r.response.ok) throw comoErrorDeApi(r.response.status, r.error)
  return r.data as SesionVista
}

export const entrar = (usuario: string, contrasena: string) =>
  exigir(api.POST('/api/v1/sesion', { body: { usuario, contrasena } }))

// Un alta a medio cobrar no pasa a otra privada ni a otra sesión.
export const elegirPrivada = (privadaId: string) => {
  borrarAltaEnCurso()
  return exigir(api.PUT('/api/v1/sesion/privada', { body: { privadaId } }))
}

export const cambiarContrasena = (actual: string, nueva: string) =>
  exigir(api.PUT('/api/v1/sesion/contrasena', { body: { actual, nueva } }))

export const salir = () => {
  borrarAltaEnCurso()
  return exigir(api.DELETE('/api/v1/sesion'))
}

export function useSesion() {
  return useQuery({ queryKey: claveSesion, queryFn: pedirSesion, retry: false, staleTime: Infinity })
}

// La última privada que usó cada usuario viene preseleccionada al elegir (FX-27). Es solo comodidad.
const claveUltima = (usuarioId: string) => `keyloop.ultimaPrivada.${usuarioId}`

export function ultimaPrivada(usuarioId: string): string | null {
  try {
    return localStorage.getItem(claveUltima(usuarioId))
  } catch {
    return null
  }
}

export function recordarPrivada(usuarioId: string, privadaId: string): void {
  try {
    localStorage.setItem(claveUltima(usuarioId), privadaId)
  } catch {
    // sin almacenamiento: solo no se preselecciona
  }
}

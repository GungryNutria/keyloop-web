import { claveDeAlta, guardarDelHistorial, leerDelHistorial } from '../../lib/altaEnCurso'
import type { EstadoDelCobro, PorCobrar } from './porCobrar'

// Para las pruebas: arma y lee el `state` del cobro como lo hacen las pantallas. Sin sesión en la prueba, la clave va vacía.

export function estadoDelCobro(x: object | null, usuarioId = '', privadaId = ''): EstadoDelCobro | null {
  if (!x) return null
  const { sustituye, reponer, ...dato } = x as EstadoDelCobro & PorCobrar
  return { ...(sustituye ? { sustituye } : {}), ...(reponer ? { reponer } : {}), ...(Object.keys(dato).length ? { ref: guardarDelHistorial(claveDeAlta(usuarioId, privadaId), dato) } : {}) }
}

export const loPorCobrar = (state: unknown, usuarioId = '', privadaId = '') => leerDelHistorial<PorCobrar>(claveDeAlta(usuarioId, privadaId), (state as EstadoDelCobro | null)?.ref)

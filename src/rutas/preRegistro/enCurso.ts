import { useState } from 'react'
import { guardarAltaEnCurso, leerAltaEnCurso } from '../../lib/altaEnCurso'
import type { AltaPayload, BorradorAlta } from '../alta/datos'

// Spec 051: el único punto por donde un pre-registro pasa de Caja al alta, del alta al cobro y de regreso. En el historial del navegador va solo una
// referencia al azar; los datos se guardan en `lib/altaEnCurso` (por usuario y privada, y se borran al salir), con esa referencia como su entrada.

/** Lo único que un pre-registro deja en el historial. */
export interface EstadoRetomada { retomada: string }

export const referenciaDe = (state: unknown): string | null => {
  const r = (state as Partial<EstadoRetomada> | null)?.retomada
  return typeof r === 'string' && r ? r : null
}

/** Guarda lo que se va a abrir y da el estado con el que se navega a `/alta` o a `/alta/cobrar`. Sin `cobro`, es para el alta. */
export function dejarEnCurso(clave: string, borrador: BorradorAlta, cobro?: Omit<AltaPayload, 'borrador'>, referencia: string = crypto.randomUUID()): EstadoRetomada {
  guardarAltaEnCurso<BorradorAlta>(clave, referencia, { ...borrador, ...(cobro ? { cobro } : {}) })
  return { retomada: referencia }
}

/**
 * El alta que se va a cobrar. Se lee una vez: al cobrar o al salir se borra lo guardado y la pantalla sigue con lo suyo. `volverA`: si no hay nada que cobrar
 * (p. ej. la flecha de adelante después de corregir), se regresa al alta; sin nada guardado, a Caja.
 */
export function useAltaRetomada(clave: string, state: unknown): { alta?: AltaPayload; volverA: { a: string; state?: EstadoRetomada } } {
  // En el estado y no en cada render: el cobro recalcula cuando `alta` cambia de identidad.
  const [abierta] = useState(() => {
    const referencia = referenciaDe(state)
    const guardado = referencia ? leerAltaEnCurso<BorradorAlta>(clave, referencia) : null
    if (!referencia || !guardado) return { volverA: { a: '/' } }
    const { cobro, ...borrador } = guardado
    return { ...(cobro ? { alta: { ...cobro, borrador } } : {}), volverA: { a: '/alta', state: { retomada: referencia } } }
  })
  return abierta
}

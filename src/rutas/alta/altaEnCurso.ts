import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { actualizarAltaEnCurso, borrarAltaDe, borrarDelHistorial, claveDeAlta, guardarAltaEnCurso, leerAltaEnCurso, guardarDelHistorial, leerDelHistorial } from '../../lib/altaEnCurso'
import { useSesion } from '../../sesion/sesion'
import type { EstadoDelCobro, PorCobrar } from '../titular/porCobrar'
import type { BorradorAlta } from './datos'

/** El `state` con el que el cobro regresa al alta: la referencia de lo que se estaba cobrando, nunca los datos. */
export interface RegresoAlAlta {
  restaurar?: string
  aDocumentos?: boolean
  aFirmas?: boolean
  aTitular?: boolean
  /** El id de un pre-registro retomado (spec 051): el alta empieza de nuevo con él, aunque ya se estuviera en ella. Si lo capturado ya no está, dice cómo va. */
  retomada?: string
}
export const regresoAlAlta = (ref: string | undefined, borrador?: BorradorAlta): RegresoAlAlta => ({ restaurar: ref, ...(borrador?.preRegistro ? { retomada: borrador.preRegistro.id } : {}) })
/** La referencia de un alta, en el `state` del alta o en el de su cobro. */
export const refDe = (state: unknown): string | null => {
  const x = state as (RegresoAlAlta & EstadoDelCobro) | null
  const ref = x?.restaurar ?? x?.ref
  return typeof ref === 'string' && ref ? ref : null
}

/** La clave del alta en curso de quien está en la caja, en su privada. */
export function useClaveDeAlta() {
  const sesion = useSesion().data
  return claveDeAlta(sesion?.usuario.id ?? '', sesion?.privadaActiva?.id ?? '')
}

/**
 * Para el alta: lo guardado para esta entrada del historial (regresa del cobro con la flecha del navegador, con «Atrás» o tras recargar)
 * o, si no hay, lo que se estaba cobrando, por la referencia del estado de la ruta (la migaja del cobro). `recordar` lo guarda al ir al cobro; `descartar` lo tira.
 */
export function useAltaEnCurso() {
  const { pathname, search, hash, state, key } = useLocation()
  const navegar = useNavigate()
  const clave = useClaveDeAlta()
  // Una entrada directa por URL tiene la clave 'default', igual que la siguiente: no se le restaura nada y se cambia por una clave propia
  // antes de guardar, para que otra carga directa de /alta no herede esta alta.
  const directa = key === 'default'
  const [restaurado] = useState((): BorradorAlta | undefined => {
    const guardado = directa ? null : leerAltaEnCurso<BorradorAlta>(clave, key)
    if (guardado) return guardado
    const regreso = state as RegresoAlAlta | null
    const dato = leerDelHistorial<PorCobrar>(clave, regreso?.restaurar)
    const borrador = dato?.corregida ?? dato?.alta?.borrador
    return borrador && { ...borrador, ...(regreso?.aDocumentos ? { aDocumentos: true } : {}), ...(regreso?.aFirmas ? { aFirmas: true } : {}), ...(regreso?.aTitular ? { aTitular: true } : {}) }
  })
  // Una entrada de antes de guardar solo la referencia traía los datos: se ignoran y se quitan del historial.
  const conDatos = typeof (state as { restaurar?: unknown } | null)?.restaurar === 'object'
  useEffect(() => {
    if (directa || conDatos) navegar({ pathname, search, hash }, { replace: true, state: conDatos ? null : state })
  }, [directa, conDatos, navegar, pathname, search, hash, state])
  const restaurar = (state as RegresoAlAlta | null)?.restaurar
  const corregir = useCallback((borrador: BorradorAlta, ref: string) => {
    guardarAltaEnCurso(clave, key, borrador)
    guardarDelHistorial<PorCobrar>(clave, { corregida: borrador }, ref)
    // Si se llega a otra entrada del alta, lo guardado para esta se tira: con la referencia, esta también regresa a lo corregido.
    if (restaurar !== ref) navegar({ pathname, search, hash }, { replace: true, state: regresoAlAlta(ref, borrador) })
  }, [clave, key, restaurar, navegar, pathname, search, hash])
  const actualizar = useCallback((cambio: Partial<BorradorAlta>) => actualizarAltaEnCurso<BorradorAlta>(clave, cambio), [clave])
  return {
    restaurado,
    recordar: (borrador: BorradorAlta) => guardarAltaEnCurso(clave, key, borrador),
    /** Lo que se cambia al regresar del cobro: el cobro de antes se queda sin nada que cobrar, y las flechas del navegador regresan aquí. */
    corregir,
    /** Con su referencia: si ya se captura otra alta, esa no se borra. */
    descartar: (suya: string) => { borrarAltaDe(clave, suya); borrarDelHistorial(clave, suya) },
    /** Cambia lo guardado, si lo hay (p. ej. la ancla nueva de los documentos, spec 050). */
    actualizar,
  }
}

import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { actualizarAltaEnCurso, borrarAltaEnCurso, claveDeAlta, guardarAltaEnCurso, leerAltaEnCurso } from '../../lib/altaEnCurso'
import { useSesion } from '../../sesion/sesion'
import type { BorradorAlta } from './datos'

/** La clave del alta en curso de quien está en la caja, en su privada. */
export function useClaveDeAlta() {
  const sesion = useSesion().data
  return claveDeAlta(sesion?.usuario.id ?? '', sesion?.privadaActiva?.id ?? '')
}

/**
 * Para el alta: lo guardado para esta entrada del historial (regresa del cobro con la flecha del navegador, con «Atrás» o tras recargar)
 * o, si no hay, lo que trae el estado de la ruta (la migaja del cobro). `recordar` lo guarda al ir al cobro; `descartar` lo tira.
 */
export function useAltaEnCurso() {
  const { pathname, search, hash, state, key } = useLocation()
  const navegar = useNavigate()
  const clave = useClaveDeAlta()
  // Una entrada directa por URL tiene la clave 'default', igual que la siguiente: no se le restaura nada y se cambia por una clave propia
  // antes de guardar, para que otra carga directa de /alta no herede esta alta.
  const directa = key === 'default'
  const [restaurado] = useState(() => (directa ? null : leerAltaEnCurso<BorradorAlta>(clave, key)) ?? (state as { restaurar?: BorradorAlta } | null)?.restaurar)
  useEffect(() => {
    if (directa) navegar({ pathname, search, hash }, { replace: true, state })
  }, [directa, navegar, pathname, search, hash, state])
  const actualizar = useCallback((cambio: Partial<BorradorAlta>) => actualizarAltaEnCurso<BorradorAlta>(clave, cambio), [clave])
  return {
    restaurado,
    recordar: (borrador: BorradorAlta) => guardarAltaEnCurso(clave, key, borrador),
    descartar: () => borrarAltaEnCurso(clave),
    /** Cambia lo guardado, si lo hay (p. ej. la ancla nueva de los documentos, spec 050). */
    actualizar,
  }
}

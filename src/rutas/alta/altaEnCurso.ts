import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { actualizarAltaEnCurso, borrarAltaEnCurso, claveDeAlta, guardarAltaEnCurso, leerAltaEnCurso } from '../../lib/altaEnCurso'
import { useSesion } from '../../sesion/sesion'
import { referenciaDe } from '../preRegistro/enCurso'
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
  // Un pre-registro retomado trae su propia referencia (spec 051): con ella se guarda y se lee, no con la clave de la entrada.
  const referencia = referenciaDe(state)
  const entrada = referencia ?? key
  const directa = key === 'default' && !referencia
  const [restaurado] = useState(() => (directa ? null : leerAltaEnCurso<BorradorAlta>(clave, entrada)) ?? (state as { restaurar?: BorradorAlta } | null)?.restaurar)
  useEffect(() => {
    if (directa) navegar({ pathname, search, hash }, { replace: true, state })
  }, [directa, navegar, pathname, search, hash, state])
  const actualizar = useCallback((cambio: Partial<BorradorAlta>) => actualizarAltaEnCurso<BorradorAlta>(clave, cambio), [clave])
  const recordar = useCallback((borrador: BorradorAlta) => guardarAltaEnCurso(clave, entrada, borrador), [clave, entrada])
  return {
    restaurado,
    recordar,
    clave,
    referencia,
    descartar: () => borrarAltaEnCurso(clave),
    /** Cambia lo guardado, si lo hay (p. ej. la ancla nueva de los documentos, spec 050). */
    actualizar,
  }
}

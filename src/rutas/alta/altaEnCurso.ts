import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { borrarAltaEnCurso, claveDeAlta, guardarAltaEnCurso, leerAltaEnCurso } from '../../lib/altaEnCurso'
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
  const { state, key } = useLocation()
  const clave = useClaveDeAlta()
  const [restaurado] = useState(() => leerAltaEnCurso<BorradorAlta>(clave, key) ?? (state as { restaurar?: BorradorAlta } | null)?.restaurar)
  return {
    restaurado,
    recordar: (borrador: BorradorAlta) => guardarAltaEnCurso(clave, key, borrador),
    descartar: () => borrarAltaEnCurso(clave),
  }
}

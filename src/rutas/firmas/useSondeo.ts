import { useEffect, useRef } from 'react'
import { ErrorDeApi } from '../../api/errores'
import { DE_SONDEO, type Cabeceras } from '../../api/sondeo'
import { idDe, leerLista, type Persona } from '../documentos/datos'
import type { ListaDeDocumentos } from '../documentos/textos'

/** Cada cuánto se pregunta cómo va la firma en el celular. */
export const CADA_MS = 4_000

/**
 * Lo que dice la lista del código `enlaceId`, o nada si es nulo: cada `CADA_MS`, y en el momento al regresar a la pestaña. Escondida no pregunta. Al
 * cambiar de código, la respuesta que venía en camino es del anterior y se tira. `alPerderlo`: otra caja tomó el pre-registro (spec 051); ya no se pregunta.
 */
export function useSondeo(persona: Persona, enlaceId: string | null, alLeer: (d: ListaDeDocumentos) => void, alPerderlo?: () => void) {
  const ultimo = useRef({ alLeer, alPerderlo, persona })
  useEffect(() => { ultimo.current = { alLeer, alPerderlo, persona } })
  const id = idDe(persona)
  useEffect(() => {
    if (!enlaceId) return
    let sigue = true
    let turno = 0
    let reloj: ReturnType<typeof setTimeout> | undefined
    // Lo del reloj no renueva la sesión (`X-Sondeo`); al regresar a la pestaña hay alguien, y sí.
    const preguntar = async (n: number, cabeceras?: Cabeceras) => {
      let perdido = false
      const d = await leerLista(ultimo.current.persona, cabeceras).catch((e: unknown) => { perdido = e instanceof ErrorDeApi && e.error.codigo === 'PRE_REGISTRO_PERDIDO'; return null })
      // Sin red se vuelve a preguntar; el que ya no es su turno, no.
      if (!sigue || n !== turno) return
      if (perdido) { ultimo.current.alPerderlo?.(); return }
      if (d) ultimo.current.alLeer(d)
      programar()
    }
    const programar = (espera = CADA_MS) => {
      clearTimeout(reloj)
      const n = ++turno
      if (document.visibilityState !== 'hidden') reloj = setTimeout(() => void preguntar(n, espera ? DE_SONDEO : undefined), espera)
    }
    const alCambiar = () => programar(0)
    programar()
    document.addEventListener('visibilitychange', alCambiar)
    return () => { sigue = false; clearTimeout(reloj); document.removeEventListener('visibilitychange', alCambiar) }
  }, [id, enlaceId])
}

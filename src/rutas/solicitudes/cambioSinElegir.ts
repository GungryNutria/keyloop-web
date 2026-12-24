import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react'
import { MISMO_IMPULSO_MS } from '../../lib/impulso'

/** La hora con el reloj de los eventos: se compara con `event.timeStamp`. */
const ahora = () => new Event('ahora').timeStamp

/**
 * La bandeja cambia sola lo que muestra: al resolver una entra la siguiente, otra persona puede resolver la que se está leyendo y el
 * sugerido se recalcula. Un Enter, un Espacio o un clic que iba para lo anterior no debe caer en lo nuevo:
 * - el foco sale de la lista o del botón Aprobar y va a `destino`, que no ejecuta nada;
 * - durante `MISMO_IMPULSO_MS`, `esMismoImpulso` dice que la pulsación no cuenta (el clic no depende del foco), y cada una que no cuenta
 *   reinicia la espera: una ráfaga no la atraviesa.
 * `id` es la que se muestra (`null` = todavía no carga; '' = no hay), `version` cambia si cambia lo que se aprobaría de ella y `elegida`
 * es la que la persona eligió con las flechas o el ratón: ese cambio sí es a propósito.
 */
export function useCambioSinElegir({ id, version, elegida, destino, lista }: {
  id: string | null
  version: string
  elegida: string | null
  destino: RefObject<HTMLElement | null>
  lista: RefObject<HTMLElement | null>
}) {
  const previa = useRef<{ id: string; version: string; elegida: string | null } | null>(null)
  const cambio = useRef(-Infinity)
  const abierta = useRef(-Infinity)
  useLayoutEffect(() => {
    if (id === null) return
    const antes = previa.current
    previa.current = { id, version, elegida }
    if (!antes) { abierta.current = ahora(); return }
    // La acaba de elegir, aunque ya fuera la que se mostraba o la bandeja acabe de abrir: se puede aprobar sin esperar.
    if (id === elegida && antes.elegida !== elegida) { cambio.current = abierta.current = -Infinity; return }
    if (antes.id === id && antes.version === version) return
    cambio.current = ahora()
    const foco = document.activeElement
    // `body`: el control que tenía el foco se desmontó con la anterior.
    if (foco && foco !== document.body && !lista.current?.contains(foco) && foco.id !== 'aprobar-solicitud') return
    destino.current?.focus({ preventScroll: true })
    lista.current?.scrollIntoView?.({ block: 'nearest' })
  }, [id, version, elegida, destino, lista])
  /** `en`: `event.timeStamp`, cuándo se pulsó y no cuándo se atendió. `enLaLista`: al abrir, la lista toma el foco sola; cuenta igual. */
  return useCallback((en: number, enLaLista = false) => {
    const mismo = en - Math.max(cambio.current, enLaLista ? abierta.current : -Infinity) < MISMO_IMPULSO_MS
    if (mismo) cambio.current = Math.max(cambio.current, en)
    return mismo
  }, [])
}

import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react'
import { MISMO_IMPULSO_MS } from '../../lib/impulso'

/** La hora con el reloj de los eventos: se compara con `event.timeStamp`. */
const ahora = () => new Event('ahora').timeStamp

/**
 * La bandeja cambia sola lo que muestra: al resolver una entra la siguiente, otra persona puede resolver la que se está leyendo y el
 * sugerido se recalcula. Un Enter, un Espacio o un clic que iba para lo anterior no debe caer en lo nuevo:
 * - el foco sale de la lista o del botón Aprobar y va a `destino`, que no ejecuta nada;
 * - hasta `MISMO_IMPULSO_MS` después de que lo nuevo se pintó, `esMismoImpulso` dice que la pulsación no cuenta (el clic no depende del
 *   foco), y cada una que no cuenta reinicia la espera: una ráfaga no la atraviesa. Se cuenta desde que se pintó y no desde que cambió: en
 *   un equipo lento pasa más de un segundo entre lo uno y lo otro, y quien vuelve a pulsar porque «no pasó nada» no ha visto lo nuevo.
 * Si solo llega lo que le faltaba (`completa`: el ticket de una anulación), corre la misma espera pero el foco no se mueve.
 * `id` es la que se muestra (`null` = todavía no carga; '' = no hay), `version` cambia si cambia lo que se aprobaría de ella y `elegida`
 * es la que la persona eligió con las flechas o el ratón: ese cambio sí es a propósito.
 */
export function useCambioSinElegir({ id, version, completa = true, elegida, destino, lista }: {
  id: string | null
  version: string
  completa?: boolean
  elegida: string | null
  destino: RefObject<HTMLElement | null>
  lista: RefObject<HTMLElement | null>
}) {
  const previa = useRef<{ id: string; version: string; completa: boolean; elegida: string | null } | null>(null)
  const cambio = useRef(-Infinity)
  const abierta = useRef(-Infinity)
  const cuadro = useRef(0)
  useLayoutEffect(() => {
    // `Infinity`: todavía no se pinta, así que ninguna pulsación es para eso. El segundo cuadro empieza cuando el primero ya se pintó.
    const esperarPintado = (marca: RefObject<number>) => {
      marca.current = Infinity
      cancelAnimationFrame(cuadro.current)
      cuadro.current = requestAnimationFrame(() => {
        cuadro.current = requestAnimationFrame(() => {
          const pintado = ahora()
          for (const m of [cambio, abierta]) if (m.current === Infinity) m.current = pintado
        })
      })
    }
    if (id === null) return
    const antes = previa.current
    previa.current = { id, version, completa, elegida }
    if (!antes) { esperarPintado(abierta); return }
    // La acaba de elegir, aunque ya fuera la que se mostraba o la bandeja acabe de abrir: se puede aprobar sin esperar.
    if (id === elegida && antes.elegida !== elegida) { cambio.current = abierta.current = -Infinity; return }
    if (antes.id === id && antes.version === version) { if (completa && !antes.completa) esperarPintado(cambio); return }
    esperarPintado(cambio)
    const foco = document.activeElement
    // `body`: el control que tenía el foco se desmontó con la anterior.
    if (foco && foco !== document.body && !lista.current?.contains(foco) && foco.id !== 'aprobar-solicitud') return
    destino.current?.focus({ preventScroll: true })
    lista.current?.scrollIntoView?.({ block: 'nearest' })
  }, [id, version, completa, elegida, destino, lista])
  /** `en`: `event.timeStamp`, cuándo se pulsó y no cuándo se atendió. `enLaLista`: al abrir, la lista toma el foco sola; cuenta igual. */
  return useCallback((en: number, enLaLista = false) => {
    const mismo = en - Math.max(cambio.current, enLaLista ? abierta.current : -Infinity) < MISMO_IMPULSO_MS
    if (mismo) cambio.current = Math.max(cambio.current, en)
    return mismo
  }, [])
}

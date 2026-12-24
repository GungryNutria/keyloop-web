/**
 * Candado síncrono para una acción que mueve dinero. `isPending` y `disabled` llegan hasta el siguiente repintado: dos clics seguidos, o con
 * la máquina trabada, pasan los dos. `tomar` contesta en el momento si se puede enviar; quien lo tomó lo suelta cuando el envío falla.
 */
export interface Candado { tomar: () => boolean; soltar: () => void }

export function crearCandado(): Candado {
  let tomado = false
  return {
    tomar: () => {
      if (tomado) return false
      tomado = true
      return true
    },
    soltar: () => { tomado = false },
  }
}

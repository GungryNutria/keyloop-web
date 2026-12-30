import type { Paso, ClaseFirma, Vista } from './api'

/** Lo que va en cada entrada del historial. Nunca datos ni el enlace. */
export interface Lugar { paso?: Paso; /** El paso de la entrada anterior, si se llegó de ahí. */ desde?: Paso; /** Encima del paso: el aviso, o un documento que se firma. */ ver?: 'aviso' | ClaseFirma }

/** Lo que comparten los pasos. */
export interface Registro {
  token: string
  vista: Vista
  poner: (v: Vista) => void
  /** `abrir` otra vez. Rechaza si no se pudo; si el enlace murió, además pone el final. */
  releer: () => Promise<Vista>
  /** Igual, pero nunca con una petición que ya iba en camino: para cuando importa que sea posterior a otra cosa. */
  releerDeNuevo: () => Promise<Vista>
  /** Qué decir de un error, después de hacer lo que le toca; `null` si la pantalla ya cambió. `luego`: el botón que hay que volver a tocar. */
  falla: (e: unknown, luego: string) => Promise<string | null>
}
export const enfocar = (id: string) => setTimeout(() => document.getElementById(id)?.focus(), 0)

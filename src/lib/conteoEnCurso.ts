// El conteo de la caja (spec 053) se guarda mientras se captura: salir a registrar un gasto, recargar, perder la red o que venza la sesión no
// lo borra. sessionStorage y no localStorage: es un iPad compartido y muere al cerrar la pestaña. Uno por usuario, privada y día.

const PREFIJO = 'caja.conteo.'

interface Guardado<T> {
  /** El hoy de la privada al guardarlo: al día siguiente ya no vale, porque la caja se movió. */
  hoy: string
  conteo: T
}

export const claveDeConteo = (usuarioId: string, privadaId: string, dia: string) => `${PREFIJO}${usuarioId}.${privadaId}.${dia}`

function leer<T>(clave: string): Guardado<T> | null {
  try {
    const texto = sessionStorage.getItem(clave)
    return texto ? (JSON.parse(texto) as Guardado<T>) : null
  } catch {
    return null
  }
}

export function guardarConteo<T>(clave: string, hoy: string, conteo: T) {
  try {
    sessionStorage.setItem(clave, JSON.stringify({ hoy, conteo } satisfies Guardado<T>))
  } catch {
    // Sin almacenamiento, el conteo solo vive en la pantalla.
  }
}

export function leerConteo<T>(clave: string, hoy: string): T | null {
  const g = leer<T>(clave)
  return g?.hoy === hoy ? g.conteo : null
}

export function borrarConteo(clave: string) {
  try {
    sessionStorage.removeItem(clave)
  } catch {
    // sin almacenamiento no hay nada que borrar
  }
}

/** Borra los que no cumplan lo que se pide conservar: los de ese usuario, los de esa privada o los de hoy. Sin nada que conservar, todos. */
export function borrarConteos(conserva: { usuarioId?: string; privadaId?: string; hoy?: string } = {}) {
  const { usuarioId, privadaId, hoy } = conserva
  const algo = usuarioId ?? privadaId ?? hoy
  try {
    for (const k of Object.keys(sessionStorage)) {
      if (!k.startsWith(PREFIJO)) continue
      const [usuario, privada] = k.slice(PREFIJO.length).split('.')
      const vale = algo !== undefined && (!usuarioId || usuario === usuarioId) && (!privadaId || privada === privadaId) && (!hoy || leer(k)?.hoy === hoy)
      if (!vale) sessionStorage.removeItem(k)
    }
  } catch {
    // sin almacenamiento no hay nada que borrar
  }
}

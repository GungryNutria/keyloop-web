// La importación que se mandó a guardar y de la que falta saber cómo terminó: si se recarga la página, se pregunta por ella. Solo su id, nunca datos de
// personas. sessionStorage: muere al cerrar la pestaña.

const CLAVE = 'importacion.porSaber'

export function leerPorSaber(): string | null {
  try {
    return sessionStorage.getItem(CLAVE)
  } catch {
    return null
  }
}

export function guardarPorSaber(id: string) {
  try {
    sessionStorage.setItem(CLAVE, id)
  } catch {
    // Sin almacenamiento, al recargar no se sabrá cuál era.
  }
}

export function borrarPorSaber() {
  try {
    sessionStorage.removeItem(CLAVE)
  } catch {
    // sin almacenamiento no hay nada que borrar
  }
}

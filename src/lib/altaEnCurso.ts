// El alta en curso se guarda mientras se cobra, para que regresar del cobro (con «Atrás», la flecha del navegador o tras recargar) no
// pierda lo capturado. sessionStorage y no localStorage: son datos personales en un iPad de caja compartido, y mueren al cerrar la
// pestaña. Una sola por usuario y privada, ligada a la entrada del historial del alta: otra alta nueva no la hereda.

const PREFIJO = 'caja.altaEnCurso.'
export const CADUCA_MS = 2 * 60 * 60 * 1000

interface Guardada<T> { entrada: string; guardadoEn: number; borrador: T }

export const claveDeAlta = (usuarioId: string, privadaId: string) => `${PREFIJO}${usuarioId}.${privadaId}`

function leer<T>(clave: string): Guardada<T> | null {
  try {
    const texto = sessionStorage.getItem(clave)
    return texto ? (JSON.parse(texto) as Guardada<T>) : null
  } catch {
    return null
  }
}

function escribir<T>(clave: string, valor: Guardada<T>) {
  try {
    sessionStorage.setItem(clave, JSON.stringify(valor))
  } catch {
    // Sin almacenamiento solo se pierde lo capturado al usar la flecha del navegador; «Atrás» y la ruta lo llevan en el historial.
  }
}

export function guardarAltaEnCurso<T>(clave: string, entrada: string, borrador: T, ahora = Date.now()) {
  escribir(clave, { entrada, guardadoEn: ahora, borrador })
}

/** Lo capturado en esa entrada del historial, o `null`. Lo caducado o de otra entrada (un alta nueva) se tira. */
export function leerAltaEnCurso<T>(clave: string, entrada: string, ahora = Date.now()): T | null {
  const g = leer<T>(clave)
  if (!g) return null
  if (g.entrada !== entrada || ahora - g.guardadoEn > CADUCA_MS) {
    borrarAltaEnCurso(clave)
    return null
  }
  return g.borrador
}

/** Si hay un alta guardada vigente: con ella, «Atrás» del cobro puede ser la flecha del navegador. */
export function hayAltaEnCurso(clave: string, ahora = Date.now()) {
  const g = leer(clave)
  return !!g && ahora - g.guardadoEn <= CADUCA_MS
}

/** Lo guardado vigente, sin importar la entrada del historial: el cobro que se recarga lee aquí lo último capturado. */
export function leerAltaGuardada<T>(clave: string, ahora = Date.now()): T | null {
  const g = leer<T>(clave)
  return g && ahora - g.guardadoEn <= CADUCA_MS ? g.borrador : null
}

/** Al arrancar la app: lo caducado no se queda en la pestaña (lleva RFC y teléfonos). */
export function tirarCaducadas(ahora = Date.now()) {
  try {
    for (const k of Object.keys(sessionStorage)) {
      if (!k.startsWith(PREFIJO)) continue
      const g = leer(k)
      if (!g || ahora - g.guardadoEn > CADUCA_MS) sessionStorage.removeItem(k)
    }
  } catch {
    // sin almacenamiento no hay nada que tirar
  }
}

/** Cambia parte de lo guardado (p. ej. la facturación capturada en el cobro), si lo hay. */
export function actualizarAltaEnCurso<T>(clave: string, cambio: Partial<T>) {
  const g = leer<T>(clave)
  if (g) escribir(clave, { ...g, borrador: { ...g.borrador, ...cambio } })
}

/** Sin clave, borra las de todos: al cerrar sesión o cambiar de privada. */
export function borrarAltaEnCurso(clave?: string) {
  try {
    if (clave) sessionStorage.removeItem(clave)
    else for (const k of Object.keys(sessionStorage)) if (k.startsWith(PREFIJO)) sessionStorage.removeItem(k)
  } catch {
    // sin almacenamiento no hay nada que borrar
  }
}

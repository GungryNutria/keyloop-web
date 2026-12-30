// El alta en curso se guarda mientras se cobra, para que regresar del cobro (con «Atrás», la flecha del navegador o tras recargar) no
// pierda lo capturado. sessionStorage y no localStorage: son datos personales en un iPad de caja compartido, y mueren al cerrar la
// pestaña. Una sola por usuario y privada, ligada a la entrada del historial del alta: otra alta nueva no la hereda.
//
// Aquí vive también lo que una pantalla le pasa a otra al navegar (`guardarDelHistorial`): el historial sobrevive a salir y a cambiar de
// privada, y nadie puede vaciarlo; por eso en su `state` va solo una referencia, que sin este almacén no dice nada.

const PREFIJO = 'caja.altaEnCurso.'
export const CADUCA_MS = 2 * 60 * 60 * 1000

interface Guardada<T> { entrada: string; guardadoEn: number; borrador: T }

export const claveDeAlta = (usuarioId: string, privadaId: string) => `${PREFIJO}${usuarioId}.${privadaId}`

// Sin almacenamiento (bloqueado o lleno) se guarda en memoria: regresar funciona igual y solo se pierde al recargar.
const enMemoria = new Map<string, string>()

function leer<T>(clave: string): Guardada<T> | null {
  try {
    const texto = enMemoria.get(clave) ?? sessionStorage.getItem(clave)
    return texto ? (JSON.parse(texto) as Guardada<T>) : null
  } catch {
    return null
  }
}

function escribir<T>(clave: string, valor: Guardada<T>) {
  const texto = JSON.stringify(valor)
  try {
    sessionStorage.setItem(clave, texto)
    enMemoria.delete(clave)
  } catch {
    enMemoria.set(clave, texto)
  }
}

function borrarSi(sobra: (clave: string) => boolean) {
  for (const k of [...enMemoria.keys()]) if (sobra(k)) enMemoria.delete(k)
  try {
    for (const k of Object.keys(sessionStorage)) if (k.startsWith(PREFIJO) && sobra(k)) sessionStorage.removeItem(k)
  } catch {
    // sin almacenamiento no hay nada más que borrar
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
  borrarSi((k) => {
    const g = leer(k)
    return !g || ahora - g.guardadoEn > CADUCA_MS
  })
}

/** Cambia parte de lo guardado (p. ej. la facturación capturada en el cobro), si lo hay. */
export function actualizarAltaEnCurso<T>(clave: string, cambio: Partial<T>) {
  const g = leer<T>(clave)
  if (g) escribir(clave, { ...g, borrador: { ...g.borrador, ...cambio } })
}

/** Sin clave, borra las de todos: al cerrar sesión o cambiar de privada. */
export function borrarAltaEnCurso(clave?: string) {
  borrarSi((k) => !clave || k === clave)
}

/** Si lo guardado es de esa alta: quien contesta tarde no borra otra que se empezó después. */
export function borrarAltaDe(clave: string, ref: string | undefined) {
  const suya = leer<{ ref?: string }>(clave)?.borrador.ref
  if (!suya || !ref || suya === ref) borrarAltaEnCurso(clave)
}

const DUDA = '.duda.'
/** SCRUM-76: el envío de un cobro del que no se supo si se guardó (`rutas/titular/duda.ts`). */
export const claveDeDuda = (clave: string, de: string) => `${clave}${DUDA}${de}`
/** Al vencer la sesión: si vuelve a entrar la misma persona, lo que quedó en duda sigue; con otra lo tira `borrarAjenas`. */
export const borrarMenosDudas = () => borrarSi((k) => !k.includes(DUDA))

const deReferencia = (clave: string, ref: string) => `${clave}.${ref}`

/** Guarda lo que lleva una navegación y da la referencia que va en el `state`. Con `ref`, reemplaza lo que esa referencia tenía. */
export function guardarDelHistorial<T>(clave: string, dato: T, ref: string = crypto.randomUUID()): string {
  escribir(deReferencia(clave, ref), { entrada: ref, guardadoEn: Date.now(), borrador: dato })
  return ref
}

/** Lo de esa referencia, solo si es de este usuario en esta privada; si no, `null`. Caduca al arrancar la app (`tirarCaducadas`). */
export const leerDelHistorial = <T>(clave: string, ref: unknown): T | null => (typeof ref === 'string' ? leer<T>(deReferencia(clave, ref))?.borrador ?? null : null)

export const borrarDelHistorial = (clave: string, ref: unknown) => { if (typeof ref === 'string') borrarAltaEnCurso(deReferencia(clave, ref)) }

/** Lo que no es de quien está en la caja, en su privada. Mientras no la elige (la clave termina en punto), sus dudas esperan: al elegir se quedan las de esa. */
export const borrarAjenas = (clave: string) => borrarSi((k) => k !== clave && !k.startsWith(`${clave}.`) && !(clave.endsWith('.') && k.startsWith(clave) && k.includes(DUDA)))

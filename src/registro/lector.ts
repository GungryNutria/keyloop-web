/**
 * Pide lo mismo una vez a la vez. `releer` comparte la petición en curso. `releerDeNuevo` no: espera a que termine y usa una pedida después de llamarlo,
 * porque la que ya iba en camino puede traer lo de antes. Dos que esperan a la vez comparten la siguiente, que es posterior a las dos llamadas.
 */
export function crearLector<T>(pedir: () => Promise<T>) {
  let enCurso: Promise<T> | null = null
  const releer = (): Promise<T> => {
    enCurso ??= pedir().finally(() => { enCurso = null })
    return enCurso
  }
  const releerDeNuevo = async (): Promise<T> => {
    await enCurso?.catch(() => undefined)
    return releer()
  }
  return { releer, releerDeNuevo }
}

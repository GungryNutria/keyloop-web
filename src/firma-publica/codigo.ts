/**
 * El código que trae la dirección (`/firma#<código>`), y lo quita de ella en el mismo momento: no queda en el historial, ni en lo que se comparta o se
 * copie. Solo vive en la memoria de la página.
 */
export function tomarCodigo(ventana: Pick<Window, 'location' | 'history'> = window): string | null {
  const { hash, search, pathname } = ventana.location
  if (hash || search) ventana.history.replaceState(null, '', pathname)
  return hash.length > 1 ? hash.slice(1) : null
}

import { useSyncExternalStore } from 'react'

// Número que sube cada vez que se sube o se quita un logo en Configuración: el riel lo usa como dependencia
// para volver a pedir el logo aunque la privada activa no cambie.
let version = 0
const oyentes = new Set<() => void>()

export function subirVersionLogo() {
  version += 1
  oyentes.forEach((f) => f())
}

export function useVersionLogo() {
  return useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f) } }, () => version)
}

import { useEffect, useState } from 'react'

type Variante = 'color' | 'mono'

/**
 * Logo ya resuelto de la privada activa (privada, luego empresa) como URL de objeto, o `null` si no hay
 * (404) o falló. La API solo acepta `variante` en la query, así que no se puede añadir un parámetro para
 * saltar el caché: se pide con `no-cache` (revalida con el ETag) y se vuelve a pedir cuando cambia `dependencias`.
 */
export function useLogo(variante: Variante, activo: boolean, ...dependencias: unknown[]): string | null {
  const [url, setUrl] = useState<string | null>(null)
  const clave = JSON.stringify(dependencias)

  useEffect(() => {
    if (!activo) return
    let cancelado = false
    let propia: string | null = null
    fetch(`/api/v1/configuracion/logo?variante=${variante}`, { credentials: 'same-origin', cache: 'no-cache' })
      .then(async (r) => (r.ok ? URL.createObjectURL(await r.blob()) : null))
      .catch(() => null)
      .then((u) => {
        propia = u
        if (cancelado) {
          if (u) URL.revokeObjectURL(u)
        } else setUrl(u)
      })
    return () => {
      cancelado = true
      if (propia) URL.revokeObjectURL(propia)
    }
  }, [variante, activo, clave])

  return activo ? url : null
}

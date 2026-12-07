import { useEffect, useState } from 'react'

type Variante = 'color' | 'mono'

interface Resuelto { clave: string; url: string | null }

function useLogoBase(variante: Variante, activo: boolean, dependencias: unknown[]) {
  const [resuelto, setResuelto] = useState<Resuelto | null>(null)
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
        } else setResuelto({ clave, url: u })
      })
    return () => {
      cancelado = true
      if (propia) URL.revokeObjectURL(propia)
    }
  }, [variante, activo, clave])

  return { resuelto, clave }
}

/**
 * Logo ya resuelto de la privada activa (privada, luego empresa) como URL de objeto, o `null` si no hay
 * (404) o falló. La API solo acepta `variante` en la query, así que no se puede añadir un parámetro para
 * saltar el caché: se pide con `no-cache` (revalida con el ETag) y se vuelve a pedir cuando cambia `dependencias`.
 * Mientras llega el nuevo, devuelve el anterior (la vista de Configuración no parpadea).
 */
export function useLogo(variante: Variante, activo: boolean, ...dependencias: unknown[]): string | null {
  const { resuelto } = useLogoBase(variante, activo, dependencias)
  return activo ? (resuelto?.url ?? null) : null
}

/**
 * Como `useLogo`, pero distingue "cargando" de "sin logo": con `cargando` la URL es `null`, para que el riel no
 * pinte el logo de la privada anterior ni el de respaldo mientras llega el de la actual.
 */
export function useLogoEstado(variante: Variante, activo: boolean, ...dependencias: unknown[]): { url: string | null; cargando: boolean } {
  const { resuelto, clave } = useLogoBase(variante, activo, dependencias)
  const cargando = activo && resuelto?.clave !== clave
  return { url: activo && !cargando ? (resuelto?.url ?? null) : null, cargando }
}

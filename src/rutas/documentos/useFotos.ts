import { useCallback, useEffect, useRef, useState } from 'react'
import { convertirFoto } from './foto'

export interface FotoEnLista { id: number; estado: 'leyendo' | 'lista' | 'mala'; foto: Blob | null; miniatura: string | null; heic?: boolean }

/** Se mira el nombre porque muchos navegadores no dicen el tipo; no se guarda ni se muestra. */
const esHeic = (a: File) => /^image\/hei[cf]/.test(a.type) || /\.hei[cf]$/i.test(a.name)

/**
 * Las fotos de un documento, en orden. Se convierten de una en una (una original de cámara ocupa decenas de MB) y una sola vez: al reintentar viajan
 * los mismos bytes, que es como la API sabe que es la misma subida y no la duplica.
 */
export function useFotos(iniciales: File[]) {
  const [fotos, setFotos] = useState<FotoEnLista[]>(() => iniciales.map((_, i) => ({ id: i, estado: 'leyendo', foto: null, miniatura: null })))
  const siguiente = useRef(iniciales.length)
  const cola = useRef(Promise.resolve())
  const urls = useRef(new Map<number, string>())
  const vivo = useRef(true)

  const soltar = useCallback((id: number) => { const u = urls.current.get(id); if (u) { URL.revokeObjectURL(u); urls.current.delete(id) } }, [])
  /** `turno`: si mientras tanto se quitó o se repitió otra vez, lo convertido ya no es de nadie. */
  const turnos = useRef(new Map<number, number>())
  const convertir = useCallback((id: number, archivo: File) => {
    const turno = (turnos.current.get(id) ?? 0) + 1
    turnos.current.set(id, turno)
    const vigente = () => vivo.current && turnos.current.get(id) === turno
    cola.current = cola.current.then(async () => {
      if (!vigente()) return
      const r = await convertirFoto(archivo)
      if (!vigente()) return
      soltar(id)
      const miniatura = r && URL.createObjectURL(r.miniatura)
      if (miniatura) urls.current.set(id, miniatura)
      setFotos((fs) => fs.map((f) => (f.id === id ? { id, estado: r ? 'lista' : 'mala', foto: r?.foto ?? null, miniatura, heic: esHeic(archivo) } : f)))
    })
  }, [soltar])

  const primeras = useRef<File[] | null>(iniciales)
  useEffect(() => {
    vivo.current = true
    primeras.current?.forEach((a, i) => convertir(i, a))
    primeras.current = null
    const guardadas = urls.current
    return () => {
      vivo.current = false
      for (const u of guardadas.values()) URL.revokeObjectURL(u)
      guardadas.clear()
    }
  }, [convertir])

  const agregar = (archivos: File[]) => {
    const nuevas = archivos.map((archivo) => ({ archivo, id: siguiente.current++ }))
    setFotos((fs) => [...fs, ...nuevas.map(({ id }) => ({ id, estado: 'leyendo' as const, foto: null, miniatura: null }))])
    for (const { id, archivo } of nuevas) convertir(id, archivo)
  }
  const repetir = (id: number, archivo: File) => {
    setFotos((fs) => fs.map((f) => (f.id === id ? { id, estado: 'leyendo', foto: null, miniatura: null } : f)))
    convertir(id, archivo)
  }
  const quitar = (id: number) => { turnos.current.delete(id); soltar(id); setFotos((fs) => fs.filter((f) => f.id !== id)) }
  const mover = (id: number, d: -1 | 1) => setFotos((fs) => {
    const i = fs.findIndex((f) => f.id === id)
    if (i + d < 0 || i + d >= fs.length) return fs
    const n = [...fs]
    ;[n[i], n[i + d]] = [n[i + d]!, n[i]!]
    return n
  })
  const marcarMala = (n: number) => setFotos((fs) => fs.map((f, i) => (i === n - 1 ? { ...f, estado: 'mala', heic: false } : f)))
  return { fotos, agregar, repetir, quitar, mover, marcarMala }
}

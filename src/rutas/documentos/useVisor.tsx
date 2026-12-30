import { useEffect, useRef, useState, type ReactNode } from 'react'
import { crearCandado } from '../../lib/candado'
import { mensajeDe } from '../configuracion/datos'
import { useAbrirDocumento } from './datos'
import { AvisoDeError } from './piezas'
import { VerDocumento, type Vista } from './VerDocumento'

/** Abrir un documento, subido o firmado. Cada apertura queda registrada en la API: dos clics seguidos son una. */
export function useVisor(onFallo: () => void, preRegistroId?: string) {
  const abrir = useAbrirDocumento(preRegistroId)
  const [viendo, setViendo] = useState<{ vista: Vista; url: string; pdf: Blob } | null>(null)
  const [malo, setMalo] = useState<Vista | null>(null)
  const abriendo = useRef(crearCandado())
  // El archivo vive en memoria mientras se ve; al cerrarlo, o al salir, se suelta.
  const url = useRef<string | null>(null)
  const soltar = () => { if (url.current) URL.revokeObjectURL(url.current); url.current = null }
  useEffect(() => () => { if (url.current) URL.revokeObjectURL(url.current) }, [])

  const ver = (vista: Vista) => {
    if (!abriendo.current.tomar()) return
    setMalo(null)
    abrir.mutate(vista.id, {
      onSuccess: (pdf) => { soltar(); url.current = URL.createObjectURL(pdf); setViendo({ vista, url: url.current, pdf }) },
      onError: () => { setMalo(vista); onFallo() },
      onSettled: () => abriendo.current.soltar(),
    })
  }
  const fallo = (id: string): ReactNode => (malo?.id === id && abrir.error ? <AvisoDeError titulo={`No se pudo abrir ${malo.el}.`}>{mensajeDe(abrir.error)}</AvisoDeError> : null)
  const dialogo = viendo && <VerDocumento vista={viendo.vista} url={viendo.url} pdf={viendo.pdf} onCerrar={() => { setViendo(null); soltar(); abrir.reset() }} />
  return { ver, abriendo: abrir.isPending ? abrir.variables : null, fallo, limpiar: () => setMalo(null), dialogo }
}

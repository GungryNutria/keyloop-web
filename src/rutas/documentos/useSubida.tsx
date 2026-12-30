import Button from '@mui/material/Button'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ErrorDeApi } from '../../api/errores'
import type { Archivos } from '../../lib/enviarFormulario'
import type { Seguimiento } from './datos'
import { Fotos } from './Fotos'
import { Avance, AvisoDeError, TOCA } from './piezas'
import { SelectorDeArchivo, tomar } from './SelectorDeArchivo'
import { falloDeSubida, MAX_PDF, tituloDelFallo, type Fallo, type ListaDeDocumentos } from './textos'

/** Qué se sube y a dónde. */
export interface Envio<L = ListaDeDocumentos> {
  /** El renglón donde se ve el avance. */
  clave: string
  /** «la INE» */
  el: string
  /** «de la INE» */
  del: string
  /** El id del que se reemplaza. */
  reemplaza?: string
  mandar: (archivos: Archivos, x: Seguimiento) => Promise<L>
}

/** Lo que se nota sin mandarlo; lo demás lo revisa la API. */
async function rechazoDelPdf(archivo: File): Promise<ErrorDeApi | null> {
  if (archivo.size > MAX_PDF) return new ErrorDeApi(413, { codigo: 'ARCHIVO_DEMASIADO_GRANDE', mensaje: '' })
  const inicio = await archivo.slice(0, 5).text().catch(() => '')
  return inicio === '%PDF-' ? null : new ErrorDeApi(422, { codigo: 'PDF_INVALIDO', mensaje: '' })
}

/**
 * Subir fotos o un PDF, uno a la vez: elegir, avance, cancelar y reintentar con lo mismo. `campos` va una vez en la pantalla y `estado`, en el renglón.
 */
export function useSubida<L = ListaDeDocumentos>({ etiquetas, onListo, onReleer, sinAviso, falloDe = falloDeSubida }: {
  /** De sus campos de archivo: en una pantalla puede haber más de una lista. */ etiquetas: { pdf: string; fotos: string }; onListo: (d: L, e: Envio<L>) => void; onReleer: () => void
  /** Un fallo que la pantalla dice en otro lado (en el alta, sin almacén): el renglón no lo repite. */
  sinAviso?: (e: unknown) => boolean
  /** Cómo se explica cada error; por omisión, como en la caja. */
  falloDe?: typeof falloDeSubida
}) {
  const [pdf, setPdf] = useState<{ envio: Envio<L>; parte: number; espera?: string | null } | null>(null)
  const [fallo, setFallo] = useState<{ envio: Envio<L>; fallo: Fallo; archivo: File } | null>(null)
  const [fotos, setFotos] = useState<{ envio: Envio<L>; archivos: File[] } | null>(null)
  const control = useRef<AbortController | null>(null)
  const elegido = useRef<Envio<L> | null>(null)
  const campoPdf = useRef<HTMLInputElement>(null)
  const campoFotos = useRef<HTMLInputElement>(null)
  // Al salir de la pantalla ya no hay a quién decirle si se subió.
  useEffect(() => () => control.current?.abort(), [])

  const elegir = (que: 'fotos' | 'pdf', e: Envio<L>) => { elegido.current = e; setFallo(null); tomar(que === 'pdf' ? campoPdf : campoFotos) }
  const mandarPdf = async (envio: Envio<L>, archivo: File) => {
    if (control.current) return
    const c = new AbortController()
    control.current = c
    setFallo(null)
    setPdf({ envio, parte: 0 })
    try {
      const rechazo = await rechazoDelPdf(archivo)
      if (rechazo) throw rechazo
      onListo(await envio.mandar({ pdf: archivo }, { senal: c.signal, onAvance: (parte) => setPdf({ envio, parte }), onEspera: (espera) => setPdf({ envio, parte: 0, espera }) }), envio)
    } catch (e) {
      if (!c.signal.aborted && !sinAviso?.(e)) setFallo({ envio, archivo, fallo: falloDe(e, 'pdf') })
      // Pudo guardarse, o alguien más lo cambió.
      onReleer()
    } finally {
      control.current = null
      setPdf(null)
    }
  }
  /** `idActual`: el que hoy está en la lista. En duda y ya hay otro: sí se subió. */
  const estado = (clave: string, idActual?: string): ReactNode => {
    if (pdf?.envio.clave === clave) return <Avance que={pdf.envio.el} parte={pdf.parte} espera={pdf.espera} onCancelar={() => control.current?.abort()} />
    if (fallo?.envio.clave !== clave || pdf || (fallo.fallo.dudoso && idActual !== fallo.envio.reemplaza)) return null
    return <AvisoDeError titulo={tituloDelFallo(fallo.fallo, fallo.envio.el)} accion={fallo.fallo.reintenta && <Button variant="outlined" onClick={() => void mandarPdf(fallo.envio, fallo.archivo)} sx={TOCA}>Reintentar</Button>}>{fallo.fallo.texto}</AvisoDeError>
  }
  const campos = (
    <>
      <SelectorDeArchivo ref={campoPdf} etiqueta={etiquetas.pdf} que="pdf" onElegir={([a]) => { if (elegido.current && a) void mandarPdf(elegido.current, a) }} />
      <SelectorDeArchivo ref={campoFotos} etiqueta={etiquetas.fotos} que="fotos" onElegir={(archivos) => { if (elegido.current) setFotos({ envio: elegido.current, archivos }) }} />
      {fotos && <Fotos<L> falloDe={falloDe} el={fotos.envio.el} del={fotos.envio.del} mandar={(f, x) => fotos.envio.mandar({ fotos: f }, x)} iniciales={fotos.archivos} onCerrar={() => setFotos(null)} onFallo={onReleer} onSubido={(d) => { setFotos(null); onListo(d, fotos.envio) }} />}
    </>
  )
  /** `subiendo` se puede preguntar desde un evento: cambia al empezar, sin esperar a que se pinte. */
  return { elegir, ocupado: pdf !== null, subiendo: () => control.current !== null, conFotos: fotos !== null, estado, campos }
}

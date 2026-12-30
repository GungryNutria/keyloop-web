import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { ErrorDeApi } from '../api/errores'
import { AvisoDeError, SOLO_LECTOR, TOCA } from '../rutas/documentos/piezas'
import { Accion, Reemplazar, Renglon } from '../rutas/documentos/Renglon'
import { DOCUMENTO, esAlmacenCaido } from '../rutas/documentos/textos'
import { useSubida, type Envio } from '../rutas/documentos/useSubida'
import { RegistroNoVigente, type ClaseDocumento, type Vista } from './api'
import { HOJA, MarcoDePaso } from './Marcos'
import { enfocar, type Registro } from './registro'
import { esTope, falloDelRegistro, subirConCuidado } from './subida'
import { bloqueoDeDocumentos, renglonesDe, textoDelSubido } from './textos'

/** Mientras sube un PDF, «Atrás» del celular no lo corta. Va montado desde antes de subir; con las fotos abiertas, no: pregunta su propio diálogo. */
function NoSalir({ subiendo, ocupado }: { subiendo: () => boolean; ocupado: boolean }) {
  const bloqueo = useBlocker(subiendo)
  useEffect(() => { if (bloqueo.state === 'blocked') bloqueo.reset() }, [bloqueo])
  useEffect(() => {
    if (!ocupado) return
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', alSalir)
    return () => window.removeEventListener('beforeunload', alSalir)
  }, [ocupado])
  return null
}

/** Frames 26 a 31. Lo subido no se puede abrir desde aquí. */
export function PasoDocumentos({ registro, onSeguir, onAtras }: { registro: Registro; onSeguir: () => void; onAtras: () => void }) {
  const { token, vista, poner, releer, falla } = registro
  const [caido, setCaido] = useState(false)
  const [tope, setTope] = useState(false)
  const [fallo, setFallo] = useState<{ titulo: string; texto: string } | null>(null)
  const [revisando, setRevisando] = useState(false)
  const [anuncio, setAnuncio] = useState('')
  const cancelada = useRef(false)
  const preguntar = async (): Promise<Vista | null> => {
    setFallo(null)
    try { return await releer() } catch (e) {
      const texto = await falla(e, 'Reintentar')
      setFallo(texto ? { titulo: !caido ? 'No sabemos si se subió.' : e instanceof ErrorDeApi && e.estado === 429 ? 'Demasiados intentos.' : 'No hay conexión.', texto } : null)
      return null
    }
  }
  /** Otra vez con el almacén: si contesta, el foco va al primer documento que falta. */
  const reintentar = async () => {
    setRevisando(true)
    const v = await preguntar()
    if (v) { setCaido(false); const falta = v.documentos.faltan[0]; if (falta) enfocar(`documento-${falta}`) }
    setRevisando(false)
  }
  const subida = useSubida<Vista>({
    etiquetas: { pdf: 'Documento en PDF', fotos: 'Fotos del documento' }, falloDe: falloDelRegistro, sinAviso: (e) => esAlmacenCaido(e) || esTope(e),
    onListo: (v, e) => { poner(v); setAnuncio(`${DOCUMENTO[e.clave as ClaseDocumento].titulo}: documento guardado`); enfocar(`documento-${e.clave}`) },
    // Con cualquier otra falla ya se preguntó, o no se guardó nada.
    onReleer: () => { if (cancelada.current) { cancelada.current = false; void preguntar() } },
  })
  const envio = (clase: ClaseDocumento, reemplaza?: string): Envio<Vista> => ({
    clave: clase, el: DOCUMENTO[clase].el, del: DOCUMENTO[clase].del, reemplaza,
    mandar: async (archivos, x) => {
      setAnuncio('')
      setCaido(false)
      try {
        return await subirConCuidado(token, { clase, reemplaza }, archivos, x, releer)
      } catch (e) {
        cancelada.current = !!x.senal?.aborted
        if (esAlmacenCaido(e)) setCaido(true)
        if (esTope(e)) setTope(true)
        if (e instanceof RegistroNoVigente) await falla(e, '')
        throw e
      }
    },
  })
  const apagado = subida.ocupado || caido || tope
  return (
    <MarcoDePaso registro={registro} paso="documentos" bloqueo={bloqueoDeDocumentos(vista, { subiendo: subida.ocupado, caido })} sinAtras={subida.ocupado} onSiguiente={onSeguir} onAtras={onAtras}>
      <div>Toma fotos claras o sube un PDF. Solo los ve el personal autorizado.</div>
      {caido && <AvisoDeError titulo="Tus documentos no se pueden guardar ahora." accion={<Button variant="outlined" loading={revisando} onClick={() => void reintentar()} sx={TOCA}>Reintentar</Button>}>Lo que ya subiste no se pierde. Espera unos minutos, toca Reintentar y sube el documento otra vez.</AvisoDeError>}
      {tope && <AvisoDeError titulo="Ya no se pueden subir más archivos con este enlace.">Lo que ya subiste no se pierde. Pide ayuda en la caja.</AvisoDeError>}
      {fallo && <AvisoDeError titulo={fallo.titulo} accion={!caido && <Button variant="outlined" onClick={() => void preguntar()} sx={TOCA}>Reintentar</Button>}>{fallo.texto}</AvisoDeError>}
      <Box role="status" sx={SOLO_LECTOR}>{anuncio}</Box>
      <Box sx={{ ...HOJA, '& > :first-of-type': { borderTop: 0 } }}>
        {renglonesDe(vista).map(({ clase, doc }) => {
          const t = DOCUMENTO[clase]
          const e = envio(clase, doc?.id)
          return (
            <Renglon key={clase} nombre={t.titulo} idFoco={`documento-${clase}`} titulo={t.titulo} listo={!!doc} falta={!doc} enFicha={false} detalle={doc ? textoDelSubido(doc) : t.ayuda}
              acciones={doc ? <Reemplazar que={t.el} enFicha={false} apagado={apagado} onElegir={(que) => subida.elegir(que, e)} /> : (
                <>
                  <Accion etiqueta={`Tomar fotos ${t.del}`} enFicha={false} apagado={apagado} principal onClick={() => subida.elegir('fotos', e)}>Tomar fotos</Accion>
                  <Accion etiqueta={`Subir PDF ${t.del}`} enFicha={false} apagado={apagado} onClick={() => subida.elegir('pdf', e)}>Subir PDF</Accion>
                </>
              )}>
              {subida.estado(clase, doc?.id)}
            </Renglon>
          )
        })}
      </Box>
      {subida.campos}
      {!subida.conFotos && <NoSalir subiendo={subida.subiendo} ocupado={subida.ocupado} />}
    </MarcoDePaso>
  )
}

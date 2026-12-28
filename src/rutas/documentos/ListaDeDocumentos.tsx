import MoreVertIcon from '@mui/icons-material/MoreVert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ErrorDeApi } from '../../api/errores'
import { useAviso } from '../../componentes/Avisos'
import { crearCandado } from '../../lib/candado'
import { mensajeDe } from '../configuracion/datos'
import { subirDocumento, useAbrirDocumento } from './datos'
import { EliminarDocumento } from './EliminarDocumento'
import { Fotos } from './Fotos'
import { Avance, AvisoDeError, FALTA, IconoDeEstado, TOCA } from './piezas'
import { SelectorDeArchivo, tomar } from './SelectorDeArchivo'
import { diaDe, DOCUMENTO, falloDeSubida, MAX_PDF, renglones, textoDelSubido, tituloDelFallo, type Clase, type Documento, type Fallo, type ListaDeDocumentos as Lista } from './textos'
import { VerDocumento } from './VerDocumento'

interface Destino { clase: Clase; reemplaza: string | undefined }

/** Lo que se nota sin mandarlo; lo demás lo revisa la API. */
async function rechazoDelPdf(archivo: File): Promise<ErrorDeApi | null> {
  if (archivo.size > MAX_PDF) return new ErrorDeApi(413, { codigo: 'ARCHIVO_DEMASIADO_GRANDE', mensaje: '' })
  const inicio = await archivo.slice(0, 5).text().catch(() => '')
  return inicio === '%PDF-' ? null : new ErrorDeApi(422, { codigo: 'PDF_INVALIDO', mensaje: '' })
}

/**
 * Los documentos para subir, uno por renglón: la misma lista en el paso «Documentos» y en la ficha (`enFicha`), que no sube lo que falta. El cajero sube;
 * abrir y reemplazar son de supervisor y administrador, y eliminar, del administrador.
 */
export function ListaDeDocumentos({ titularId, nombre, d, rol, zona, activo, enFicha, onLista, onReleer }: {
  titularId: string; nombre: string; d: Lista; rol: string | undefined; zona: string | undefined
  /** Dado de baja no recibe ni cambia documentos. */
  activo: boolean
  enFicha: boolean; onLista: (d: Lista) => void; onReleer: () => void
}) {
  const avisar = useAviso()
  const supervisa = rol === 'supervisor' || rol === 'administrador'
  const [pdf, setPdf] = useState<{ clase: Clase; parte: number } | null>(null)
  const [fallo, setFallo] = useState<Destino & { fallo: Fallo; archivo: File } | null>(null)
  const [fotos, setFotos] = useState<Destino & { archivos: File[] } | null>(null)
  // El archivo vive en memoria mientras se ve; al cerrarlo, o al salir, se suelta.
  const [viendo, setViendo] = useState<{ doc: Documento; url: string } | null>(null)
  const abierto = useRef<string | null>(null)
  const soltar = () => { if (abierto.current) URL.revokeObjectURL(abierto.current); abierto.current = null }
  const [eliminando, setEliminando] = useState<Documento | null>(null)
  const abrir = useAbrirDocumento()
  const abriendo = useRef(crearCandado())
  const control = useRef<AbortController | null>(null)
  const destino = useRef<Destino | null>(null)
  const campoPdf = useRef<HTMLInputElement>(null)
  const campoFotos = useRef<HTMLInputElement>(null)
  // Al salir de la pantalla ya no hay a quién decirle si se subió.
  useEffect(() => () => { control.current?.abort(); if (abierto.current) URL.revokeObjectURL(abierto.current) }, [])

  const elegir = (que: 'fotos' | 'pdf', x: Destino) => { destino.current = x; setFallo(null); abrir.reset(); tomar(que === 'pdf' ? campoPdf : campoFotos) }
  const verlo = (doc: Documento) => {
    // Cada apertura queda registrada: dos clics seguidos son una.
    if (!abriendo.current.tomar()) return
    abrir.mutate({ doc }, { onSuccess: (b) => { soltar(); abierto.current = URL.createObjectURL(b); setViendo({ doc, url: abierto.current }) }, onError: onReleer, onSettled: () => abriendo.current.soltar() })
  }
  const listo = (lista: Lista, clase: Clase) => {
    onLista(lista)
    avisar(`${DOCUMENTO[clase].titulo}: documento guardado`)
    setTimeout(() => document.getElementById(`documento-${clase}`)?.focus(), 0)
  }
  const mandarPdf = async (x: Destino, archivo: File) => {
    if (control.current) return
    const c = new AbortController()
    control.current = c
    setFallo(null)
    setPdf({ clase: x.clase, parte: 0 })
    try {
      const rechazo = await rechazoDelPdf(archivo)
      if (rechazo) throw rechazo
      listo(await subirDocumento(titularId, x.clase, { pdf: archivo }, x.reemplaza, { senal: c.signal, onAvance: (parte) => setPdf({ clase: x.clase, parte }) }), x.clase)
    } catch (e) {
      if (!c.signal.aborted) setFallo({ ...x, archivo, fallo: falloDeSubida(e, 'pdf') })
      // Pudo guardarse, o alguien más lo cambió.
      onReleer()
    } finally {
      control.current = null
      setPdf(null)
    }
  }

  return (
    <>
      {renglones(d).map(({ clase, doc, falta }) => {
        const t = DOCUMENTO[clase]
        const x = { clase, reemplaza: doc?.id }
        const comun = { enFicha, apagado: pdf !== null }
        const acciones: ReactNode = !doc ? (!enFicha && activo && (
          <>
            <Accion {...comun} onClick={() => elegir('fotos', x)}>Tomar fotos</Accion>
            <Accion {...comun} onClick={() => elegir('pdf', x)}>Subir PDF</Accion>
          </>
        )) : supervisa && (
          <>
            <Accion {...comun} etiqueta={`Abrir ${t.el}`} onClick={() => verlo(doc)}>{abrir.isPending && abrir.variables.doc.id === doc.id ? 'Abriendo…' : 'Abrir'}</Accion>
            {activo && <Reemplazar {...comun} que={t.el} onElegir={(que) => elegir(que, x)} />}
            {activo && rol === 'administrador' && <MasAcciones que={t.el} apagado={pdf !== null} onEliminar={() => setEliminando(doc)} />}
          </>
        )
        return (
          <Box key={clase} role="group" aria-label={t.titulo} sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 3, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
            <Box sx={{ display: 'flex', flexDirection: enFicha ? 'column' : { xs: 'column', sm: 'row' }, alignItems: enFicha ? 'stretch' : { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between', gap: enFicha ? 0 : 3 }}>
              <Box sx={{ display: 'flex', gap: 2, minWidth: 0 }}>
                <IconoDeEstado listo={!falta} />
                <Box sx={{ minWidth: 0 }}>
                  <Box id={`documento-${clase}`} tabIndex={-1} sx={{ outline: 'none' }}><strong>{t.titulo}</strong>{!doc && !enFicha && <Box component="span" sx={FALTA}> · Falta</Box>}</Box>
                  <Box sx={{ color: 'text.secondary', overflowWrap: 'anywhere', ...(!doc && enFicha ? FALTA : {}) }}>
                    {doc ? (enFicha ? `Subido el ${diaDe(doc.subidoEn, zona)} · ${doc.subidoPor.nombre}` : textoDelSubido(doc, zona)) : enFicha ? 'Falta' : t.ayuda}
                  </Box>
                </Box>
              </Box>
              {acciones && <Box sx={{ display: 'flex', gap: enFicha ? 0 : 2, alignItems: 'center', flexShrink: 0, ...(enFicha ? { ml: 6 } : { '& .MuiButton-root': { flex: { xs: 1, sm: 'none' } } }) }}>{acciones}</Box>}
            </Box>
            {pdf?.clase === clase && <Avance que={t.el} parte={pdf.parte} onCancelar={() => control.current?.abort()} />}
            {/* En duda y ya hay otro en la lista: sí se subió. */}
            {fallo?.clase === clase && !pdf && !(fallo.fallo.dudoso && doc?.id !== fallo.reemplaza) && (
              <AvisoDeError titulo={tituloDelFallo(fallo.fallo, t.el)} accion={fallo.fallo.reintenta && <Button variant="outlined" onClick={() => void mandarPdf(fallo, fallo.archivo)} sx={TOCA}>Reintentar</Button>}>{fallo.fallo.texto}</AvisoDeError>
            )}
            {abrir.error && abrir.variables?.doc.clase === clase && <AvisoDeError titulo={`No se pudo abrir ${t.el}.`}>{mensajeDe(abrir.error)}</AvisoDeError>}
          </Box>
        )
      })}
      <SelectorDeArchivo ref={campoPdf} etiqueta="Documento en PDF" que="pdf" onElegir={([a]) => { if (destino.current && a) void mandarPdf(destino.current, a) }} />
      <SelectorDeArchivo ref={campoFotos} etiqueta="Fotos del documento" que="fotos" onElegir={(archivos) => { if (destino.current) setFotos({ ...destino.current, archivos }) }} />
      {fotos && <Fotos titularId={titularId} clase={fotos.clase} reemplaza={fotos.reemplaza} iniciales={fotos.archivos} onCerrar={() => setFotos(null)} onFallo={onReleer} onSubido={(lista) => { setFotos(null); listo(lista, fotos.clase) }} />}
      {viendo && <VerDocumento doc={viendo.doc} url={viendo.url} nombre={nombre} zona={zona} onCerrar={() => { setViendo(null); soltar(); abrir.reset() }} />}
      {eliminando && <EliminarDocumento doc={eliminando} onCerrar={() => setEliminando(null)} onListo={(lista) => { onLista(lista); setEliminando(null); avisar('Documento eliminado') }} onFallo={onReleer} />}
    </>
  )
}

const Accion = ({ etiqueta, enFicha, apagado, onClick, children }: { etiqueta?: string; enFicha: boolean; apagado: boolean; onClick: () => void; children: ReactNode }) => (
  <Button variant={enFicha ? 'text' : 'outlined'} aria-label={etiqueta} disabled={apagado} onClick={onClick} sx={{ ...TOCA, ...(enFicha ? { px: 2 } : {}) }}>{children}</Button>
)

function Reemplazar({ que, enFicha, apagado, onElegir }: { que: string; enFicha: boolean; apagado: boolean; onElegir: (x: 'fotos' | 'pdf') => void }) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  const id = useId()
  const elegir = (x: 'fotos' | 'pdf') => { setAncla(null); onElegir(x) }
  return (
    <>
      <Button id={id} variant={enFicha ? 'text' : 'outlined'} aria-label={`Reemplazar ${que}`} aria-haspopup="menu" aria-expanded={!!ancla} disabled={apagado} onClick={(e) => setAncla(e.currentTarget)} sx={{ ...TOCA, ...(enFicha ? { px: 2 } : {}) }}>Reemplazar</Button>
      <Menu anchorEl={ancla} open={!!ancla} onClose={() => setAncla(null)} slotProps={{ list: { 'aria-labelledby': id } }}>
        <MenuItem onClick={() => elegir('fotos')} sx={TOCA}>Tomar fotos</MenuItem>
        <MenuItem onClick={() => elegir('pdf')} sx={TOCA}>Subir PDF</MenuItem>
      </Menu>
    </>
  )
}

function MasAcciones({ que, apagado, onEliminar }: { que: string; apagado: boolean; onEliminar: () => void }) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  return (
    <>
      <IconButton aria-label={`Más acciones de ${que}`} aria-haspopup="menu" aria-expanded={!!ancla} disabled={apagado} onClick={(e) => setAncla(e.currentTarget)} sx={{ width: 44, height: 44, color: 'text.primary' }}><MoreVertIcon aria-hidden="true" fontSize="small" /></IconButton>
      <Menu anchorEl={ancla} open={!!ancla} onClose={() => setAncla(null)}>
        <MenuItem onClick={() => { setAncla(null); onEliminar() }} sx={{ ...TOCA, color: 'error.main' }}>Eliminar</MenuItem>
      </Menu>
    </>
  )
}

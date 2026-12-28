import Box from '@mui/material/Box'
import { useState, type ReactNode } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { formatoFechaHora } from '../../lib/formato'
import { subirDocumento } from './datos'
import { EliminarDocumento } from './EliminarDocumento'
import { FALTA } from './piezas'
import { Accion, MasAcciones, Reemplazar, Renglon } from './Renglon'
import { diaDe, DOCUMENTO, renglones, textoDelSubido, type Clase, type Documento, type ListaDeDocumentos as Lista } from './textos'
import { useSubida, type Envio } from './useSubida'
import { useVisor } from './useVisor'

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
  const [eliminando, setEliminando] = useState<Documento | null>(null)
  const visor = useVisor(onReleer)
  const subida = useSubida({ etiquetas: { pdf: 'Documento en PDF', fotos: 'Fotos del documento' }, onReleer, onListo: (lista, e) => {
    onLista(lista)
    avisar(`${DOCUMENTO[e.clave as Clase].titulo}: documento guardado`)
    setTimeout(() => document.getElementById(`documento-${e.clave}`)?.focus(), 0)
  } })
  const envio = (clase: Clase, reemplaza?: string): Envio => ({ clave: clase, el: DOCUMENTO[clase].el, del: DOCUMENTO[clase].del, reemplaza, mandar: (a, x) => subirDocumento(titularId, clase, a, reemplaza, x) })
  const elegir = (que: 'fotos' | 'pdf', e: Envio) => { visor.limpiar(); subida.elegir(que, e) }
  const ver = (doc: Documento) => visor.ver({
    id: doc.id, el: DOCUMENTO[doc.clase].el, titulo: DOCUMENTO[doc.clase].titulo, nombre, archivo: `${doc.clase.replaceAll('_', '-')}.pdf`,
    filas: [['Subido', formatoFechaHora(doc.subidoEn, zona)], ['Lo subió', doc.subidoPor.nombre], ...(doc.paginas !== null ? [['Fotos', String(doc.paginas)] as [string, string]] : [])],
  })

  return (
    <>
      {renglones(d).map(({ clase, doc, falta }) => {
        const t = DOCUMENTO[clase]
        const e = envio(clase, doc?.id)
        const comun = { enFicha, apagado: subida.ocupado }
        const acciones: ReactNode = !doc ? (!enFicha && activo && (
          <>
            <Accion {...comun} onClick={() => elegir('fotos', e)}>Tomar fotos</Accion>
            <Accion {...comun} onClick={() => elegir('pdf', e)}>Subir PDF</Accion>
          </>
        )) : supervisa && (
          <>
            <Accion {...comun} etiqueta={`Abrir ${t.el}`} onClick={() => ver(doc)}>{visor.abriendo === doc.id ? 'Abriendo…' : 'Abrir'}</Accion>
            {activo && <Reemplazar {...comun} que={t.el} onElegir={(que) => elegir(que, e)} />}
            {activo && rol === 'administrador' && <MasAcciones que={t.el} apagado={subida.ocupado} onEliminar={() => setEliminando(doc)} />}
          </>
        )
        return (
          <Renglon key={clase} nombre={t.titulo} idFoco={`documento-${clase}`} titulo={t.titulo} listo={!falta} falta={!doc && !enFicha} enFicha={enFicha} acciones={acciones}
            detalle={doc ? (enFicha ? `Subido el ${diaDe(doc.subidoEn, zona)} · ${doc.subidoPor.nombre}` : textoDelSubido(doc, zona)) : enFicha ? <Box component="span" sx={FALTA}>Falta</Box> : t.ayuda}>
            {subida.estado(clase, doc?.id)}
            {doc && visor.fallo(doc.id)}
          </Renglon>
        )
      })}
      {subida.campos}
      {visor.dialogo}
      {eliminando && <EliminarDocumento doc={eliminando} onCerrar={() => setEliminando(null)} onListo={(lista) => { onLista(lista); setEliminando(null); avisar('Documento eliminado') }} onFallo={onReleer} />}
    </>
  )
}

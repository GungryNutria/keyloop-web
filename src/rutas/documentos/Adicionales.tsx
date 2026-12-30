import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { formatoFechaHora } from '../../lib/formato'
import { SUPERFICIE } from '../titular/Seccion'
import { AgregarAdicional, ID_DESCRIPCION } from './AgregarAdicional'
import { subirDocumento } from './datos'
import { EliminarDocumento } from './EliminarDocumento'
import { Accion, MasAcciones, Reemplazar, Renglon } from './Renglon'
import { adicionalesDe, nombreDelAdicional, textoDelSubido, TOPE_ADICIONALES, type Documento, type ListaDeDocumentos as Lista } from './textos'
import { useSubida, type Envio } from './useSubida'
import { useVisor } from './useVisor'

const NUEVO = 'adicional-nuevo'
const enfocar = (id: string) => setTimeout(() => document.getElementById(id)?.focus(), 0)

/**
 * Spec 050 (enmienda A4, frame 23): los adicionales en la pantalla Documentos de la ficha, para todos los tipos. Con los permisos de la API: los tres
 * roles agregan; supervisor y administrador abren y reemplazan; el administrador elimina con motivo. No cuentan en «Faltan».
 */
export function Adicionales({ titularId, nombre, d, rol, zona, onLista, onReleer }: {
  titularId: string; nombre: string; d: Lista; rol: string | undefined; zona: string | undefined; onLista: (d: Lista) => void; onReleer: () => void
}) {
  const avisar = useAviso()
  const supervisa = rol === 'supervisor' || rol === 'administrador'
  const [descripcion, setDescripcion] = useState('')
  const [eliminando, setEliminando] = useState<Documento | null>(null)
  const visor = useVisor(onReleer)
  // Sus propios campos de archivo: «Para subir» tiene los suyos en la misma pantalla.
  const subida = useSubida({ etiquetas: { pdf: 'Archivo adicional en PDF', fotos: 'Fotos del archivo adicional' }, onReleer, onListo: (lista, e) => {
    const antes = new Set(d.documentos.map((x) => x.id))
    const llego = e.clave === NUEVO ? adicionalesDe(lista).find((x) => !antes.has(x.id)) : null
    onLista(lista)
    avisar(`${e.el}: documento guardado`)
    if (e.clave === NUEVO) setDescripcion('')
    enfocar(llego ? `documento-${llego.id}` : e.clave === NUEVO ? ID_DESCRIPCION : `documento-${e.reemplaza}`)
  } })
  const envio = (clave: string, nombreDelArchivo: string, reemplaza?: string): Envio => ({
    clave, el: nombreDelArchivo, del: `de ${nombreDelArchivo}`, reemplaza, mandar: (a, x) => subirDocumento(titularId, 'adicional', a, reemplaza, x, nombreDelArchivo),
  })
  const elegir = (que: 'fotos' | 'pdf', e: Envio) => { visor.limpiar(); subida.elegir(que, e) }
  const ver = (x: Documento) => visor.ver({
    id: x.id, el: nombreDelAdicional(x), titulo: nombreDelAdicional(x), nombre, archivo: 'adicional.pdf',
    filas: [['Subido', formatoFechaHora(x.subidoEn, zona)], ['Lo subió', x.subidoPor.nombre], ...(x.paginas !== null ? [['Fotos', String(x.paginas)] as [string, string]] : [])],
  })

  const adicionales = adicionalesDe(d)
  const lleno = adicionales.length >= TOPE_ADICIONALES
  return (
    <Box component="section" aria-labelledby="adicionales" sx={SUPERFICIE}>
      <Box sx={{ px: 4, py: 2.5 }}>
        <Typography id="adicionales" component="h2" sx={{ fontSize: 16, fontWeight: 700 }}>Adicionales (opcional) · {adicionales.length} de {TOPE_ADICIONALES}</Typography>
        <Typography sx={{ color: 'text.secondary' }}>Cualquier otro archivo, por ejemplo una carta poder.</Typography>
      </Box>
      {adicionales.map((x) => {
        const n = nombreDelAdicional(x)
        const clave = `adicional-${x.id}`
        const comun = { enFicha: false, apagado: subida.ocupado }
        return (
          <Renglon key={x.id} nombre={n} idFoco={`documento-${x.id}`} titulo={n} listo falta={false} enFicha={false} detalle={textoDelSubido(x, zona)}
            acciones={supervisa && (
              <>
                <Accion {...comun} etiqueta={`Abrir ${n}`} onClick={() => ver(x)}>{visor.abriendo === x.id ? 'Abriendo…' : 'Abrir'}</Accion>
                <Reemplazar {...comun} que={n} onElegir={(que) => elegir(que, envio(clave, n, x.id))} />
                {rol === 'administrador' && <MasAcciones que={n} apagado={subida.ocupado} onEliminar={() => setEliminando(x)} />}
              </>
            )}>
            {subida.estado(clave, x.id)}
            {visor.fallo(x.id)}
          </Renglon>
        )
      })}
      <AgregarAdicional descripcion={descripcion} onDescripcion={setDescripcion} subiendo={subida.ocupado && subida.estado(NUEVO) !== null} apagado={subida.ocupado}
        estado={subida.estado(NUEVO)} onAgregar={(que, n) => elegir(que, envio(NUEVO, n))}
        lleno={lleno ? `Ya tiene ${TOPE_ADICIONALES}, el máximo. Un administrador puede eliminar uno para agregar otro.` : null} />
      {subida.campos}
      {visor.dialogo}
      {eliminando && <EliminarDocumento doc={eliminando} onCerrar={() => setEliminando(null)} onListo={(lista) => { onLista(lista); setEliminando(null); avisar('Documento eliminado'); enfocar(ID_DESCRIPCION) }} onFallo={onReleer} />}
    </Box>
  )
}

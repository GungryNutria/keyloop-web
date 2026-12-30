import Box from '@mui/material/Box'
import { useState, type ReactNode } from 'react'
import { Campo } from '../../componentes/Campo'
import { Accion } from './Renglon'
import { MAX_DESCRIPCION } from './textos'

export const ID_DESCRIPCION = 'adicional-descripcion'

/**
 * Spec 050 (A4, frames 16, 17, 20 y 23): el renglón para agregar un adicional, igual en el alta y en la ficha. Sin «Qué es» no se abre el selector:
 * se marca el campo y el foco va ahí. `lleno` cambia el renglón por su texto; `estado`, el avance de la subida, va debajo.
 */
export function AgregarAdicional({ descripcion, onDescripcion, lleno, subiendo, apagado, estado, onAgregar }: {
  descripcion: string; onDescripcion: (x: string) => void
  /** Ya tiene el máximo: lo que dice en lugar del campo. */ lleno: ReactNode | null
  /** Se sube este: el campo se apaga con lo escrito. */ subiendo: boolean
  apagado: boolean; estado: ReactNode; onAgregar: (que: 'fotos' | 'pdf', nombre: string) => void
}) {
  const [sinDescripcion, setSinDescripcion] = useState(false)
  const agregar = (que: 'fotos' | 'pdf') => {
    const nombre = descripcion.trim()
    if (!nombre) { setSinDescripcion(true); setTimeout(() => document.getElementById(ID_DESCRIPCION)?.focus(), 0); return }
    onAgregar(que, nombre)
  }
  return (
    <Box role="group" aria-label="Agregar un archivo adicional" sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 3, display: 'grid', gap: 2 }}>
      {lleno ? <Box sx={{ color: 'text.secondary' }}>{lleno}</Box> : (
        <>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) auto' }, gap: 2, alignItems: 'end' }}>
            <Campo etiqueta="Qué es" id={ID_DESCRIPCION} value={descripcion} disabled={subiendo} placeholder="Por ejemplo: carta poder"
              onChange={(e) => { onDescripcion(e.target.value); if (e.target.value.trim()) setSinDescripcion(false) }}
              // Enter no manda el formulario de alrededor (en el alta, avanzaría).
              onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
              error={sinDescripcion} helperText={sinDescripcion ? 'Escribe qué es antes de subirlo.' : undefined} slotProps={{ htmlInput: { maxLength: MAX_DESCRIPCION } }} />
            <Box sx={{ display: 'flex', gap: 2, '& .MuiButton-root': { flex: { xs: 1, sm: 'none' }, whiteSpace: 'nowrap' }, mb: sinDescripcion ? 3.5 : 0 }}>
              <Accion enFicha={false} apagado={apagado} etiqueta="Tomar fotos del archivo adicional" onClick={() => agregar('fotos')}>Tomar fotos</Accion>
              <Accion enFicha={false} apagado={apagado} etiqueta="Subir PDF del archivo adicional" onClick={() => agregar('pdf')}>Subir PDF</Accion>
            </Box>
          </Box>
          {estado}
        </>
      )}
    </Box>
  )
}

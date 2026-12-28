import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { AvisoDeError, FALTA, SOLO_LECTOR, TOCA } from '../documentos/piezas'
import { Leer, type TextoPorLeer } from './Leer'
import { Recuadro, SIN_DIBUJO, type Dibujo } from './Recuadro'
import { FIRMA, type ClaseFirma } from './textos'
import { MAX_LINEAS } from './trazo'

// Spec 045: leer y firmar, igual en la caja (`Firmar.tsx`) y en el celular del cliente (`src/firma-publica`). Aquí no entra nada de la sesión, del
// enrutador ni del resto de la aplicación: la página pública no lo carga.

const PIE = { borderTop: 1, borderColor: 'hairline', bgcolor: 'background.paper', px: 4, py: 3, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'flex-end', gap: { xs: 2, sm: 4 }, flexShrink: 0 } as const

/** Frames 24, 11 y 15. */
export function PantallaDeLectura({ texto, encabezado, aviso, leido, onFinal, onFirmar, nota, otra }: {
  texto: TextoPorLeer; /** Arriba del texto, y se va con él. */ encabezado?: ReactNode; aviso: string | null; leido: boolean; onFinal: () => void; onFirmar: () => void
  /** Junto a «Firmar», cuando ya se puede. */ nota?: ReactNode; /** Otra salida. */ otra?: ReactNode
}) {
  return (
    <>
      {aviso && <Box sx={{ px: 4, pt: 3, bgcolor: 'background.paper' }}><AvisoDeError>{aviso}</AvisoDeError></Box>}
      <Leer texto={texto} encabezado={encabezado} onFinal={onFinal} />
      <Box sx={PIE}>
        <Box role="status" sx={{ position: 'relative', textAlign: 'center', ...FALTA }}>{leido ? <Box component="span" sx={SOLO_LECTOR}>Ya puedes firmar.</Box> : 'Baja hasta el final para poder firmar.'}</Box>
        {leido && nota && <Box sx={{ color: 'text.secondary', fontSize: 14, maxWidth: { sm: 560 } }}>{nota}</Box>}
        <Button variant="contained" disabled={!leido} onClick={onFirmar} sx={{ minHeight: 52, minWidth: { sm: 240 }, fontSize: 17, order: { sm: 2 } }}>Firmar</Button>
        {otra}
      </Box>
    </>
  )
}

/** Frames 12 y 16. `datos`: lo que lleva el documento. */
export function PantallaDeFirma({ clase, dibujo, onDibujo, error, onSinError, guardando, onGuardar, datos }: {
  clase: ClaseFirma; dibujo: Dibujo; onDibujo: Dispatch<SetStateAction<Dibujo>>; error: string | null; onSinError: () => void; guardando: boolean; onGuardar: () => void; datos: ReactNode
}) {
  const hayFirma = dibujo.lineas.length > 0
  return (
    <>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'none' }}>
        <Box sx={{ maxWidth: 952, mx: 'auto', p: 4, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
          <Box sx={{ fontSize: 18 }}>{FIRMA[clase].declaracion}</Box>
          <Recuadro dibujo={dibujo} onDibujo={(x) => { onSinError(); onDibujo(x) }} apagado={guardando} />
          {error && <AvisoDeError>{error}</AvisoDeError>}
          {dibujo.lineas.length >= MAX_LINEAS && <AvisoDeError>Ya no caben más trazos. Si falta algo, borra y repite la firma.</AvisoDeError>}
          <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'flex-start' }, gap: 3 }}>
            <Box sx={{ display: 'grid', gap: 1, overflowWrap: 'anywhere' }}>{datos}</Box>
            <Button variant="outlined" disabled={guardando || !hayFirma} onClick={() => { onDibujo(SIN_DIBUJO); onSinError() }} sx={{ ...TOCA, flexShrink: 0 }}>Borrar y repetir</Button>
          </Box>
        </Box>
      </Box>
      <Box sx={PIE}>
        <Box role="status">{guardando ? 'Guardando la firma…' : ''}</Box>
        <Button variant="contained" disabled={!hayFirma} loading={guardando} onClick={onGuardar} sx={{ minHeight: 52, minWidth: { sm: 260 }, fontSize: 17 }}>Aceptar y firmar</Button>
      </Box>
    </>
  )
}

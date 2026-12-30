import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { EnLaBarra, Marco } from '../firma-publica/piezas'
import { AvisoDeError, FALTA } from '../rutas/documentos/piezas'
import type { Paso } from './api'
import type { Registro } from './registro'
import { SeguirDespues } from './SeguirDespues'
import { pasosDe, TITULO } from './textos'

const ANCHO = { maxWidth: 640, width: '100%', mx: 'auto', boxSizing: 'border-box' } as const
export const HOJA = { bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 } as const
export const UNA_COLUMNA = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' } as const
/** Con letra grande no se parte la palabra: si no caben los dos, van uno abajo del otro. El `&&` es porque en el celular el tema pone su propio mínimo.
 * A menos de 360, menos margen a los lados para que sigan juntos: en dos renglones, con la letra al 200 %, el pie se come la pantalla. */
const GRANDE = { height: 'auto', fontSize: 17, flex: 1, px: 2, '@media (min-width: 360px)': { px: 4 }, whiteSpace: 'nowrap', '&&': { minHeight: 52, minWidth: 'max-content' } } as const

export interface Fallo { titulo: string; texto: string }

/** Un paso (frames 20 a 37): avance, contenido y, abajo, Atrás y Siguiente siempre a la vista. */
export function MarcoDePaso({ registro, paso, foco, siguiente = 'Siguiente', bloqueo, fallo, guardando = false, sinAtras = false, sinGuardar = false, onSiguiente, onAtras, children }: {
  registro: Registro; paso: Paso
  /** A dónde va el foco al entrar; por omisión, al título. */ foco?: string | null
  siguiente?: string; /** Por qué no se puede seguir. */ bloqueo?: string | null; fallo?: Fallo | null; guardando?: boolean; sinAtras?: boolean
  /** Hay algo escrito que se guarda al tocar Siguiente. */ sinGuardar?: boolean
  onSiguiente: () => void; onAtras?: () => void; children: ReactNode
}) {
  const [despues, setDespues] = useState(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  const alEntrar = useRef(foco)
  const idBloqueo = useId()
  const pasos = pasosDe(registro.vista.tipo)
  const n = pasos.indexOf(paso)
  useEffect(() => { const e = alEntrar.current ? document.getElementById(alEntrar.current) : null; (e ?? titulo.current)?.focus() }, [])
  const enviar = (e: FormEvent) => { e.preventDefault(); if (!bloqueo && !guardando) onSiguiente() }
  return (
    <Marco seVa titulo={registro.vista.privada} accion={<EnLaBarra onClick={() => setDespues(true)}>Seguir después</EnLaBarra>}>
      <Box component="form" noValidate autoComplete="on" onSubmit={enviar} sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', position: 'relative' }}>
          <Box sx={{ ...ANCHO, ...UNA_COLUMNA, p: 4, gap: 4 }}>
            <Box>
              <Box aria-hidden="true" sx={{ display: 'flex', gap: 1, mb: 2 }}>{pasos.map((p, i) => <Box key={p} sx={{ flex: 1, height: 6, borderRadius: 3, bgcolor: i <= n ? 'primary.main' : 'hairline' }} />)}</Box>
              <Box role="status" sx={{ fontWeight: 600, fontSize: 14 }}>Paso {n + 1} de {pasos.length}</Box>
              <Typography component="h1" ref={titulo} tabIndex={-1} sx={{ fontSize: 24, fontWeight: 700, outline: 'none' }}>{TITULO[paso]}</Typography>
            </Box>
            {children}
          </Box>
        </Box>
        <Box sx={{ borderTop: 1, borderColor: 'hairline', bgcolor: 'background.paper', flexShrink: 0, maxHeight: '60%', overflowY: 'auto', position: 'sticky', bottom: 0, zIndex: 1 }}>
          <Box sx={{ ...ANCHO, ...UNA_COLUMNA, px: 4, pt: 3, pb: 'calc(12px + env(safe-area-inset-bottom))', gap: 3 }}>
            {fallo && !guardando && <AvisoDeError titulo={fallo.titulo}>{fallo.texto}</AvisoDeError>}
            <Box id={idBloqueo} role="status" sx={{ ...FALTA, display: bloqueo || guardando ? 'block' : 'none' }}>{guardando ? 'Guardando…' : bloqueo}</Box>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
              {onAtras && <Button variant="outlined" disabled={guardando || sinAtras} onClick={onAtras} sx={GRANDE}>Atrás</Button>}
              <Button type="submit" variant="contained" disabled={!!bloqueo} loading={guardando} aria-describedby={bloqueo ? idBloqueo : undefined} sx={GRANDE}>{siguiente}</Button>
            </Box>
          </Box>
        </Box>
      </Box>
      {despues && <SeguirDespues registro={registro} sinGuardar={sinGuardar} onCerrar={() => setDespues(false)} />}
    </Marco>
  )
}

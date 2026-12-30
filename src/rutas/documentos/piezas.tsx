import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import ErrorIcon from '@mui/icons-material/Error'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import LinearProgress from '@mui/material/LinearProgress'
import type { ReactNode } from 'react'
import { cobranza } from '../../tema/tokens'

export const FALTA = { color: cobranza.avisar.ink, fontWeight: 600 } as const
/** En todo lo de documentos los botones miden 44 px a cualquier ancho: se toca con el dedo en el iPad. */
export const TOCA = { minHeight: 44 } as const
/** En el pie de un diálogo: con letra grande el texto va en dos renglones y el botón crece con él. */
export const TOCA_EN_EL_PIE = { ...TOCA, height: 'auto', lineHeight: 1.3, py: 2 } as const

/** Se toca con el dedo (iPad y celular). */
export const conDedo = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
export const OTRA_PESTANA = 'Se abre en otra pestaña. Ciérrala para volver aquí.'
export const SOLO_LECTOR = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const

export const IconoDeEstado = ({ listo }: { listo: boolean }) => (listo
  ? <CheckCircleIcon aria-hidden="true" sx={{ color: cobranza.ok.ink, fontSize: 22, flexShrink: 0 }} />
  : <ErrorIcon aria-hidden="true" sx={{ color: cobranza.avisar.ink, fontSize: 22, flexShrink: 0 }} />)

export const Dato = ({ k, children }: { k: string; children: ReactNode }) => <div><Box component="span" sx={{ color: 'text.secondary' }}>{k}:</Box> {children}</div>

export const AvisoDeError = ({ titulo, children, accion }: { titulo?: string; children: ReactNode; accion?: ReactNode }) => (
  <Box sx={{ border: 1, borderLeft: 4, borderColor: 'error.main', borderRadius: 1, bgcolor: 'background.paper', px: 3, py: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
    <Box role="alert" sx={{ minWidth: 0 }}>{titulo && <Box component="strong" sx={{ display: 'block' }}>{titulo}</Box>}{children}</Box>
    {accion}
  </Box>
)

/** `parte` en 1: ya se mandó todo y la API arma el PDF. `espera`: todavía no le toca; se dice por qué. */
export const Avance = ({ que, parte, espera, onCancelar }: { que: string; parte: number; espera?: string | null; onCancelar: () => void }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Box role={espera ? 'status' : undefined} sx={{ mb: 1 }}>{espera ?? (parte < 1 ? 'Subiendo…' : 'Guardando…')}</Box>
      <LinearProgress aria-label={`Subiendo ${que}`} {...(parte < 1 && !espera ? { variant: 'determinate' as const, value: Math.round(parte * 100) } : {})} />
    </Box>
    <Button variant="outlined" onClick={onCancelar} sx={{ ...TOCA, flexShrink: 0 }}>Cancelar</Button>
  </Box>
)

import Box from '@mui/material/Box'
import { useState, type ChangeEvent } from 'react'
import { colores, fuentes } from '../../tema/tokens'

/**
 * Código de 6 dígitos (maquetas 05 a 07): un solo campo real (teclado numérico, autocompletar del SMS/WhatsApp y pegar) dibujado como
 * 6 casillas. Al completar los 6 dígitos llama `alCompletar` (pegar el código avanza solo).
 */
export function CampoCodigo({ valor, onCambio, alCompletar, error, deshabilitado, idError }: {
  valor: string
  onCambio: (v: string) => void
  alCompletar: (v: string) => void
  error: boolean
  deshabilitado: boolean
  idError?: string
}) {
  const [foco, setFoco] = useState(false)
  const borde = (i: number) =>
    deshabilitado ? `1px solid ${colores.hairline}` : error ? `2px solid ${colores.error}` : foco && i === Math.min(valor.length, 5) ? `2px solid ${colores.focus}` : `1px solid ${colores.inputBorder}`
  return (
    <Box sx={{ position: 'relative', width: 'fit-content', maxWidth: '100%' }}>
      <Box aria-hidden="true" sx={{ display: 'grid', gridTemplateColumns: 'repeat(6, 44px)', gap: 2 }}>
        {Array.from({ length: 6 }, (_, i) => (
          <Box
            key={i}
            sx={{
              height: 52, borderRadius: 1.5, border: borde(i), display: 'flex', alignItems: 'center', justifyContent: 'center',
              bgcolor: deshabilitado ? 'paper' : 'background.paper', color: deshabilitado ? colores.inputBorder : 'text.primary',
              fontFamily: fuentes.mono, fontWeight: 700, fontSize: 22,
            }}
          >
            {valor[i] ?? ''}
          </Box>
        ))}
      </Box>
      <Box
        component="input"
        aria-label="Código de 6 dígitos"
        aria-invalid={error || undefined}
        aria-describedby={idError}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        disabled={deshabilitado}
        value={valor}
        onFocus={() => setFoco(true)}
        onBlur={() => setFoco(false)}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 6)
          onCambio(v)
          if (v.length === 6 && valor.length < 5) alCompletar(v) // pegado o autocompletado, no al teclear el último
        }}
        sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, border: 0, p: 0, fontSize: 16, cursor: 'text' }}
      />
    </Box>
  )
}

import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Typography from '@mui/material/Typography'
import type { KeyboardEvent } from 'react'
import { noSeDevuelven, YA_NO, type Decision, type ErroresDeDevolucion, type MetodoDevolucion } from '../lib/anulacion'
import { formatoMoneda } from '../lib/formato'
import { CampoMonto } from './CampoMonto'

const METODOS: [MetodoDevolucion, string][] = [['efectivo', 'Efectivo'], ['transferencia', 'Transferencia']]

/**
 * Spec 043 (frames 01 a 03 y 05): «¿Se devuelve dinero?», cuánto y cómo, y lo que ya no se podrá devolver. El mismo bloque al solicitar, al
 * anular directo y al autorizar. Ids: `devolucion-si`, `devolucion-monto` y `devolucion-metodo-efectivo` (los usa `useDevolucion`).
 */
export function CamposDevolucion({ total, d, onCambio, errores, enRenglon = false }: {
  /** Lo cobrado en el ticket. */
  total: number
  d: Decision; onCambio: (d: Decision) => void; errores: ErroresDeDevolucion
  /** Al autorizar (05), lo que no se devuelve va como un renglón de la cuenta. */
  enRenglon?: boolean
}) {
  const resto = noSeDevuelven(d, total)
  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Box>
        <Typography id="devolucion-pregunta" sx={{ fontWeight: 700 }}>¿Se devuelve dinero?</Typography>
        <RadioGroup row aria-labelledby="devolucion-pregunta" aria-describedby={errores.devuelve ? 'devolucion-falta' : undefined} value={d.devuelve === null ? '' : d.devuelve ? 'si' : 'no'}
          onChange={(_, v) => onCambio({ ...d, devuelve: v === 'si' })} sx={{ gap: 3 }}>
          {/* Es lo primero del formulario: al abrirlo el foco va aquí. Al autorizar (`enRenglon`) la lista lo conserva. Con el dedo, el círculo mide
              44 px; el margen negativo lo deja alineado con la pregunta. */}
          {([['si', 'Sí'], ['no', 'No']] as const).map(([v, texto]) => (
            <FormControlLabel key={v} value={v} label={texto} control={<Radio size="small" autoFocus={v === 'si' && !enRenglon} slotProps={{ input: { id: `devolucion-${v}` } }} />} sx={{ m: 0, minHeight: { xs: 44, md: 36 }, '& .MuiRadio-root': { p: { xs: '12px', md: '9px' }, ml: { xs: '-12px', md: 0 }, pl: { md: 0 } } }} />
          ))}
        </RadioGroup>
        {errores.devuelve && <Typography id="devolucion-falta" role="alert" color="error" sx={{ fontSize: 13 }}>{errores.devuelve}</Typography>}
      </Box>
      {d.devuelve && (
        <>
          <Box sx={{ '& .MuiInputBase-root': { maxWidth: { sm: 220 } } }}>
            <CampoMonto id="devolucion-monto" etiqueta="Cuánto se devuelve" valor={d.monto} onCambio={(monto) => onCambio({ ...d, monto })} onFocus={(e) => e.target.select()}
              error={!!errores.monto} helperText={errores.monto ?? `Cobrado: ${formatoMoneda(total)}`} />
          </Box>
          <ComoSeDevuelve valor={d.metodo} error={errores.metodo} onCambio={(metodo) => onCambio({ ...d, metodo })} />
        </>
      )}
      {/* Siempre montado: si apareciera junto con su texto, no se anunciaría. */}
      <Box aria-live="polite" sx={resto === null ? { mt: -2.5 } : undefined}>
        {resto !== null && (
          <Box sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, px: 3, py: 2 }}>
            {enRenglon ? (
              <>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, fontWeight: 700 }}>
                  <span>No se devuelven</span>
                  <Box component="span" sx={{ fontFamily: "'Atkinson Hyperlegible Mono', monospace" }}>{formatoMoneda(resto)}</Box>
                </Box>
                {YA_NO}
              </>
            ) : <><strong>No se devuelven {formatoMoneda(resto)}.</strong> {YA_NO}</>}
          </Box>
        )}
      </Box>
    </Box>
  )
}

function ComoSeDevuelve({ valor, error, onCambio }: { valor: MetodoDevolucion | null; error?: string; onCambio: (m: MetodoDevolucion) => void }) {
  const mover = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const otro = valor === 'efectivo' ? 'transferencia' : 'efectivo'
    onCambio(otro)
    setTimeout(() => document.getElementById(`devolucion-metodo-${otro}`)?.focus(), 0)
  }
  return (
    <Box>
      <Typography id="devolucion-metodo" variant="subtitle2" sx={{ mb: 1 }}>Cómo se devuelve</Typography>
      <Box role="radiogroup" aria-labelledby="devolucion-metodo" aria-describedby={error ? 'devolucion-metodo-falta' : undefined} onKeyDown={mover} sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        {METODOS.map(([m, texto], i) => {
          const elegido = m === valor
          return (
            <Chip key={m} id={`devolucion-metodo-${m}`} role="radio" aria-checked={elegido} tabIndex={elegido || (valor === null && i === 0) ? 0 : -1} label={texto} clickable
              color={elegido ? 'primary' : 'default'} variant={elegido ? 'filled' : 'outlined'} onClick={() => onCambio(m)}
              sx={{ height: { xs: 44, md: 32 }, borderRadius: 22, fontSize: 14, fontWeight: 600, px: 0.5, ...(error && !elegido ? { borderColor: 'error.main' } : {}) }} />
          )
        })}
      </Box>
      {error && <Typography id="devolucion-metodo-falta" role="alert" color="error" sx={{ fontSize: 13, mt: 1 }}>{error}</Typography>}
    </Box>
  )
}

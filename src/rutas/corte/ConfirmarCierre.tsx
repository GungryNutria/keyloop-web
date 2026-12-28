import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { Tecla } from '../../componentes/Tecla'
import { formatoFechaConDia, formatoMoneda } from '../../lib/formato'
import { MONO } from './Etiquetas'

export interface ResumenDelCierre {
  saldoInicial: number
  efectivo: number
  gastos: number
  /** Spec 019: reembolsos en efectivo del día. */
  reembolsos: number
  esperado: number
  contado: number
  diferencia: ReactNode
  retiro: number
  saldoAContinuar: number
  observaciones: string
}

/**
 * Frame 07 (UX-D5): el cierre es irreversible, así que pasa por este resumen de lo que se congela. El foco inicial va en Volver
 * (patrón de confirmaciones destructivas) y los errores de la API se leen aquí con `role="alert"`.
 */
export function ConfirmarCierre({ dia, r, cargando, error, onVolver, onConfirmar }: {
  dia: string
  r: ResumenDelCierre
  cargando: boolean
  error: string | null
  onVolver: () => void
  onConfirmar: () => void
}) {
  const completo = useDialogoCompleto()
  const filas: [string, ReactNode, ('fuerte' | 'total')?][] = [
    ['Saldo inicial', formatoMoneda(r.saldoInicial)],
    ['+ Efectivo cobrado', formatoMoneda(r.efectivo)],
    ['− Gastos en efectivo', formatoMoneda(r.gastos)],
    ['− Devoluciones en efectivo', formatoMoneda(r.reembolsos)],
    ['Esperado en caja', formatoMoneda(r.esperado), 'fuerte'],
    ['Contado', formatoMoneda(r.contado)],
    ['Diferencia', r.diferencia],
    ['− Retiro al banco', formatoMoneda(r.retiro)],
    ['Saldo a continuar', formatoMoneda(r.saldoAContinuar), 'total'],
  ]
  const cerrar = () => { if (!cargando) onVolver() }
  return (
    <Dialog open onClose={cerrar} maxWidth="sm" fullWidth fullScreen={completo} aria-labelledby="confirmar-cierre-titulo">
      <TituloDeDialogo id="confirmar-cierre-titulo" onCerrar={cerrar}>Cerrar el día {formatoFechaConDia(dia)}</TituloDeDialogo>
      <DialogContent>
        <Typography sx={{ mb: 3 }}>
          Las cifras se congelan al cerrar. Lo que pase después (anulaciones, cancelaciones) se muestra aparte y se corrige con un ajuste.
        </Typography>
        <Table size="small" aria-label={`Resumen del cierre del ${formatoFechaConDia(dia)}`} sx={{ mb: 3 }}>
          <TableBody>
            {filas.map(([concepto, valor, tipo]) => (
              <TableRow key={concepto} sx={tipo === 'total' ? { '& > *': { borderTop: '2px solid', borderTopColor: 'text.primary' } } : undefined}>
                <TableCell component="th" scope="row" sx={{ fontWeight: tipo ? 700 : 400, pl: 1 }}>{concepto}</TableCell>
                <TableCell align="right" sx={{ ...MONO, fontWeight: tipo ? 700 : 500, whiteSpace: 'nowrap', pr: 1 }}>{valor}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {r.observaciones && <Typography sx={{ mb: 3 }}><b>Observaciones:</b> {r.observaciones}</Typography>}
        <Box sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, px: 2, py: 1.5 }}>
          <Typography>Mañana arranca con <Box component="b" sx={MONO}>{formatoMoneda(r.saldoAContinuar)}</Box> de saldo inicial.</Typography>
        </Box>
        {error && <Typography role="alert" sx={{ mt: 3, color: 'error.main' }}>{error}</Typography>}
      </DialogContent>
      <DialogActions sx={pieDeFormulario}>
        <Button variant="outlined" autoFocus onClick={cerrar} sx={{ gap: 2, minHeight: 44 }}>
          Volver <Tecla>Esc</Tecla>
        </Button>
        <Button variant="contained" onClick={onConfirmar} disabled={cargando} sx={{ gap: 2, minHeight: 44 }}>
          {/* Sin pista de Enter: Enter solo activa el botón con foco (el inicial es Volver), no hay atajo. */}
          {cargando ? <CircularProgress size={18} color="inherit" aria-label="Cerrando" /> : 'Cerrar el día'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

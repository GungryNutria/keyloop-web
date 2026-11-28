import CloseIcon from '@mui/icons-material/Close'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import type { ReactNode } from 'react'
import { useBajoSm } from '../lib/medidas'

/** Diálogos con formulario: por debajo de `sm` van a pantalla completa (UX-D7) y el título lleva "Cerrar" de 44 px. */
export function useDialogoCompleto() {
  return useBajoSm()
}

export function TituloDeDialogo({ id, onCerrar, children }: { id: string; onCerrar: () => void; children: ReactNode }) {
  const completo = useBajoSm()
  return (
    <DialogTitle id={id} sx={{ fontWeight: 700, ...(completo ? { display: 'flex', alignItems: 'center', gap: 1, minHeight: 56, py: 0, pl: 1 } : {}) }}>
      {completo && (
        <IconButton aria-label="Cerrar" onClick={onCerrar}>
          <CloseIcon aria-hidden="true" />
        </IconButton>
      )}
      {children}
    </DialogTitle>
  )
}

/** Pie fijo de un diálogo a pantalla completa: los dos botones lado a lado, de 48 px. */
export const pieDeFormulario = {
  p: 4,
  pt: 0,
  '@media (max-width: 599.95px)': { flexDirection: 'row', pt: 3, borderTop: 1, borderColor: 'divider', '& .MuiButton-root': { flex: 1 } },
} as const

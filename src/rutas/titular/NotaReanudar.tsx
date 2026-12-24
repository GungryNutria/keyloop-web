import Box from '@mui/material/Box'
import type { notaDelCobro } from '../../lib/reanudar'
import { cobranza, suspendidoBorde } from '../../tema/tokens'

/** Spec 036 (06, 07, 09 y 21): lo que se reactiva al confirmar. `id`: la citan los controles de meses que no bajan del mínimo. */
export function NotaReanudar({ id, nota }: { id: string; nota: ReturnType<typeof notaDelCobro> }) {
  const { ink } = cobranza.suspendido
  return (
    <Box id={id} role="note" sx={{ mt: 3, px: 3, py: 2, border: 1, borderColor: suspendidoBorde, borderLeft: `4px solid ${ink}`, borderRadius: 1.5 }}>
      <Box component="strong" sx={{ color: ink, fontWeight: 700 }}>{nota.fuerte}</Box> {nota.resto}
      {nota.detalle && <>{' '}<Box component="span" sx={{ display: 'block' }}>{nota.detalle}</Box></>}
    </Box>
  )
}

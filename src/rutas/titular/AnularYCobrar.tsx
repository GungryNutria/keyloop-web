import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Campo } from '../../componentes/Campo'
import { textoDeLoQueSobra } from '../../lib/anulacion'
import { formatoMoneda } from '../../lib/formato'
import { cobranza } from '../../tema/tokens'
import type { TicketDetalle } from './datos'
import { usePorCobrar } from './porCobrar'
import { reanudarDe } from './TicketAnulado'

// Spec 052 (docs/diseno/052, frames 01 a 04): anular el ticket y cobrar el que lo sustituye en una sola operación, sin solicitud ni
// autorización y con motivo. Aquí solo se pide el motivo: el ticket se anula al confirmar el cobro nuevo.

/** Spec 042: la entrega que no se cobró. No se habla de dinero. */
const entregaSinCobro = (t: TicketDetalle): boolean => !!t.entrega && t.totalCentavos === 0

/**
 * La API no le deja a un cajero entregar un TAG nuevo a un personal especial (spec 042, `loHaceOtro` de `TicketAnulado`): el botón no sale
 * para él. El ticket vigente aún no trae `tagsReutilizables`: lo dicen sus renglones.
 */
export const loHaceOtro = (t: TicketDetalle, rol: string | undefined): boolean =>
  rol === 'cajero' && t.entrega?.tipo === 'personal_especial' && t.renglones.some((r) => r.tipo === 'nuevo_tag')

/**
 * Debajo de «Solicitar anulación» / «Anular ticket». Con una anulación pendiente se ve pero no hace nada, y dice por qué (`aria-disabled`, para
 * que se lea con el foco). Quien la monta decide si sale: vigente, en plazo y sin el formulario de la otra anulación abierto.
 */
export function AnularYCobrar({ t, idTitular, pendiente, abierto, onAbrir, onCerrar }: {
  t: TicketDetalle; idTitular: string; pendiente: boolean; abierto: boolean; onAbrir: () => void; onCerrar: () => void
}) {
  const entrega = entregaSinCobro(t)
  if (abierto) return <FormAnularYCobrar t={t} idTitular={idTitular} entrega={entrega} onCerrar={onCerrar} />
  const id = `anular-y-cobrar-${t.id}`
  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      <Button variant="outlined" aria-disabled={pendiente || undefined} aria-describedby={id} onClick={() => { if (!pendiente) onAbrir() }}
        sx={{ minHeight: { xs: 44, md: 36 }, ...(pendiente ? { color: 'text.disabled', borderColor: 'action.disabledBackground', cursor: 'default', '&:hover': { bgcolor: 'transparent', borderColor: 'action.disabledBackground' } } : {}) }}>
        {entrega ? 'Anular y entregar de nuevo' : 'Anular y cobrar de nuevo'}
      </Button>
      <Typography id={id} variant="body2" sx={{ color: 'text.secondary' }}>
        {pendiente ? 'No se puede mientras haya una anulación pendiente de este ticket.'
          : `Para corregirlo ya: se anula al confirmar ${entrega ? 'la entrega nueva' : 'el cobro nuevo'}, sin autorización.`}
      </Typography>
    </Box>
  )
}

function FormAnularYCobrar({ t, idTitular, entrega, onCerrar }: { t: TicketDetalle; idTitular: string; entrega: boolean; onCerrar: () => void }) {
  const navegar = useNavigate()
  const porCobrar = usePorCobrar()
  const [motivo, setMotivo] = useState('')
  const sobra = textoDeLoQueSobra(t.metodo)
  const accion = entrega ? 'Anular y entregar de nuevo' : 'Anular y cobrar de nuevo'
  // No llama a la API: el ticket se anula al confirmar el cobro. El motivo se guarda aparte (`usePorCobrar`): recargar lo conserva.
  const seguir = () => {
    if (!motivo.trim()) return
    const reanudar = reanudarDe(t)
    navegar(`/titular/${idTitular}/cobrar`, { state: { ref: porCobrar({ anula: t.id, motivo: motivo.trim(), ...(reanudar ? { reanudar } : {}) }) } })
  }
  return (
    <Box component="section" aria-label={`${accion} el ticket ${t.folio}`} onKeyDown={(e) => { if (e.key === 'Escape') onCerrar() }}
      sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3, boxShadow: 8, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
      <Typography variant="h2" component="h2" sx={{ fontSize: 18, fontWeight: 700 }}>{accion} el ticket {t.folio}</Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5, display: 'grid', gap: 1 }}>
        <li>El ticket {t.folio} se anula <strong>al confirmar {entrega ? 'la entrega nueva' : 'el cobro nuevo'}</strong>. Si no lo confirmas, sigue vigente.</li>
        {!entrega && <li>Los <strong>{formatoMoneda(t.totalCentavos)}</strong> que pagó cuentan a favor: si el nuevo sale por menos, devuelves la diferencia; si sale por más, cobras lo que falte.</li>}
        {!entrega && sobra && <li>{sobra}</li>}
      </Box>
      <Campo etiqueta="Motivo (obligatorio)" autoFocus multiline minRows={2} placeholder="Por qué se anula" value={motivo} onChange={(e) => setMotivo(e.target.value)} slotProps={{ htmlInput: { maxLength: 300 } }} />
      <Box role="note" sx={{ bgcolor: cobranza.avisar.bg, borderLeft: `4px solid ${cobranza.avisar.ink}`, borderRadius: 1, px: 3, py: 2 }}>
        <strong>No pide autorización.</strong> Queda en el corte del día con tu nombre y el motivo.
      </Box>
      <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <Button variant="outlined" onClick={onCerrar} sx={{ minHeight: { xs: 44, md: 36 } }}>Volver</Button>
        <Button variant="contained" disabled={!motivo.trim()} onClick={seguir} sx={{ minHeight: { xs: 44, md: 36 } }}>{entrega ? 'Seguir a la entrega' : 'Seguir al cobro'}</Button>
      </Box>
    </Box>
  )
}

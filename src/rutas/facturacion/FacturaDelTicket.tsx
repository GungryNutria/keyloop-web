import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import type { TicketDetalle } from '../titular/datos'
import { EstadoDeFactura } from './EstadoDeFactura'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace" } as const

/** Frame 15: la factura que pidió el ticket. Pendiente, con los datos vigentes de la persona; ya atendida, con los que se usaron (SCRUM-85). */
export function FacturaDelTicket({ factura: f }: { factura: NonNullable<TicketDetalle['factura']> }) {
  return (
    <Box role="group" aria-labelledby="factura-del-ticket" sx={{ borderTop: 1, borderColor: 'hairline', mt: 2, pt: 2, overflowWrap: 'anywhere' }}>
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}><strong id="factura-del-ticket">Factura</strong> <EstadoDeFactura estado={f.estado} /></Box>
      {f.datosFiscales ? (
        <>
          <Typography><span style={MONO}>{f.datosFiscales.rfc}</span> · {f.datosFiscales.razonSocial}</Typography>
          <Typography sx={{ color: 'text.secondary' }}>Correo: {f.datosFiscales.correo}</Typography>
        </>
      ) : <Typography color="error" sx={{ fontWeight: 600 }}>Faltan los datos de facturación.</Typography>}
      {f.datosFiscales && f.cambiaronDespuesDelCobro && <Typography><strong>Los datos cambiaron después del cobro.</strong> El ticket impreso conserva los anteriores.</Typography>}
      {f.folioFiscal && <Typography>Folio fiscal: <span style={MONO}>{f.folioFiscal}</span></Typography>}
      {f.motivo && <Typography>Motivo: {f.motivo}</Typography>}
    </Box>
  )
}

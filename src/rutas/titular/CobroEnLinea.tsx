import InfoIcon from '@mui/icons-material/InfoOutlined'
import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { Link as EnlaceRuta } from 'react-router-dom'
import { formatoFechaHora } from '../../lib/formato'
import { useSesion } from '../../sesion/sesion'
import { avisoDeAnulacionEnLinea, puedeVerPagosEnLinea, RUTA_PAGOS_EN_LINEA } from '../pagos/textos'

/**
 * Spec 020 F2 (frame 10): quién cobró un ticket en línea. No hay cajero: lo aplicó el sistema al confirmarse el pago en Openpay.
 * Nunca lleva datos de la tarjeta.
 */
export function AutorEnLinea({ fecha }: { fecha: string }) {
  const filas: [string, React.ReactNode][] = [
    ['Cobró', <><b>En línea</b> · sin cajero (lo aplicó el sistema al confirmarse el pago)</>],
    ['Pasarela', 'Openpay'],
    ['Pagado el', formatoFechaHora(fecha)],
  ]
  return (
    <Box component="dl" aria-label="Quién cobró" sx={{ display: 'grid', gridTemplateColumns: { xs: '96px minmax(0, 1fr)', sm: '120px minmax(0, 1fr)' }, gap: '6px 12px', fontSize: 14, m: 0, mt: 2, pt: 2, borderTop: 1, borderColor: 'hairline' }}>
      {filas.map(([k, v]) => (
        <Box key={k} sx={{ display: 'contents' }}>
          <Box component="dt" sx={{ color: 'text.secondary' }}>{k}</Box>
          <Box component="dd" sx={{ m: 0 }}>{v}</Box>
        </Box>
      ))}
    </Box>
  )
}

/**
 * Frame 10, columna de acciones: anular un ticket en línea devuelve el dinero sin que salga de la caja. `TicketDto` no trae el medio del pago, así
 * que el texto dice los dos casos, y va sin monto: por SPEI se devuelve también el cargo por servicio.
 */
export function AvisoAnulacionEnLinea() {
  const rol = useSesion().data?.usuario.rol
  const veLosPagos = !!rol && puedeVerPagosEnLinea(rol)
  return (
    <>
      <Box role="note" sx={{ display: 'flex', gap: 1.5, border: 1, borderColor: 'primary.main', borderRadius: 1.5, p: 2, bgcolor: 'background.paper' }}>
        <InfoIcon fontSize="small" color="primary" aria-hidden="true" sx={{ mt: '2px' }} />
        <Typography variant="body2">
          <b>Si se anula, se devuelve lo que pagó en línea.</b> {avisoDeAnulacionEnLinea(veLosPagos)}
        </Typography>
      </Box>
      {veLosPagos && (
        <Link component={EnlaceRuta} to={RUTA_PAGOS_EN_LINEA} variant="body2">Ver los pagos en línea ›</Link>
      )}
    </>
  )
}

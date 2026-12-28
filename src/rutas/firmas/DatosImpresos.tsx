import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import { Link as Enlace } from 'react-router-dom'
import { AvisoDeError, Dato, TOCA } from '../documentos/piezas'
import { useImpreso } from './datos'
import { textoDelDomicilio, type ClaseFirma } from './textos'

/** Antes de firmar, la cajera los confirma con la persona: van en el documento firmado, que ya no se corrige. */
export function DatosImpresos({ titularId, clase }: { titularId: string; /** Uno que se pueda firmar: llevan los mismos datos. */ clase: ClaseFirma }) {
  const q = useImpreso(titularId, clase)
  return (
    <Box role="group" aria-label="Datos que salen impresos" sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 3, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 2 }}>
      {q.isError && !q.data ? <AvisoDeError titulo="No se pudieron leer los datos que salen impresos." accion={<Button variant="outlined" onClick={() => void q.refetch()} sx={TOCA}>Reintentar</Button>}>También se ven al firmar.</AvisoDeError> : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 0.5, overflowWrap: 'anywhere' }}>
          <strong>Confirma estos datos con la persona: salen impresos.</strong>
          <Dato k="Nombre completo">{q.data?.nombre ?? '…'}</Dato>
          <Dato k="Domicilio">{q.data ? textoDelDomicilio(q.data.domicilio) : '…'}</Dato>
        </Box>
      )}
      <Link component={Enlace} to={`/titular/${titularId}`} sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, flexShrink: 0, fontWeight: 600 }}>Corregir en la ficha</Link>
    </Box>
  )
}

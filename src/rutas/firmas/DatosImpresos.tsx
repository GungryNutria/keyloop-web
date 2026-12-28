import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import { Link as Enlace } from 'react-router-dom'
import { AvisoDeError, TOCA } from '../documentos/piezas'
import { useUnidad } from './datos'
import { domicilioDe } from './textos'

/** El domicilio como sale impreso: vacío si no tiene casa y nulo mientras no se sabe. */
export function useDomicilio(unidad: { id: string } | null | undefined, privada: string) {
  const q = useUnidad(unidad?.id)
  return { domicilio: !unidad ? '' : q.data ? domicilioDe(q.data, privada) : null, fallo: !!unidad && !q.data && q.isError, reintentar: () => void q.refetch() }
}

/** Antes de dar el iPad, la cajera los confirma con la persona: van en el documento firmado, que ya no se corrige. */
export function DatosImpresos({ titularId, nombre, domicilio: { domicilio, fallo, reintentar } }: { titularId: string; nombre: string; domicilio: ReturnType<typeof useDomicilio> }) {
  const dato = (k: string, v: string) => <div><Box component="span" sx={{ color: 'text.secondary' }}>{k}:</Box> {v}</div>
  return (
    <Box role="group" aria-label="Datos que salen impresos" sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 3, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 2 }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 0.5, overflowWrap: 'anywhere' }}>
        <strong>Confirma estos datos con la persona: salen impresos.</strong>
        {dato('Nombre completo', nombre)}
        {fallo ? <AvisoDeError titulo="No se pudo leer el domicilio." accion={<Button variant="outlined" onClick={reintentar} sx={TOCA}>Reintentar</Button>}>Sin él no se puede firmar.</AvisoDeError>
          : dato('Domicilio', domicilio === null ? '…' : domicilio || 'sin casa registrada, sale vacío')}
      </Box>
      <Link component={Enlace} to={`/titular/${titularId}`} sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, flexShrink: 0, fontWeight: 600 }}>Corregir en la ficha</Link>
    </Box>
  )
}

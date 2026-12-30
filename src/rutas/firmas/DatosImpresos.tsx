import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import { useEffect } from 'react'
import { Link as Enlace } from 'react-router-dom'
import type { Persona } from '../documentos/datos'
import { AvisoDeError, Dato, TOCA } from '../documentos/piezas'
import { useImpreso } from './datos'
import { textoDelDomicilio, type ClaseFirma } from './textos'

/** El nombre y el domicilio que van en el documento firmado, que ya no se corrige. La cajera los confirma con la persona antes. */
export function DatosPorConfirmar({ persona, clase, titulo, onSabidos, onCorregir }: {
  persona: Persona; /** Uno que se pueda firmar: llevan los mismos datos. */ clase: ClaseFirma; titulo: string; onSabidos?: (si: boolean) => void
  /** En el alta se corrigen en su paso 1; los de un titular, en su ficha. */ onCorregir?: () => void
}) {
  const q = useImpreso(persona, clase)
  const sabidos = !!q.data && !q.isFetching && !q.isError
  useEffect(() => { onSabidos?.(sabidos) }, [sabidos, onSabidos])
  return (
    <Box role="group" aria-label="Datos que salen impresos" sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 2 }}>
      {q.isError ? <AvisoDeError titulo="No se pudieron leer los datos que salen impresos." accion={<Button variant="outlined" onClick={() => void q.refetch()} sx={TOCA}>Reintentar</Button>}>Reintenta para verlos.</AvisoDeError> : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 0.5, overflowWrap: 'anywhere' }}>
          <strong>{titulo}</strong>
          <Dato k="Nombre completo">{q.data?.nombre ?? '…'}</Dato>
          <Dato k="Domicilio">{q.data ? textoDelDomicilio(q.data.domicilio) : '…'}</Dato>
        </Box>
      )}
      {onCorregir && <Button variant="text" onClick={onCorregir} sx={{ ...TOCA, flexShrink: 0, alignSelf: { xs: 'flex-start', sm: 'center' }, px: { xs: 0, sm: 4 } }}>Corregir en Titular</Button>}
      {persona.titularId && <Link component={Enlace} to={`/titular/${persona.titularId}`} sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, flexShrink: 0, fontWeight: 600 }}>Corregir en la ficha</Link>}
    </Box>
  )
}

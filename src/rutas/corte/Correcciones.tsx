import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { formatoFechaConDia, formatoFechaHora } from '../../lib/formato'
import { conSigno } from './AnuladosSinAutorizacion'
import { rutaDelCorte, type CierreDia, type CierreHecho } from './cierre'
import { diaSinAnio, NO_SE_PUEDE_CORREGIR, piezasMovidas } from './correccion'
import { piezasDe } from './denominaciones'
import { MONO } from './Etiquetas'

/** Spec 057: quién corrigió, cuándo y por qué, de la más nueva a la más vieja. Al cajero la API no se lo manda. */
export function ListaDeCorrecciones({ correcciones, zona }: { correcciones: NonNullable<CierreHecho['correcciones']>; zona: string }) {
  const id = useId()
  return (
    <Box component="section" aria-labelledby={id} sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1.5, p: 2, mb: 3 }}>
      <Typography id={id} component="h3" sx={{ fontWeight: 700 }}>{correcciones.length === 1 ? 'Corrección' : 'Correcciones'} de este corte</Typography>
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {correcciones.map((x, i) => (
          <Box component="li" key={x.id} sx={{ py: 1.5, ...(i ? { borderTop: 1, borderColor: 'hairline' } : {}) }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <Typography>{x.montoCentavos < 0 ? 'Se quitó' : 'Se metió'}: {piezasMovidas(piezasDe(x.desglose))}</Typography>
              <Typography sx={{ ...MONO, fontWeight: 700, whiteSpace: 'nowrap' }}>{conSigno(x.montoCentavos)}</Typography>
            </Box>
            <Typography sx={{ overflowWrap: 'anywhere' }}><b>Motivo:</b> {x.motivo}</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>{x.corrigio.nombre} · {formatoFechaHora(x.en, zona)}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  )
}

const FILA = { display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) 232px' }, gap: { xs: 1.5, sm: 3 }, alignItems: 'center', py: 2 } as const
const BOTON = { minHeight: 44, width: 1 } as const

/** Lo que puede hacer un administrador en un corte cerrado (spec 057). La pregunta es cuándo se movió el dinero: cada botón va junto a su fecha. */
export function MeterOQuitar({ d, onCorregir, onHoy }: { d: CierreDia; onCorregir: () => void; onHoy: () => void }) {
  const id = useId()
  // Con una API anterior a la spec 057 no viene: queda solo lo de hoy.
  const corregible = d.corregible
  const porQueNo = corregible?.motivo && corregible.motivo !== 'ajuste_pendiente' ? NO_SE_PUEDE_CORREGIR[corregible.motivo] : null
  return (
    <Box component="section" aria-labelledby={id} sx={{ borderTop: 1, borderColor: 'hairline', pt: 3 }}>
      <Typography id={id} component="h3" sx={{ fontWeight: 700 }}>¿Hay que meter o quitar dinero?{corregible?.puede && ' Elige cuándo se movió.'}</Typography>
      {corregible?.puede && (
        <Box sx={{ ...FILA, borderBottom: 1, borderColor: 'hairline' }}>
          <Box>
            <Typography sx={{ fontWeight: 700 }}>Ese día, {formatoFechaConDia(d.fecha)}</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>Salió o entró y no se anotó en el corte.</Typography>
          </Box>
          <Button variant="outlined" onClick={onCorregir} sx={BOTON}>Corregir este corte</Button>
        </Box>
      )}
      {porQueNo && <Typography sx={{ py: 2, borderBottom: 1, borderColor: 'hairline' }}>{porQueNo}</Typography>}
      <Box sx={FILA}>
        <Box>
          <Typography sx={{ fontWeight: 700 }}>Hoy, {formatoFechaConDia(d.hoy)}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {d.esUltimoCierre || !d.ultimoCierreFecha ? 'Se mete o se saca de la caja ahora.' : `Se mete o se saca ahora. Se anota en el último corte, ${diaSinAnio(d.ultimoCierreFecha)}.`}
          </Typography>
        </Box>
        {d.esUltimoCierre || !d.ultimoCierreFecha
          ? <Button variant="outlined" onClick={onHoy} sx={BOTON}>Meter o quitar dinero hoy</Button>
          : <Button variant="text" component={RouterLink} to={rutaDelCorte(d.ultimoCierreFecha)} sx={BOTON}>Ir al último corte</Button>}
      </Box>
    </Box>
  )
}

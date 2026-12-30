import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useId, type ReactNode } from 'react'
import { EstadoDeLaCaja, EstadoDevolucion } from '../../componentes/EstadoDevolucion'
import { estadoDeLaCaja, NOTA_DEVOLUCION, notaDeDevolucion, queDeLaCaja, ticketDeDevolucion, totalReembolsado } from '../../lib/devolucion'
import { formatoMoneda } from '../../lib/formato'
import type { Solicitud } from './datos'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
const AYUDA = { display: 'block', fontSize: 13, color: 'text.secondary', mt: 0.5 } as const

/** Un renglón: dónde (caja o tarjeta) · qué · monto · estado; a 360 se apila. */
function Renglon({ donde, que, monto, estado }: { donde: string; que: ReactNode; monto: number; estado: ReactNode }) {
  return (
    <Box component="li" sx={{
      display: 'grid', gap: { xs: 0.5, sm: 2 }, py: 1.25, borderBottom: 1, borderColor: 'hairline', '&:last-of-type': { borderBottom: 0 },
      gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', sm: '170px minmax(0, 1fr) 90px minmax(0, 280px)' }, alignItems: 'start',
    }}>
      <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{donde}</Typography>
      <Box component="span" sx={{ ...MONO, fontSize: 14, textAlign: 'right', gridColumn: { xs: 2, sm: 3 }, gridRow: { xs: 1, sm: 1 } }}>{formatoMoneda(monto)}</Box>
      <Typography sx={{ fontSize: 14, gridColumn: { xs: '1 / -1', sm: 2 }, gridRow: { sm: 1 } }}>{que}</Typography>
      <Box sx={{ gridColumn: { xs: '1 / -1', sm: 4 }, gridRow: { sm: 1 } }}>{estado}</Box>
    </Box>
  )
}

/**
 * T-0 019 (frames 04 y 05): bajo una suspensión aprobada, lo que salió de la caja y cada devolución a la tarjeta con su estado. El cajero
 * no ve Pagos en línea: este bloque contesta «¿ya le devolvieron?».
 */
export function ReembolsoAprobado({ s }: { s: Solicitud }) {
  const idTitulo = useId()
  const caja = s.reembolso
  const devoluciones = s.devolucionesEnLinea ?? []
  if (s.estado !== 'aprobada' || (!caja && devoluciones.length === 0)) return null
  return (
    <Box component="section" aria-labelledby={idTitulo} sx={{ mt: 1.5, border: 1, borderColor: 'hairline', borderRadius: 1, bgcolor: 'background.default', px: 2, py: 1.5 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
        <Typography id={idTitulo} component="h3" sx={{ fontWeight: 700, fontSize: 14 }}>Reembolso aprobado</Typography>
        <Box component="span" sx={{ ...MONO, fontWeight: 700, fontSize: 14 }}>{formatoMoneda(totalReembolsado(caja?.montoCentavos ?? 0, devoluciones))}</Box>
      </Box>
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {caja && <Renglon donde="En caja" que={queDeLaCaja(caja)} monto={caja.montoCentavos} estado={<EstadoDeLaCaja texto={estadoDeLaCaja(caja.metodo)} />} />}
        {devoluciones.map((d) => {
          const nota = notaDeDevolucion(d)
          return (
            <Renglon key={d.id} donde="A la tarjeta (Openpay)" monto={d.montoCentavos}
              que={<>{ticketDeDevolucion(d.ticketFolio)} · cobro en línea</>}
              estado={<><EstadoDevolucion estado={d.estado} />{nota && <Box component="span" sx={AYUDA}>{nota}</Box>}</>} />
          )
        })}
      </Box>
      {devoluciones.length > 0 && <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: 13, mt: 1 }}>{NOTA_DEVOLUCION}</Typography>}
    </Box>
  )
}

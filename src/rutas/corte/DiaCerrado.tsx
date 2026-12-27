import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { useId, useState, type ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { formatoFechaHora, formatoMoneda, formatoMonedaConSigno } from '../../lib/formato'
import { diferenciaDe, NOTA_SOLO_EN_LINEA, origenDelSaldo, soloPagosEnLinea, textoDeMovimiento, type CierreDia } from './cierre'
import { DialogoAjuste } from './DialogoAjuste'
import { AjustePendiente, Cuadra, MONO } from './Etiquetas'

type Cierre = NonNullable<CierreDia['cierre']>

interface Fila { operador?: '+' | '−' | '=' | '±'; concepto: string; sub?: ReactNode; valor: ReactNode; total?: boolean }

function filasDe(d: CierreDia, c: Cierre): Fila[] {
  const dif = diferenciaDe(c.contadoCentavos, d.esperadoCentavos)
  return [
    { concepto: 'Saldo inicial', sub: origenDelSaldo(d, true), valor: formatoMoneda(d.saldoInicial?.centavos ?? 0) },
    { operador: '+', concepto: 'Efectivo cobrado', valor: formatoMoneda(d.efectivoCobradoCentavos) },
    { operador: '−', concepto: 'Gastos en efectivo', valor: formatoMoneda(d.gastosEfectivoCentavos) },
    { operador: '−', concepto: 'Devoluciones en efectivo', valor: formatoMoneda(d.reembolsosEfectivoCentavos) },
    { operador: '=', concepto: 'Esperado en caja', valor: formatoMoneda(d.esperadoCentavos ?? 0), total: true },
    { concepto: 'Contado', valor: formatoMoneda(c.contadoCentavos) },
    { concepto: 'Diferencia', valor: dif.tipo === 'cuadra' ? <Cuadra /> : dif.tipo === 'vacia' ? '—' : <b>{dif.texto}</b> },
    { operador: '−', concepto: 'Retiro al banco', valor: formatoMoneda(c.retiroBancoCentavos) },
    { concepto: 'Saldo calculado', valor: formatoMoneda(c.saldoCalculadoCentavos) },
    {
      operador: '±', concepto: 'Ajuste de saldo', valor: formatoMonedaConSigno(c.ajusteSaldoCentavos),
      sub: c.ajuste ? `Motivo: ${c.ajuste.motivo} · Autorizó ${c.ajuste.autorizoPor.nombre}` : undefined,
    },
    { operador: '=', concepto: 'Saldo a continuar', valor: formatoMoneda(c.saldoAContinuarCentavos), total: true },
  ]
}

/** D-12, R-7: lo que pasó después del cierre, con su efecto en la caja; el cierre no cambia. */
function Movimientos({ d, admin }: { d: CierreDia; admin: boolean }) {
  const idTitulo = useId()
  const fila = { display: 'flex', justifyContent: 'space-between', gap: 2, py: 1, borderBottom: 1, borderColor: 'hairline' } as const
  return (
    <Box role="note" aria-labelledby={idTitulo} sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1.5, p: 2, mb: 3 }}>
      <Typography id={idTitulo} sx={{ fontWeight: 700, mb: 1 }}>Movimientos después del cierre</Typography>
      {d.movimientosPosteriores.map((m) => (
        <Box key={`${m.tipo}-${m.folio}-${m.en}`} sx={fila}>
          <Typography>{textoDeMovimiento(m)}</Typography>
          <Typography sx={{ ...MONO, whiteSpace: 'nowrap' }}>{formatoMonedaConSigno(m.efectoCentavos)}</Typography>
        </Box>
      ))}
      <Box sx={{ ...fila, borderTop: 2, borderTopColor: 'text.primary' }}>
        <Typography sx={{ fontWeight: 700 }}>Efecto en la caja</Typography>
        <Typography sx={{ ...MONO, fontWeight: 700, whiteSpace: 'nowrap' }}>{formatoMonedaConSigno(d.efectoPosteriorCentavos)}</Typography>
      </Box>
      {soloPagosEnLinea(d.movimientosPosteriores) ? <Typography variant="body2" sx={{ mt: 1.5 }}>{NOTA_SOLO_EN_LINEA}</Typography> : (
      <Typography variant="body2" sx={{ mt: 1.5 }}>
        {/* Saldo calculado + efecto (no el saldo a continuar actual): un ajuste anterior no se suma dos veces. */}
        El cierre no cambia. Con estos movimientos, el saldo a continuar sería <Box component="b" sx={MONO}>{formatoMoneda(d.saldoConMovimientosCentavos ?? 0)}</Box>;{' '}
        {admin ? 'si así es, ajusta el saldo.' : 'si así es, pide un ajuste de saldo.'}
      </Typography>
      )}
    </Box>
  )
}

/**
 * Día cerrado en solo lectura (frame 08): las cifras del snapshot, quién cerró, los movimientos posteriores y el ajuste de saldo,
 * que solo aplica al último cierre (D-6). El supervisor lo pide (solicitud `cierre_ajuste`) y el administrador lo aplica.
 */
export function DiaCerrado({ d, privadaId, admin, zona }: { d: CierreDia; privadaId: string | undefined; admin: boolean; zona: string }) {
  const c = d.cierre!
  const [ajustando, setAjustando] = useState(false)
  return (
    <>
      <Typography sx={{ mt: -2, mb: 2, color: 'text.secondary' }}>
        Cerró {c.cerradoPor.nombre} · {formatoFechaHora(c.cerradoEn, zona)}. Solo lectura.
      </Typography>
      <Box component="dl" sx={{ m: 0, mb: 2, '& dd': { m: 0 } }}>
        {filasDe(d, c).map((f) => (
          // dt y dd en un div por fila (lo único que admite un dl además de ellos); el operador va dentro del dt, decorativo.
          <Box key={f.concepto} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: 2, py: 0.75, ...(f.total ? { borderTop: 1, borderColor: 'hairline', pt: 1.5, mt: 0.5 } : {}) }}>
            <Box component="dt" sx={{ display: 'flex', minWidth: 0 }}>
              <Box component="span" aria-hidden="true" sx={{ flex: '0 0 24px', color: 'text.secondary', textAlign: 'center' }}>{f.operador ?? ''}</Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: f.total ? 700 : 400 }}>{f.concepto}</Typography>
                {f.sub && <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{f.sub}</Typography>}
              </Box>
            </Box>
            <Box component="dd" sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap', fontWeight: f.total ? 700 : 500 }}>{f.valor}</Box>
          </Box>
        ))}
      </Box>
      {c.observaciones && <Typography sx={{ mb: 3 }}><b>Observaciones:</b> {c.observaciones}</Typography>}
      {d.movimientosPosteriores.length > 0 && <Movimientos d={d} admin={admin} />}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        {!d.esUltimoCierre ? (
          <Typography sx={{ color: 'text.secondary' }}>Solo se ajusta el último cierre.</Typography>
        ) : d.ajustePendiente ? (
          <>
            <AjustePendiente />
            {admin && <Link component={RouterLink} to="/solicitudes">Ver en Solicitudes</Link>}
          </>
        ) : (
          <Button variant="outlined" onClick={() => setAjustando(true)} sx={{ minHeight: 44 }}>{admin ? 'Ajustar saldo' : 'Pedir ajuste de saldo'}</Button>
        )}
      </Box>
      {ajustando && <DialogoAjuste d={d} privadaId={privadaId} admin={admin} onCerrar={() => setAjustando(false)} />}
    </>
  )
}

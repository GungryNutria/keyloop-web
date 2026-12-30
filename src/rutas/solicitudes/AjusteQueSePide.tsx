import Typography from '@mui/material/Typography'
import type { components } from '../../api/tipos'
import { formatoMoneda } from '../../lib/formato'
import { pesosORaya } from '../corte/correccion'
import { useCierreDia } from '../corte/datos'
import { calcularPiezas, piezasDe, textoDePiezas } from '../corte/denominaciones'

/**
 * Spec 053: el ajuste de un cierre con desglose, antes de autorizarlo. Las piezas de la solicitud son el ajuste total: si el cierre ya tenía uno,
 * lo que cambia es la resta, y hay que leer el cierre para saberla. Mientras no se sepa, se dice que es el total.
 */
export function AjusteQueSePide({ a, piezas, privadaId, siNoSeSabe }: {
  a: components['schemas']['CierreAjusteSolicitudDto']
  piezas: NonNullable<components['schemas']['CierreAjusteSolicitudDto']['ajusteDesglose']>
  privadaId: string | undefined
  siNoSeSabe: string
}) {
  const cierre = useCierreDia(a.cierreFecha, privadaId, true).data?.cierre
  const total = piezasDe(piezas)
  if (cierre?.id !== a.cierreId) {
    return (
      <>
        <Typography>{siNoSeSabe}</Typography>
        <Typography>Ajuste total por piezas: {textoDePiezas(total) || 'ninguna'}.</Typography>
      </>
    )
  }
  const actual = piezasDe(cierre.ajusteDesglose)
  return (
    <>
      <Typography>Saldo a continuar {pesosORaya(cierre.saldoAContinuarCentavos)} → {formatoMoneda(a.saldoCalculadoCentavos + (a.correccionCentavos ?? 0) + a.ajusteCentavos)}</Typography>
      <Typography>Cambia: {textoDePiezas(calcularPiezas((d) => total[d] - actual[d])) || 'nada'}.</Typography>
    </>
  )
}

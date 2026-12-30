import Typography from '@mui/material/Typography'
import type { components } from '../../api/tipos'
import { formatoMoneda } from '../../lib/formato'
import { piezasMovidas } from '../corte/correccion'
import { useCierreDia, useCorteDeHoy } from '../corte/datos'
import { calcularPiezas, piezasDe, textoDePiezas, TODAS } from '../corte/denominaciones'
import { netoDespuesDelCorte, pesos } from '../corte/movimiento'

type Ajuste = components['schemas']['CierreAjusteSolicitudDto']

/** La solicitud trae el ajuste acumulado que quedaría: lo que se mete o se quita es la resta con el que el corte ya tiene, y hay que leerlo. */
function useLoQueSeMueve(a: Ajuste, privadaId: string | undefined) {
  const cierre = useCierreDia(a.cierreFecha, privadaId, true).data?.cierre
  if (cierre?.id !== a.cierreId) return null
  const [total, actual] = [piezasDe(a.ajusteDesglose), piezasDe(cierre.ajusteDesglose)]
  const [centavos, piezas] = [a.ajusteCentavos - (cierre.ajusteSaldoCentavos ?? 0), calcularPiezas((d) => total[d] - actual[d])]
  // Recién autorizada, el corte ya la trae y la solicitud todavía no se va.
  return centavos || TODAS.some((d) => piezas[d]) ? { cierre, centavos, piezas } : null
}

const quedaria = (a: Ajuste) => a.saldoCalculadoCentavos + (a.correccionCentavos ?? 0) + a.ajusteCentavos
const accion = (centavos: number) => (centavos === 0 ? 'Cambiar billetes por el mismo total' : `${centavos > 0 ? 'Meter' : 'Quitar'} ${pesos(Math.abs(centavos))}`)

/** En la lista: «Quitar $500». Mientras no se sepa, en cuánto quedaría el corte. */
export function AjusteEnBreve({ a, privadaId }: { a: Ajuste; privadaId: string | undefined }) {
  const mueve = useLoQueSeMueve(a, privadaId)
  return <>{mueve ? accion(mueve.centavos) : `El corte quedaría en ${formatoMoneda(quedaria(a))}`}</>
}

/** Antes de autorizar: si se mete o se quita, con qué billetes y cuánto queda en la caja. */
export function AjusteQueSePide({ a, privadaId }: { a: Ajuste; privadaId: string | undefined }) {
  const mueve = useLoQueSeMueve(a, privadaId)
  const hoy = useCorteDeHoy(privadaId).data
  if (!mueve) return <Typography>El corte quedaría en {formatoMoneda(quedaria(a))}.</Typography>
  const { cierre, centavos, piezas } = mueve
  const neto = hoy ? netoDespuesDelCorte(cierre, hoy) : null
  const hay = (cierre.saldoAContinuarCentavos ?? 0) + (neto ?? 0)
  // Una solicitud de antes podía meter unas piezas y quitar otras a la vez.
  const mezclado = TODAS.some((d) => piezas[d] * centavos < 0) || centavos === 0
  return (
    <>
      <Typography sx={{ fontWeight: 700, fontSize: 18 }}>{accion(centavos)}</Typography>
      <Typography>{a.ajusteDesglose ? `Con: ${(mezclado ? textoDePiezas : piezasMovidas)(piezas)}.` : 'El último corte se hizo sin contar billetes: solo se guarda el total.'}</Typography>
      <Typography>{neto === null ? 'Saldo del corte' : 'Hay en la caja'} {formatoMoneda(hay)} · Queda <b>{formatoMoneda(hay + centavos)}</b></Typography>
    </>
  )
}

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import type { components } from '../../api/tipos'
import { formatoMoneda } from '../../lib/formato'
import { piezasMovidas } from '../corte/correccion'
import { claveCierre, useCierreDia, useCorteDeHoy } from '../corte/datos'
import { calcularPiezas, piezasDe, textoDePiezas, TODAS } from '../corte/denominaciones'
import { accionDe, netoDespuesDelCorte } from '../corte/movimiento'

type Ajuste = components['schemas']['CierreAjusteSolicitudDto']

/** Lo que se mete o se quita es lo que guardó la solicitud. Las de antes solo traen el ajuste acumulado: es la resta con el que el corte ya tiene. */
function useLoQueSeMueve(a: Ajuste | null, privadaId: string | undefined) {
  const cierre = useCierreDia(a?.cierreFecha ?? '', privadaId, !!a).data?.cierre
  if (!a || cierre?.id !== a.cierreId) return null
  const [total, actual] = [piezasDe(a.ajusteDesglose), piezasDe(cierre.ajusteDesglose)]
  const [centavos, piezas] = [a.ajusteCentavos - (cierre.ajusteSaldoCentavos ?? 0), calcularPiezas((d) => total[d] - actual[d])]
  // Recién autorizada, el corte ya la trae y la solicitud todavía no se va.
  if (!centavos && !TODAS.some((d) => piezas[d])) return null
  return a.movimientoCentavos == null ? { cierre, centavos, piezas } : { cierre, centavos: a.movimientoCentavos, piezas: piezasDe(a.movimientoDesglose) }
}

const quedaria = (a: Ajuste) => a.saldoCalculadoCentavos + (a.correccionCentavos ?? 0) + a.ajusteCentavos

/** En la lista: «Quitar $500». Mientras no se sepa, en cuánto quedaría el corte. */
export function AjusteEnBreve({ a, privadaId }: { a: Ajuste; privadaId: string | undefined }) {
  const mueve = useLoQueSeMueve(a, privadaId)
  return <>{mueve ? accionDe(mueve.centavos) : `El corte quedaría en ${formatoMoneda(quedaria(a))}`}</>
}

/** Lo que hay en la caja, si no alcanza para el retiro que se pide; nulo si alcanza o no se sabe. Entonces no se puede autorizar: la API lo rechaza. */
export function useNoAlcanza(a: Ajuste | null, privadaId: string | undefined): number | null {
  const mueve = useLoQueSeMueve(a, privadaId)
  const hoy = useCorteDeHoy(a ? privadaId : undefined).data
  const neto = mueve && hoy ? netoDespuesDelCorte(mueve.cierre, hoy) : null
  if (!mueve || neto === null || mueve.centavos >= 0) return null
  const hay = (mueve.cierre.saldoAContinuarCentavos ?? 0) + neto
  return hay + mueve.centavos < 0 ? hay : null
}

/** Antes de autorizar: si se mete o se quita, con qué billetes y cuánto queda en la caja. */
export function AjusteQueSePide({ a, privadaId, noAlcanza }: { a: Ajuste; privadaId: string | undefined; noAlcanza: number | null }) {
  const mueve = useLoQueSeMueve(a, privadaId)
  const hoy = useCorteDeHoy(privadaId).data
  const clientes = useQueryClient()
  const leyendo = useIsFetching({ queryKey: claveCierre }) > 0
  if (!mueve) return <Typography>El corte quedaría en {formatoMoneda(quedaria(a))}.</Typography>
  const { cierre, centavos, piezas } = mueve
  const neto = hoy ? netoDespuesDelCorte(cierre, hoy) : null
  const hay = (cierre.saldoAContinuarCentavos ?? 0) + (neto ?? 0)
  // Una solicitud de antes podía meter unas piezas y quitar otras a la vez.
  const mezclado = TODAS.some((d) => piezas[d] * centavos < 0) || centavos === 0
  return (
    <>
      {a.movimientoCentavos == null && <Typography sx={{ fontWeight: 700, fontSize: 18 }}>{accionDe(centavos)}</Typography>}
      <Typography>{a.ajusteDesglose ? `Con: ${(mezclado ? textoDePiezas : piezasMovidas)(piezas)}.` : 'El último corte se hizo sin contar billetes: solo se guarda el total.'}</Typography>
      {noAlcanza !== null ? (
        <Box role="alert" sx={{ border: 1, borderColor: 'error.main', borderRadius: 1, p: 2, my: 2 }}>
          <Typography sx={{ color: 'error.main', fontWeight: 700 }}>No alcanza el efectivo.</Typography>
          <Typography>{noAlcanza > 0 ? `Hay ${formatoMoneda(noAlcanza)} en la caja` : 'No hay dinero en la caja'} y se pide quitar {formatoMoneda(-centavos)}. No se puede aprobar.</Typography>
          <Button variant="outlined" disabled={leyendo} onClick={() => void clientes.invalidateQueries({ queryKey: claveCierre })} sx={{ mt: 1.5, minHeight: 44 }}>Leer otra vez</Button>
        </Box>
      ) : <Typography>{neto === null ? 'Saldo del corte' : 'Hay en la caja'} {formatoMoneda(hay)} · Queda <b>{formatoMoneda(hay + centavos)}</b></Typography>}
    </>
  )
}

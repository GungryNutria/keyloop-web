import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import { Link as EnlaceRuta, useNavigate } from 'react-router-dom'
import { enQue, formatoPlazo, textoDePedida } from '../../lib/anulacion'
import { formatoFechaHora, formatoMoneda } from '../../lib/formato'
import type { PorReanudar } from '../../lib/reanudar'
import { cuentaConSaldo, saldoSinDevolver } from '../../lib/saldo'
import type { TicketDetalle } from './datos'
import { usePorCobrar } from './porCobrar'

// Spec 043 y parte B de la 040: lo que el ticket dice de su anulación y del otro ticket (docs/diseno/043, frames 04, 07, 08 y 13 a 15).

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const

/** Spec 042: la entrega que no se cobró. Al anularla no queda saldo, pero el TAG se puede volver a entregar. */
const entregaSinCobro = (t: TicketDetalle): boolean => !!t.entrega && t.totalCentavos === 0

/** En plazo y sin sustituto. Un pago en línea no guarda saldo ni vence; uno anulado antes de la 043 se queda como estaba. */
export const seCobraDeNuevo = (t: TicketDetalle): boolean =>
  t.estado === 'anulado' && !!t.plazoCobrarDeNuevo && !t.plazoCobrarDeNuevo.vencido && !t.sustituidoPor && (!!saldoSinDevolver(t) || t.metodo === 'en_linea' || entregaSinCobro(t))

/** El folio del otro ticket, con enlace si quien mira lo puede abrir. */
export function TicketLigado({ t }: { t: NonNullable<TicketDetalle['sustituyeA']> }) {
  const texto = `ticket ${t.folio}`
  return t.puedeVerlo ? <Link component={EnlaceRuta} to={`/ticket/${t.id}`} sx={{ fontWeight: 600 }}>{texto}</Link> : <strong>{texto}</strong>
}

/** Spec 036: si el ticket reactivó algo, al anularlo vuelve a quedar suspendido; cobrarlo de nuevo lo reactiva otra vez. */
export function reanudarDe(t: TicketDetalle): PorReanudar | undefined {
  const motivo = `Se cobra de nuevo el ticket ${t.folio}`
  const tag = t.tags.find((x) => x.reanuda && x.tagId)
  return tag?.tagId ? { tagId: tag.tagId, motivo } : t.casa?.reanuda ? { casa: true, motivo } : undefined
}

/** Dentro de ANULADO: lo devuelto y si se puede cobrar de nuevo. No dice cuánto quedó: eso se ve al cobrar. */
export function TrasAnular({ t, idTitular, deBaja, rol }: { t: TicketDetalle; idTitular: string; deBaja: boolean; rol: string | undefined }) {
  const navegar = useNavigate()
  const porCobrar = usePorCobrar()
  const { devolucion: d, sustituidoPor, plazoCobrarDeNuevo: plazo } = t
  const enPlazo = seCobraDeNuevo(t) && !deBaja
  const sinCobro = entregaSinCobro(t)
  const otraVez = sinCobro ? 'entregar de nuevo' : 'cobrar de nuevo'
  // La API no le deja a un cajero entregar un TAG nuevo a un personal especial, ni cobrándolo.
  const loHaceOtro = enPlazo && rol === 'cajero' && t.entrega?.tipo === 'personal_especial' && (t.tagsReutilizables ?? []).some((x) => x.origen === 'nuevo')
  const vencido = (!!saldoSinDevolver(t) || sinCobro) && !sustituidoPor && plazo?.vencido === true
  if (!d && !sustituidoPor && !enPlazo && !vencido) return null
  const reanudar = reanudarDe(t)
  return (
    <Box sx={{ borderTop: 1, borderColor: 'hairline', mt: 2, pt: 2, display: 'grid', gap: 2, justifyItems: 'start' }}>
      {d && d.montoCentavos > 0 && <div>Se devolvieron <strong>{formatoMoneda(d.montoCentavos)}</strong> {enQue(d.metodo)} · {formatoFechaHora(d.en)}</div>}
      {sustituidoPor && <div>Sustituido por el <TicketLigado t={sustituidoPor} />{sustituidoPor.estado === 'anulado' && ' (anulado)'}</div>}
      {vencido && <div><strong>Ya no se puede {otraVez}.</strong>{plazo.hasta && ` El plazo terminó el ${formatoPlazo(plazo.hasta)}.`}</div>}
      {enPlazo && plazo?.hasta && <div>Se puede {otraVez} hasta el <strong>{formatoPlazo(plazo.hasta)}</strong>.</div>}
      {loHaceOtro && <div>Lo {sinCobro ? 'entrega' : 'cobra'} de nuevo un supervisor o un administrador.</div>}
      {enPlazo && !loHaceOtro && (
        <Button variant="contained" onClick={() => navegar(`/titular/${idTitular}/cobrar`, { state: { sustituye: t.id, ...(reanudar ? { ref: porCobrar({ reanudar }) } : {}) } })}
          sx={{ width: { xs: '100%', md: 'auto' }, minHeight: { xs: 44, md: 36 } }}>{sinCobro ? 'Entregar de nuevo' : 'Cobrar de nuevo'}</Button>
      )}
    </Box>
  )
}

/** Bajo el total del ticket que sustituye a otro (frames 13 y 14). Las cifras son las de la API. */
export function ConSaldo({ t }: { t: TicketDetalle }) {
  const cuenta = cuentaConSaldo(t)
  if (!t.sustituyeA || !cuenta) return null
  const renglon = (k: string, v: string, fuerte = false) => (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mt: 1, fontWeight: fuerte ? 700 : undefined }}><span>{k}</span><span style={MONO}>{v}</span></Box>
  )
  const sobrante = t.devolucionSobrante
  return (
    <>
      {renglon(`Saldo del ticket ${t.sustituyeA.folio}`, `−${formatoMoneda(cuenta.aFavor)}`)}
      {sobrante ? renglon(`Devuelto ${enQue(sobrante.metodo)}`, formatoMoneda(sobrante.montoCentavos), true)
        : cuenta.porCobrar > 0 && renglon(`Pagado ${enQue(t.metodo)}`, formatoMoneda(cuenta.porCobrar), true)}
    </>
  )
}

/** Frame 04. Sin `devolucion`: se pidió antes de la 043 (la captura quien autorice) o es un pago en línea. `nombre`: el de la solicitud. */
export function textoDePendiente(p: TicketDetalle['anulacionPendiente'] | undefined, total: number, nombre: string | undefined): string {
  const quien = `La pidió ${p?.solicitadaPor.nombre ?? nombre ?? ''}`
  // El openapi.json pierde el `| null` de este objeto.
  const d = p?.devolucion as NonNullable<typeof p>['devolucion'] | null | undefined
  if (!d) return `${quien}.`
  const resto = total - d.montoCentavos
  return `${quien}: ${textoDePedida(d)}.${d.montoCentavos > 0 && resto > 0 ? ` No se devuelven ${formatoMoneda(resto)}.` : ''}`
}

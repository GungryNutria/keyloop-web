/* global window */
// Maqueta de la SPEC 052 («Anular y cobrar de nuevo»): las piezas nuevas, puestas en la app de hoy por `_servir.mjs`. No es código de la app:
// el frontend implementa lo que dice spec/052-anular-y-cobrar-de-nuevo.md. Lo que la maqueta necesita saber llega en `window.MAQUETA`.
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { useId, useState } from 'react'
import { Campo } from '/src/componentes/Campo'
import { Panel } from '/src/componentes/Panel'
import { formatoMoneda } from '/src/lib/formato'
import { useBajoSm } from '/src/lib/medidas'
import { Desplazable, MONO, NUM, Nota, TABLA, TOTAL } from '/src/rutas/corte/reporte/piezas'
import { cobranza, colores, fuentes } from '/src/tema/tokens'

const M = () => window.MAQUETA ?? {}

/** Lo que sobre se devuelve en efectivo o transferencia; de un pago en línea o con tarjeta se dice, porque no regresa por donde entró. */
export const textoDeLoQueSobra = (metodo) => metodo === 'en_linea'
  ? 'Se pagó en línea: lo que sobre no se regresa por Openpay; se devuelve en efectivo o por transferencia.'
  : metodo === 'tarjeta' ? 'Se pagó con tarjeta: lo que sobre se devuelve en efectivo o por transferencia.' : null

// ---------- Ticket: el botón nuevo y su formulario ----------

/**
 * Junto a «Solicitar anulación» / «Anular ticket». Con una anulación pendiente se ve, pero no hace nada y dice por qué (aria-disabled).
 * Fuera de plazo no sale: lo dice la nota de siempre, «Ya no se puede anular».
 */
export function AnularYCobrar({ t, porAutorizar, fueraDePlazo }) {
  const [abierto, setAbierto] = useState(!!M().abierto)
  if (t.estado !== 'vigente' || fueraDePlazo) return null
  if (abierto) return <FormAnularYCobrar t={t} onCerrar={() => setAbierto(false)} />
  const id = `ayc-${t.id}`
  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      <Button variant="outlined" aria-disabled={porAutorizar || undefined} aria-describedby={id} onClick={() => { if (!porAutorizar) setAbierto(true) }}
        sx={{ minHeight: { xs: 44, md: 36 }, ...(porAutorizar ? { color: 'text.disabled', borderColor: 'action.disabledBackground', cursor: 'default', '&:hover': { bgcolor: 'transparent', borderColor: 'action.disabledBackground' } } : {}) }}>
        Anular y cobrar de nuevo
      </Button>
      <Typography id={id} variant="body2" sx={{ color: 'text.secondary' }}>
        {porAutorizar ? 'No se puede mientras haya una anulación pendiente de este ticket.' : 'Para corregirlo ya: se anula al confirmar el cobro nuevo, sin autorización.'}
      </Typography>
    </Box>
  )
}

function FormAnularYCobrar({ t, onCerrar }) {
  const [motivo, setMotivo] = useState(M().motivo ?? '')
  const sobra = textoDeLoQueSobra(t.metodo)
  const entrega = !!t.entrega && t.totalCentavos === 0
  return (
    <Box component="section" aria-label={`Anular y cobrar de nuevo el ticket ${t.folio}`} onKeyDown={(e) => { if (e.key === 'Escape') onCerrar() }}
      sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3, boxShadow: 8, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
      <Typography variant="h2" component="h2" sx={{ fontSize: 18, fontWeight: 700 }}>{entrega ? 'Anular y entregar de nuevo' : 'Anular y cobrar de nuevo'} el ticket {t.folio}</Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5, display: 'grid', gap: 1 }}>
        <li>El ticket {t.folio} se anula <strong>al confirmar el cobro nuevo</strong>. Si no lo confirmas, sigue vigente.</li>
        {!entrega && <li>Los <strong>{formatoMoneda(t.totalCentavos)}</strong> que pagó cuentan a favor: si el nuevo sale por menos, devuelves la diferencia; si sale por más, cobras lo que falte.</li>}
        {sobra && <li>{sobra}</li>}
      </Box>
      <Campo etiqueta="Motivo (obligatorio)" autoFocus multiline minRows={2} placeholder="Por qué se anula" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <Box role="note" sx={{ bgcolor: cobranza.avisar.bg, borderLeft: `4px solid ${cobranza.avisar.ink}`, borderRadius: 1, px: 3, py: 2 }}>
        <strong>No pide autorización.</strong> Queda en el corte del día con tu nombre y el motivo.
      </Box>
      <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <Button variant="outlined" onClick={onCerrar} sx={{ minHeight: { xs: 44, md: 36 } }}>Volver</Button>
        <Button variant="contained" disabled={!motivo.trim()} sx={{ minHeight: { xs: 44, md: 36 } }}>{entrega ? 'Seguir a la entrega' : 'Seguir al cobro'}</Button>
      </Box>
    </Box>
  )
}

// ---------- Cobro en modo «anular y cobrar» ----------

/** En lugar de «Sustituye al ticket N · $X a favor»: aquí el ticket todavía no está anulado. */
export function AvisoAnularYCobrar({ x }) {
  const m = M()
  const sobra = textoDeLoQueSobra(m.metodo)
  return (
    <Box role="note" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderLeft: `4px solid ${colores.primary}`, borderRadius: 1.5, px: 3, py: 2, display: 'grid', gap: 0.5 }}>
      <strong>Anula el ticket {x.folio} · {formatoMoneda(x.saldo)} a favor</strong>
      <div>Se anula al confirmar este cobro. Si cancelas, el ticket {x.folio} sigue vigente.</div>
      {sobra && <div>{sobra}</div>}
      <div><Box component="span" sx={{ color: 'text.secondary' }}>Motivo:</Box> {m.motivo}</div>
    </Box>
  )
}

/** Texto del botón de confirmar: el verbo dice que también se anula. */
export const textoConfirmar = (cuenta, corto = false) => cuenta?.porDevolver
  ? (corto ? 'Anular y devolver' : `Anular y devolver ${formatoMoneda(cuenta.porDevolver)}`)
  : cuenta?.porCobrar ? 'Anular y cobrar' : 'Anular y confirmar'

const enlace = (folio) => <Link href="#" onClick={(e) => e.preventDefault()} sx={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', minHeight: { xs: 44, md: 'auto' } }}>Ver el ticket {folio}</Link>

/** Los rechazos del POST, en español simple. Siempre: no se anuló nada. */
export function textoDeError(e) {
  const m = M()
  const f = m.folio
  switch (e?.error?.codigo) {
    case 'DIA_CERRADO': return <>La caja de hoy ya está cerrada: no se pueden devolver {formatoMoneda(m.sobrante ?? 0)}. El ticket {f} sigue vigente. Si el cobro nuevo no sale por menos, sí se puede.</>
    case 'SOLICITUD_PENDIENTE': return <>El ticket {f} tiene una anulación pendiente que pidió {m.pidio}. Primero se autoriza o se rechaza. El ticket {f} sigue vigente.</>
    case 'PLAZO_ANULACION_VENCIDO': return <>Ya no se puede anular el ticket {f}: el plazo terminó el {m.plazo}. Sigue vigente.</>
    case 'TICKET_YA_SUSTITUIDO': return <>El ticket {f} ya se anuló y se cobró de nuevo en el ticket {m.ligado} (lo hizo {m.quien}). No se cobró otra vez. {enlace(m.ligado)}</>
    default: return null
  }
}

// ---------- Ticket anulado ----------

/** Dentro de ANULADO, en lugar de «Solicitó … · autorizó …». */
export const QuienAnulo = ({ t }) => <>Anuló {t.anuladoPor?.nombre} <strong>sin autorización</strong>, al cobrar de nuevo · </>

// ---------- Corte y reporte ----------

const COMO = { efectivo: 'en efectivo', transferencia: 'por transferencia', tarjeta: 'con tarjeta', en_linea: 'en línea' }
const diferencia = (x) => x.diferenciaCentavos === 0 ? 'Sin diferencia'
  : x.diferenciaCentavos < 0 ? `Se devolvieron ${formatoMoneda(-x.diferenciaCentavos)} ${COMO[x.diferenciaMetodo]}` : `Se cobraron ${formatoMoneda(x.diferenciaCentavos)} ${COMO[x.diferenciaMetodo]}`
const signo = (c) => (c === 0 ? '$0.00' : `${c < 0 ? '−' : '+'}${formatoMoneda(Math.abs(c))}`)

/**
 * Spec 052: «Anulados y cobrados de nuevo sin autorización», en el corte y en el reporte del día. No va al Historial de solicitudes.
 * No suma al efectivo: lo devuelto y lo cobrado ya están en sus lugares de siempre.
 */
export function AnuladosSinAutorizacion({ filas, porUsuario }) {
  const idTitulo = useId()
  const movil = useBajoSm()
  if (!filas?.length) return null
  const titulo = `Anulados y cobrados de nuevo sin autorización (${filas.length})`
  return (
    <Panel titulo={titulo} idTitulo={idTitulo}>
      {movil ? (
        <Box component="ul" aria-labelledby={idTitulo} sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {filas.map((x) => (
            <Box component="li" key={x.anulado.folio} sx={{ borderTop: 1, borderColor: 'hairline', py: 2, display: 'grid', gap: 0.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, fontWeight: 700 }}>
                <span>Ticket {x.anulado.folio} → {x.nuevo.folio}</span><Box component="span" sx={MONO}>{signo(x.diferenciaCentavos)}</Box>
              </Box>
              <Box sx={{ color: 'text.secondary' }}>{x.hora} · {x.usuario.nombre}</Box>
              <div>Anulado: {formatoMoneda(x.anulado.totalCentavos)} {COMO[x.anulado.metodo]} · {x.anulado.dia}</div>
              <div>Nuevo: {formatoMoneda(x.nuevo.totalCentavos)}. {diferencia(x)}.</div>
              <div><Box component="span" sx={{ color: 'text.secondary' }}>Motivo:</Box> {x.motivo}</div>
            </Box>
          ))}
        </Box>
      ) : (
        <Desplazable nombre="Anulados y cobrados de nuevo sin autorización">
          <Box component="table" aria-labelledby={idTitulo} sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], textAlign: 'left' } }}>
            <thead>
              <tr>
                <th scope="col">Hora y usuario</th><th scope="col">Anulado</th><th scope="col">Nuevo</th>
                <Box component="th" scope="col" sx={{ textAlign: 'right !important' }}>Diferencia</Box>
              </tr>
            </thead>
            {filas.map((x) => (
              // Un tbody por operación: la fila del motivo queda pegada a la suya.
              <Box component="tbody" key={x.anulado.folio} sx={{ '& tr:first-of-type td': { borderBottom: 0, pb: 0.5 } }}>
                <tr>
                  <Box component="td" sx={{ whiteSpace: 'nowrap' }}><Box component="span" sx={MONO}>{x.hora}</Box><Box component="span" sx={{ display: 'block', fontSize: 12, color: 'text.secondary' }}>{x.usuario.nombre}</Box></Box>
                  <Box component="td" sx={{ whiteSpace: 'nowrap' }}>
                    <Box component="span" sx={MONO}>{x.anulado.folio}</Box> · {formatoMoneda(x.anulado.totalCentavos)}
                    <Box component="span" sx={{ display: 'block', fontSize: 12, color: 'text.secondary' }}>{x.anulado.dia} · {COMO[x.anulado.metodo]}</Box>
                  </Box>
                  <Box component="td" sx={{ whiteSpace: 'nowrap' }}><Box component="span" sx={MONO}>{x.nuevo.folio}</Box> · {formatoMoneda(x.nuevo.totalCentavos)}</Box>
                  <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>
                    {signo(x.diferenciaCentavos)}
                    <Box component="span" sx={{ display: 'block', fontFamily: fuentes.ui, whiteSpace: 'normal', fontSize: 12, color: 'text.secondary' }}>{x.diferenciaCentavos < 0 ? 'devuelto' : x.diferenciaCentavos > 0 ? 'cobrado' : ''} {x.diferenciaCentavos ? COMO[x.diferenciaMetodo] : ''}</Box>
                  </Box>
                </tr>
                <tr><Box component="td" colSpan={4} sx={{ pt: '0 !important' }}><Box component="span" sx={{ color: 'text.secondary' }}>Motivo:</Box> {x.motivo}</Box></tr>
              </Box>
            ))}
          </Box>
        </Desplazable>
      )}
      <Typography variant="subtitle2" component="h3" sx={{ mt: 3, mb: 1 }}>Por usuario</Typography>
      <Desplazable nombre="Anulados y cobrados de nuevo por usuario">
        <Box component="table" sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], textAlign: 'left' } }}>
          <thead>
            <tr>
              <th scope="col">Usuario</th>
              {['Veces', 'Devuelto', 'Cobrado'].map((k) => <Box component="th" key={k} scope="col" sx={{ textAlign: 'right !important' }}>{k}</Box>)}
            </tr>
          </thead>
          <tbody>
            {[...porUsuario, { usuario: { nombre: 'Total' }, veces: porUsuario.reduce((a, x) => a + x.veces, 0), devueltoCentavos: porUsuario.reduce((a, x) => a + x.devueltoCentavos, 0), cobradoCentavos: porUsuario.reduce((a, x) => a + x.cobradoCentavos, 0), total: true }].map((x) => (
              <Box component="tr" key={x.usuario.nombre} sx={x.total ? TOTAL : undefined}>
                <th scope="row">{x.usuario.nombre}</th>
                <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>{x.veces}</Box>
                <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>{formatoMoneda(x.devueltoCentavos)}</Box>
                <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>{formatoMoneda(x.cobradoCentavos)}</Box>
              </Box>
            ))}
          </tbody>
        </Box>
      </Desplazable>
      <Nota><strong>No se suma aquí.</strong> Lo devuelto ya está en Reembolsos del día y lo cobrado en los ingresos; el efectivo ya cuenta en Efectivo esperado en caja.</Nota>
    </Panel>
  )
}


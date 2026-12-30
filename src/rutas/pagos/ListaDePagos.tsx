import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import CloseIcon from '@mui/icons-material/HighlightOff'
import ScheduleIcon from '@mui/icons-material/Schedule'
import UndoIcon from '@mui/icons-material/Undo'
import WarningIcon from '@mui/icons-material/Warning'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import { useState } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { ErrorDeApi } from '../../api/errores'
import { useAviso } from '../../componentes/Avisos'
import { DialogoMotivo } from '../../componentes/DialogoMotivo'
import { ListaDeTarjetas, TarjetaDeLista } from '../../componentes/Tarjetas'
import { formatoFechaHora, formatoMoneda } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
import { EstadoDevolucion } from '../../componentes/EstadoDevolucion'
import { detalleDeDevolucion } from '../../lib/devolucion'
import { pagoEnLinea } from '../../tema/tokens'
import { mensajeDe } from '../configuracion/datos'
import { useResolverAlerta } from './datos'
import { RegistrarDevolucion } from './RegistrarDevolucion'
import {
  alertaAbierta, esDevolucionManual, ESTADO_PAGO, lineaSpei, motivoDelPago, queHacer, referenciaEnGrupos, textoDeResolucion, tituloDeAlerta, type AlertaPago, type PagoPanel,
  type Tono,
} from './textos'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
const SEGUNDA = { display: 'block', fontSize: 13, color: 'text.secondary', mt: 0.5 } as const

const ICONO: Record<Tono, typeof ScheduleIcon> = { enProceso: ScheduleIcon, aplicado: CheckCircleIcon, reembolsoPendiente: UndoIcon, reembolsado: UndoIcon, noCompletado: CloseIcon }

/** Píldora del estado del pago (frame 12): ícono y texto, nunca solo color. */
function EstadoDelPago({ p }: { p: PagoPanel }) {
  const { texto, tono } = ESTADO_PAGO[p.estado]
  const par = pagoEnLinea[tono]
  const Icono = ICONO[tono]
  const motivo = lineaSpei(p) ?? motivoDelPago(p)
  return (
    <>
      <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, height: 24, px: 1.25, borderRadius: 999, bgcolor: par.bg, color: par.ink, fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>
        <Icono sx={{ fontSize: 16 }} aria-hidden="true" />{texto}
      </Box>
      {motivo && <Box component="span" sx={SEGUNDA}>{motivo}</Box>}
      <Devoluciones p={p} />
    </>
  )
}

/** T-0 019 (frames 06 y 07): «Devoluciones por suspensión» bajo el estado del pago (que sigue «Aplicado»: la devolución es parcial). */
function Devoluciones({ p }: { p: PagoPanel }) {
  if (p.devoluciones.length === 0) return null
  return (
    <Box sx={{ mt: 1.25, pt: 1, borderTop: '1px dashed', borderColor: 'hairline' }}>
      <Box component="span" sx={{ display: 'block', fontSize: 12, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>Devoluciones por suspensión</Box>
      <Box component="ul" aria-label={`Devoluciones por suspensión del pago de ${p.titularNombre}`} sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 0.75 }}>
        {p.devoluciones.map((d) => (
          <Box component="li" key={d.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Box component="span" sx={{ ...MONO, fontSize: 13 }}>{formatoMoneda(d.montoCentavos)}</Box>
            <EstadoDevolucion estado={d.estado} />
            <Box component="span" sx={{ fontSize: 13, color: 'text.secondary' }}>{detalleDeDevolucion(d)}</Box>
          </Box>
        ))}
      </Box>
    </Box>
  )
}

function Ticket({ p }: { p: PagoPanel }) {
  if (!p.ticket) return <>—</>
  return (
    <>
      <Link component={EnlaceRuta} to={`/ticket/${p.ticket.id}`} sx={MONO} aria-label={`Abrir el ticket ${p.ticket.folio}`}>{p.ticket.folio}</Link>
      {p.ticket.estado === 'anulado' && <Box component="span" sx={SEGUNDA}>Anulado</Box>}
    </>
  )
}

/** Spec 025 (frame 18): la marca SPEI o Tarjeta y debajo la referencia completa (SPEI) o el cargo truncado (tarjeta). La CLABE no va. */
function MedioYReferencia({ p }: { p: PagoPanel }) {
  const spei = p.medio === 'spei'
  return (
    <>
      <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', height: 22, px: 1, borderRadius: 1, border: 1, borderColor: 'hairline', fontSize: 12, fontWeight: 700, letterSpacing: '.03em' }}>
        {spei ? 'SPEI' : 'Tarjeta'}
      </Box>
      {spei
        ? p.referencia && <Box component="span" sx={{ ...SEGUNDA, ...MONO, fontSize: 12.5 }}>Ref. {referenciaEnGrupos(p.referencia)}</Box>
        // El cargo completo (review de #81: se busca tal cual en Openpay), no truncado como en el frame 18.
        : <Box component="span" sx={SEGUNDA}>{p.cargoId ? <>Cargo <Box component="span" sx={{ ...MONO, wordBreak: 'break-all' }}>{p.cargoId}</Box></> : 'Sin cargo'}</Box>}
    </>
  )
}

/** «Importe»: lo que cobró (cuotas + cargo por servicio) y debajo el desglose si hubo cargo. */
function Importe({ p }: { p: PagoPanel }) {
  return (
    <>
      <Box component="span" sx={{ ...MONO, whiteSpace: 'nowrap' }}>{formatoMoneda(p.totalCentavos + p.cargoServicioCentavos)}</Box>
      {p.cargoServicioCentavos > 0 && <Box component="span" sx={{ ...SEGUNDA, ...MONO }}>{formatoMoneda(p.totalCentavos)} + {formatoMoneda(p.cargoServicioCentavos)} cargo</Box>}
    </>
  )
}

/**
 * Alertas del pago: las abiertas en rojo con qué hacer y «Resolver» (o «Registrar devolución» si es `DEVOLUCION_MANUAL`, que la API no
 * deja resolver con un motivo); las resueltas, en gris con quién y qué se hizo.
 */
function Alertas({ p, onResolver }: { p: PagoPanel; onResolver: (a: AlertaPago) => void }) {
  if (p.alertas.length === 0) return <>—</>
  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      {p.alertas.map((a) => alertaAbierta(a) ? (
        <Box key={a.id}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
            <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 13, fontWeight: 700, color: 'error.main' }}>
              <WarningIcon sx={{ fontSize: 16 }} aria-hidden="true" />{tituloDeAlerta(a, p)}
            </Box>
            {!esDevolucionManual(a) && (
              <Button variant="text" size="small" onClick={() => onResolver(a)} aria-label={`Resolver la alerta ${tituloDeAlerta(a, p)} del pago de ${p.titularNombre}`} sx={{ py: 0, px: 1, minWidth: 0, minHeight: { xs: 44, md: 24 } }}>
                Resolver
              </Button>
            )}
          </Box>
          <Box component="span" sx={{ ...SEGUNDA, mt: 0, color: 'text.primary', lineHeight: 1.35 }}>{queHacer(a, p)}</Box>
          {esDevolucionManual(a) && (
            <Button variant="outlined" size="small" onClick={() => onResolver(a)} aria-label={`Registrar devolución del pago de ${p.titularNombre}`} sx={{ mt: 1, minHeight: { xs: 44, md: 32 }, height: 'auto', whiteSpace: 'nowrap' }}>
              Registrar devolución
            </Button>
          )}
        </Box>
      ) : (
        <Box key={a.id} component="span" sx={{ ...SEGUNDA, mt: 0 }}>
          <b>{tituloDeAlerta(a, p)}</b> · {textoDeResolucion(a.resolucion!)}
        </Box>
      ))}
    </Box>
  )
}

/** Diálogo de «Resolver»: motivo obligatorio (3 a 500 caracteres, lo valida la API). Si otra persona ya la resolvió, se avisa y se recarga. */
function ResolverAlerta({ alerta, pago, onCerrar }: { alerta: AlertaPago; pago: PagoPanel; onCerrar: () => void }) {
  const resolver = useResolverAlerta()
  const avisar = useAviso()
  const yaNoEsta = resolver.error instanceof ErrorDeApi && [404, 409].includes(resolver.error.estado) && resolver.error.error.codigo !== 'USAR_DEVOLUCION_MANUAL'
  return (
    <DialogoMotivo
      titulo={`Resolver «${tituloDeAlerta(alerta, pago)}»`}
      texto="Escribe qué se hizo. La alerta se cierra; el pago y el ticket no cambian."
      etiquetaMotivo="Qué se hizo (obligatorio)"
      placeholder="Por ejemplo: se mandó la evidencia a Openpay"
      etiquetaAccion="Resolver"
      maxLength={500}
      cargando={resolver.isPending}
      error={yaNoEsta ? `${mensajeDe(resolver.error)} La lista ya se actualizó.` : mensajeDe(resolver.error)}
      onCerrar={onCerrar}
      onConfirmar={(motivo) => resolver.mutate({ id: alerta.id, motivo }, { onSuccess: () => { avisar('Alerta resuelta'); onCerrar() } })}
    />
  )
}

/** Tabla del frame 12 desde `sm`; por debajo, tarjetas con la misma información (UX-D7). Titular abre la ficha; Ticket, el detalle. */
export function ListaDePagos({ pagos, conPrivada }: { pagos: PagoPanel[]; conPrivada: boolean }) {
  const movil = useBajoSm()
  const [resolviendo, setResolviendo] = useState<{ alerta: AlertaPago; pago: PagoPanel } | null>(null)
  const titular = (p: PagoPanel) => (
    <>
      <Link component={EnlaceRuta} to={`/titular/${p.titularId}`} sx={{ fontWeight: 600, whiteSpace: { sm: 'nowrap' } }}>{p.titularNombre}</Link>
      {conPrivada && <Box component="span" sx={SEGUNDA}>{p.privadaNombre}</Box>}
    </>
  )
  const conAlerta = (p: PagoPanel) => p.alertas.some(alertaAbierta)

  return (
    <>
      {movil ? (
        <ListaDeTarjetas etiqueta="Pagos en línea">
          {pagos.map((p) => (
            <TarjetaDeLista
              key={p.id}
              titulo={formatoMoneda(p.totalCentavos + p.cargoServicioCentavos)}
              indicadores={<EstadoDelPago p={p} />}
              pares={[['Titular', titular(p)], ['Fecha', formatoFechaHora(p.creadoEn)], ['Medio', <MedioYReferencia key="m" p={p} />], ['Importe', <Importe key="i" p={p} />], ['Ticket', <Ticket key="t" p={p} />]]}
              pie={p.alertas.length > 0 ? <Alertas p={p} onResolver={(alerta) => setResolviendo({ alerta, pago: p })} /> : undefined}
            />
          ))}
        </ListaDeTarjetas>
      ) : (
        <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, overflow: 'hidden' }}>
          <Box>
            <Table aria-label="Pagos en línea" sx={{ '& td, & th': { verticalAlign: 'top', py: 1.25 } }}>
              <TableHead>
                <TableRow>
                  <TableCell>Fecha</TableCell>
                  <TableCell>Titular</TableCell>
                  <TableCell>Medio y referencia</TableCell>
                  <TableCell align="right">Importe</TableCell>
                  <TableCell>Estado</TableCell>
                  <TableCell>Ticket</TableCell>
                  <TableCell>Alerta y qué hacer</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pagos.map((p) => (
                  <TableRow key={p.id} data-alerta={conAlerta(p) || undefined} sx={conAlerta(p) ? { '& > td:first-of-type': { boxShadow: (t) => `inset 4px 0 0 ${t.palette.error.main}` } } : undefined}>
                    <TableCell sx={{ maxWidth: 170 }}><Box component="span" sx={{ whiteSpace: 'nowrap' }}>{formatoFechaHora(p.creadoEn)}</Box></TableCell>
                    <TableCell>{titular(p)}</TableCell>
                    {/* Frame 18: la referencia y el desglose se parten (como en el mockup) para que quepan a 1366 sin partir nombre ni botón. */}
                    <TableCell sx={{ maxWidth: 170 }}><MedioYReferencia p={p} /></TableCell>
                    <TableCell align="right" sx={{ maxWidth: 140 }}><Importe p={p} /></TableCell>
                    <TableCell sx={{ maxWidth: 240 }}><EstadoDelPago p={p} /></TableCell>
                    <TableCell><Ticket p={p} /></TableCell>
                    <TableCell sx={{ maxWidth: 400 }}><Alertas p={p} onResolver={(alerta) => setResolviendo({ alerta, pago: p })} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        </Box>
      )}
      {resolviendo && (esDevolucionManual(resolviendo.alerta)
        ? <RegistrarDevolucion alerta={resolviendo.alerta} pago={resolviendo.pago} onCerrar={() => setResolviendo(null)} />
        : <ResolverAlerta alerta={resolviendo.alerta} pago={resolviendo.pago} onCerrar={() => setResolviendo(null)} />)}
    </>
  )
}

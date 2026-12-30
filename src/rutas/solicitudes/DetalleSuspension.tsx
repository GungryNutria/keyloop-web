import CheckIcon from '@mui/icons-material/Check'
import WarningIcon from '@mui/icons-material/Warning'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import FormControlLabel from '@mui/material/FormControlLabel'
import Link from '@mui/material/Link'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Typography from '@mui/material/Typography'
import { Fragment, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { Campo } from '../../componentes/Campo'
import { CampoMonto } from '../../componentes/CampoMonto'
import { MarcaEnLinea } from '../../componentes/MarcaEnLinea'
import { formatoFecha, formatoMes, formatoMoneda } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
import { etiquetaDeMetodo } from '../../lib/metodoPago'
import {
  ayudaDeMetodo, cobrosRetenidos, decisionInicial, METODO_REEMBOLSO, metodoPorOmision, MOTIVO_RETENIDO, rangoSinConteo, resumenDeReembolso, tituloDeRetenido, ultimoMesEnLinea,
  type DecisionReembolso, type ErroresDeReembolso, type MetodoReembolso, type SugeridoPartido,
} from '../../lib/suspension'
import { cobranza } from '../../tema/tokens'
import { RUTA_PAGOS_EN_LINEA } from '../pagos/textos'
import { useFicha } from '../titular/datos'
import { hace, type Solicitud } from './datos'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
type Suspension = NonNullable<Solicitud['suspension']>

/** "del TAG 0005 1290" o "de la casa SM-12". */
export const delObjetivo = (x: Suspension | null) => (x?.objetivo === 'casa' ? `de la casa ${x.unidadClave ?? ''}` : `del TAG ${x?.tagNumero ?? ''}`)

/** UX-6: "Suspensión del TAG {n} · sugerido $X" o "· sin reembolso sugerido"; ya resuelta (sin sugerido), solo el objetivo. */
export function tituloDeSuspension(s: Solicitud, conSugerido: boolean): string {
  const base = `Suspensión ${delObjetivo(s.suspension)}`
  const sugerido = s.suspension?.sugerido
  if (!conSugerido || !sugerido) return base
  return sugerido.centavos > 0 ? `${base} · sugerido ${formatoMoneda(sugerido.centavos)}` : `${base} · sin reembolso sugerido`
}

/** Cambia si cambia el sugerido o su reparto. */
export const claveDelSugerido = (s: SugeridoPartido | null | undefined) => (s ? `${s.centavos}|${s.cajaCentavos}|${s.enLineaCentavos}` : '')

/**
 * La decisión de quien aprueba (UX-6, T-0 019): por omisión Reembolsar con cada parte en su tope y el método según cómo se pagó en la
 * caja; sin sugerido, Sin reembolso. Si el sugerido cambia (409 `SUGERIDO_CAMBIO` o 422 y la bandeja se relee), vuelve a arrancar.
 */
export function useDecisionReembolso(sugerido: SugeridoPartido | null | undefined) {
  const clave = claveDelSugerido(sugerido)
  const [d, setD] = useState(() => decisionInicial(sugerido))
  const [visto, setVisto] = useState(clave)
  if (visto !== clave) {
    setVisto(clave)
    setD(decisionInicial(sugerido))
  }
  return [d, setD] as const
}

/** Lleva el foco al primer dato que falta o no vale del bloque de reembolso. */
export const enfocarErrorDeReembolso = (e: ErroresDeReembolso) => document.getElementById(e.caja ? 'monto-caja' : e.metodo ? 'metodo-efectivo' : 'monto-en-linea')?.focus()

/** "Mariana Robles Ibarra · CR-114 · Nissan Versa ABC-123": la unidad y el vehículo salen de la ficha del titular. */
function Encabezado({ x }: { x: Suspension }) {
  const ficha = useFicha(x.titularId ?? '', !!x.titularId)
  const tag = ficha.data?.tags.find((t) => t.id === x.tagId)
  const vehiculo = tag?.vehiculo ? [tag.vehiculo.descripcion, tag.vehiculo.placas].filter(Boolean).join(' ') : null
  const partes = [x.titularNombre, x.unidadClave ?? ficha.data?.unidad?.clave, vehiculo].filter(Boolean)
  return partes.length > 0 ? <Typography sx={{ mb: 2 }}>{partes.join(' · ')}</Typography> : null
}

const RETENIDO_FUERA = <Box component="span" sx={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'error.main', mt: 0.5 }}>Retenido: se resuelve fuera</Box>

/** «Pagó»: el método de la caja como texto, o la marca «En línea» (T-0 019). */
const Pago = ({ metodo }: { metodo: string }) => (metodo === 'en_linea' ? <MarcaEnLinea /> : <>{etiquetaDeMetodo(metodo)}</>)

/** Las cifras bajo el desglose: En caja, En línea con lo retenido, y Sugerido. El desglose no trae el medio (SPEI o tarjeta) de cada cobro. */
function subtotales(s: SugeridoPartido): [string, number, boolean][] {
  const retenido = cobrosRetenidos(s.desglose).reduce((t, r) => t + r.centavos, 0)
  return [
    ['En caja', s.cajaCentavos, false],
    [`En línea${retenido > 0 ? ` · ${formatoMoneda(retenido)} retenido` : ''}`, s.enLineaCentavos, false],
    ['Sugerido', s.centavos, true],
  ]
}

type Sugerido = NonNullable<Suspension['sugerido']>

/** El `dd` de "Meses no usados": "ene–mar 2027 (3 meses)" y que el periodo en curso cuenta como usado. */
export function MesesNoUsados({ sugerido: s, periodoEnCurso }: { sugerido: Sugerido | null | undefined; periodoEnCurso: string }) {
  return (
    <>
      <Typography>{s && s.meses > 0 && s.desde && s.hasta ? `${rangoSinConteo(s.desde, s.hasta)} (${s.meses} ${s.meses === 1 ? 'mes' : 'meses'})` : 'Ninguno'}</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: 13 }}>{formatoMes(periodoEnCurso)}, el periodo en curso, cuenta como usado.</Typography>
    </>
  )
}

export function Desglose({ sugerido: s, pagadoHasta }: { sugerido: Sugerido | null | undefined; pagadoHasta: string | null }) {
  const bajoSm = useBajoSm()
  if (!s || s.meses === 0) return <Typography>No tiene meses pagados por adelantado.</Typography>
  if (s.desglose.length === 0) {
    return <Typography>Pagado hasta {pagadoHasta ? formatoMes(pagadoHasta) : '—'} desde la importación de datos: no hay ticket en el sistema. Sugerido: <b>{formatoMoneda(0)}</b>.</Typography>
  }
  if (bajoSm) {
    return (
      <>
        <ListaDeTarjetasSimple>
          {s.desglose.map((d) => (
            <Box component="li" key={`${d.ticketId}-${d.desde}`} sx={{ py: 1.5, borderBottom: 1, borderColor: 'hairline' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                <span>Ticket {d.folio ?? '—'} · {formatoFecha(d.en.slice(0, 10))}</span>
                <Box component="span" sx={MONO}>{formatoMoneda(d.subtotalCentavos)}</Box>
              </Box>
              <Typography variant="body2" sx={{ color: 'text.secondary', display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap', mt: 0.5 }}>
                <Pago metodo={d.metodo} /> · {rangoSinConteo(d.desde, d.hasta)} ({d.meses}) × {formatoMoneda(d.porMesCentavos)}
              </Typography>
              {d.retenido && RETENIDO_FUERA}
            </Box>
          ))}
        </ListaDeTarjetasSimple>
        <Box sx={{ borderTop: 2, borderColor: 'text.primary', pt: 0.5 }}>
          {subtotales(s).map(([t, v, total]) => (
            <Box key={t} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.5, ...(total ? { fontWeight: 700, borderTop: 1, borderColor: 'hairline', pt: 1 } : {}) }}>
              <span>{t}</span><Box component="span" sx={{ ...MONO, whiteSpace: 'nowrap', flex: 'none' }}>{formatoMoneda(v)}</Box>
            </Box>
          ))}
        </Box>
      </>
    )
  }
  return (
    <Box component="table" aria-label="Desglose por ticket" sx={{ width: 1, borderCollapse: 'collapse', fontSize: 14, '& th, & td': { py: 1, px: 1, borderBottom: 1, borderColor: 'hairline', textAlign: 'left' }, '& .num': { ...MONO, textAlign: 'right' } }}>
      <thead>
        <tr><th scope="col">Ticket</th><th scope="col">Fecha</th><th scope="col">Pagó</th><th scope="col">Meses no usados</th><th scope="col" className="num">Por mes</th><th scope="col" className="num">Subtotal</th></tr>
      </thead>
      <tbody>
        {s.desglose.map((d) => (
          <tr key={`${d.ticketId}-${d.desde}`}>
            <Box component="td" sx={MONO}>{d.folio ?? '—'}</Box>
            <Box component="td" sx={{ whiteSpace: 'nowrap' }}>{formatoFecha(d.en.slice(0, 10))}</Box>
            <td><Pago metodo={d.metodo} />{d.retenido && RETENIDO_FUERA}</td>
            <td>{rangoSinConteo(d.desde, d.hasta)} ({d.meses})</td>
            <td className="num">{formatoMoneda(d.porMesCentavos)}</td>
            <td className="num">{formatoMoneda(d.subtotalCentavos)}</td>
          </tr>
        ))}
        {subtotales(s).map(([t, v, total], i) => (
          <Box component="tr" key={t} sx={{
            color: total ? 'text.primary' : 'text.secondary', ...(total ? { fontWeight: 700 } : {}),
            ...(i === 0 ? { '&& > th, && > td': { borderTop: 2, borderTopColor: 'text.primary', borderBottom: 0 } } : i === 1 ? { '&& > th, && > td': { borderBottom: 1 } } : {}),
          }}>
            <Box component="th" scope="row" colSpan={5} sx={{ fontWeight: total ? 700 : 400 }}>{t}</Box>
            <td className="num">{formatoMoneda(v)}</td>
          </Box>
        ))}
      </tbody>
    </Box>
  )
}

const ListaDeTarjetasSimple = ({ children }: { children: ReactNode }) => <Box component="ul" aria-label="Desglose por ticket" sx={{ m: 0, p: 0, listStyle: 'none' }}>{children}</Box>

/** UX-6 (frames 20 a 22): qué se suspende, por qué, los meses no usados y de dónde sale el sugerido. */
export function DatosDeSuspension({ s }: { s: Solicitud }) {
  const x = s.suspension
  if (!x) return null
  const dt = { color: 'text.secondary' } as const
  return (
    <>
      <Encabezado x={x} />
      <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: '160px minmax(0, 1fr)' }, columnGap: 3, rowGap: { xs: 0.5, sm: 1 }, m: 0, mb: 2, '& dd': { m: 0, mb: { xs: 1.5, sm: 0 } } }}>
        <Typography component="dt" sx={dt}>Justificación</Typography>
        <Typography component="dd">{s.motivo}</Typography>
        <Typography component="dt" sx={dt}>Pidió</Typography>
        <Typography component="dd">{s.solicitadaPor.nombre} · {hace(s.creadaEn)}</Typography>
        <Typography component="dt" sx={dt}>Pagado hasta</Typography>
        <Typography component="dd">{x.pagadoHasta ? formatoMes(x.pagadoHasta) : 'Sin pagos'}</Typography>
        <Typography component="dt" sx={dt}>Meses no usados</Typography>
        <Box component="dd"><MesesNoUsados sugerido={x.sugerido} periodoEnCurso={x.periodoEnCurso} /></Box>
      </Box>
      <Typography sx={{ fontWeight: 700, mb: 1 }}>Desglose por ticket</Typography>
      <Desglose sugerido={x.sugerido} pagadoHasta={x.pagadoHasta} />
      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>Lo pagado en la caja (efectivo, tarjeta o transferencia) se devuelve desde la caja; lo pagado en línea se devuelve aparte, nunca en efectivo: si fue por SPEI, la oficina hace una transferencia; si fue con tarjeta, vuelve a la misma tarjeta por Openpay.</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', my: 2 }}>
        {x.objetivo === 'tag'
          ? `Al aprobar: el TAG se suspende hoy (desde ${formatoMes(x.periodoEnCurso)}) y sale de la siguiente carga. Al rechazar: no cambia nada.`
          : `Al aprobar: la casa se suspende hoy (desde ${formatoMes(x.periodoEnCurso)}) y sus TAGs salen de la siguiente carga. Al rechazar: no cambia nada.`}
      </Typography>
    </>
  )
}

const OPCION = { border: 1, borderColor: 'hairline', borderRadius: 1.5, px: 2, py: 1.5 } as const
const ELEGIDA = { border: 2, borderColor: 'primary.main', px: 'calc(16px - 1px)', py: 'calc(12px - 1px)' } as const

/**
 * "Método": chips de selección única Efectivo / Transferencia (`role="radio"`), navegables con flechas. Sin método por omisión (mezcla
 * de efectivo con otra forma), ninguno va marcado y el primero recibe el foco.
 */
function Metodo({ valor, porOmision, error, onCambio }: { valor: MetodoReembolso | null; porOmision: MetodoReembolso | null; error: string | null; onCambio: (m: MetodoReembolso) => void }) {
  const metodos: MetodoReembolso[] = ['efectivo', 'transferencia']
  const mover = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const otro = metodos.find((m) => m !== valor)!
    onCambio(otro)
    setTimeout(() => document.getElementById(`metodo-${otro}`)?.focus(), 0)
  }
  return (
    <Box>
      <Typography id="metodo-reembolso" variant="subtitle2" sx={{ mb: 1 }}>Método</Typography>
      <Box role="radiogroup" aria-labelledby="metodo-reembolso" aria-describedby="metodo-ayuda" aria-invalid={!!error || undefined} onKeyDown={mover} sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        {metodos.map((m, i) => {
          const elegido = m === valor
          return (
            <Chip key={m} id={`metodo-${m}`} role="radio" aria-checked={elegido} tabIndex={elegido || (valor === null && i === 0) ? 0 : -1} label={METODO_REEMBOLSO[m]} clickable
              color={elegido ? 'primary' : 'default'} variant={elegido ? 'filled' : 'outlined'} icon={elegido ? <CheckIcon aria-hidden="true" sx={{ fontSize: 16 }} /> : undefined}
              onClick={() => onCambio(m)} sx={{ height: { xs: 44, md: 32 }, fontSize: 14, fontWeight: 600, px: 0.5, ...(error && !elegido ? { borderColor: 'error.main' } : {}) }} />
          )
        })}
      </Box>
      <Typography id="metodo-ayuda" role={error ? 'alert' : undefined} variant="body2" sx={{ color: error ? 'error.main' : 'text.secondary', mt: 1, fontSize: 13 }}>
        {error ?? ayudaDeMetodo(valor, porOmision)}
      </Typography>
    </Box>
  )
}

/** Encabezado de cada parte: «En caja · lo que se pagó en la caja». */
function Parte({ titulo, sub, separada = false, children }: { titulo: string; sub: string; separada?: boolean; children: ReactNode }) {
  return (
    <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, minWidth: 0, display: 'grid', gap: 1.5, ...(separada ? { borderTop: '1px solid', borderTopColor: 'hairline', pt: 2 } : {}) }}>
      <Box component="legend" sx={{ p: 0, width: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2, mb: 1.5 }}>
        <Typography component="span" sx={{ fontWeight: 700 }}>{titulo}</Typography>
        <Typography component="span" variant="body2" sx={{ color: 'text.secondary', fontSize: 13, textAlign: 'right' }}>{sub}</Typography>
      </Box>
      {children}
    </Box>
  )
}

// El campo es angosto (frame 01), pero su ayuda usa todo el ancho.
const CAMPO_ANGOSTO = { '& .MuiInputBase-root': { maxWidth: { sm: 220 } } } as const
const NADA = <Typography variant="body2" sx={{ color: 'text.secondary' }}>Nada que devolver aquí.</Typography>
const AYUDA = { fontSize: 13 } as const

/** Corrección 2: el aviso de un cobro en línea retenido, con el motivo exacto; se resuelve fuera, nunca en efectivo. */
function AvisoDeRetenido({ r }: { r: ReturnType<typeof cobrosRetenidos>[number] }) {
  return (
    <Box role="note" id={`retenido-${r.ticketId}`} sx={{ bgcolor: cobranza.avisar.bg, borderLeft: 4, borderColor: cobranza.avisar.ink, borderRadius: 1, px: 2, py: 1.5, fontSize: 14 }}>
      <Typography sx={{ fontWeight: 700, fontSize: 14, color: cobranza.avisar.ink, display: 'flex', gap: 0.75, alignItems: 'center' }}>
        <WarningIcon sx={{ fontSize: 18 }} aria-hidden="true" />{tituloDeRetenido(r)}
      </Typography>
      <Typography sx={{ fontSize: 14 }}>
        {MOTIVO_RETENIDO[r.motivo]}, así que el sistema no lo devuelve. <b>Se resuelve fuera del sistema</b>: revísalo en{' '}
        <Link component={EnlaceRuta} to={RUTA_PAGOS_EN_LINEA}>Pagos en línea</Link>. No lo devuelvas en efectivo.
      </Typography>
    </Box>
  )
}

/** El resumen gris: qué sale de la caja y qué se devuelve de lo pagado en línea. */
function Resumen({ trozos }: { trozos: ReturnType<typeof resumenDeReembolso> }) {
  if (!trozos) return null
  return (
    <Typography role="status" sx={{ bgcolor: 'background.default', borderRadius: 1, px: 1.5, py: 1, fontSize: 14, mt: 1.5 }}>
      {trozos.map((t, i) => <Fragment key={i}>{typeof t === 'string' ? t : <b>{t.fuerte}</b>}</Fragment>)}
    </Typography>
  )
}

/**
 * "Al aprobar" (UX-6, T-0 019): Reembolsar con dos partes, cada una con su monto editable a la baja hasta su tope (la de caja con su
 * método) o Sin reembolso (las dos en 0). Con sugerido 0, Reembolsar va deshabilitada y con su porqué. `errores` se pintan al aprobar.
 */
export function AlAprobar({ sugerido: sug, titulo = 'Al aprobar', d, onCambio, errores }: {
  sugerido: Sugerido | null | undefined
  /** Spec 035: "Reembolso" en el formulario del administrador. */
  titulo?: string
  d: DecisionReembolso
  onCambio: (d: DecisionReembolso) => void
  errores: ErroresDeReembolso
}) {
  const sugerido = sug?.centavos ?? 0
  const sinReembolso = sugerido === 0
  const retenidos = sug ? cobrosRetenidos(sug.desglose) : []
  const porQue = !sug || sug.meses === 0 ? 'No tiene meses pagados por adelantado.'
    : retenidos.length > 0 && sug.desglose.every((x) => x.metodo === 'en_linea')
      ? 'Lo pagado en línea está retenido y se resuelve fuera del sistema; no se devuelve en efectivo.'
      : 'No hay ticket del que salga el reembolso: los meses vienen de la importación. Si corresponde devolver algo, se arregla fuera del sistema.'
  const ultimo = sug ? ultimoMesEnLinea(sug.desglose) : null
  return (
    <Box sx={{ mb: 3 }}>
      <Typography id="al-aprobar" sx={{ fontWeight: 700, mb: 1 }}>{titulo}</Typography>
      <RadioGroup aria-labelledby="al-aprobar" value={d.reembolsar ? 'reembolsar' : 'sin'} onChange={(_, v) => { if (!(sinReembolso && v === 'reembolsar')) onCambio({ ...d, reembolsar: v === 'reembolsar' }) }} sx={{ gap: 1.5 }}>
        <Box sx={{ ...OPCION, ...(d.reembolsar ? ELEGIDA : {}) }}>
          {/* UX-6: con sugerido 0, deshabilitada pero enfocable (`aria-disabled`, nunca `disabled`) para que su porqué se lea con el foco. */}
          <FormControlLabel value="reembolsar" control={<Radio slotProps={{ input: sinReembolso ? { 'aria-disabled': true, 'aria-describedby': 'reembolsar-porque' } : {} }} />} label="Reembolsar"
            // Solo la opción se atenúa: su porqué, en color secundario, tiene que leerse.
            sx={{ m: 0, ...(sinReembolso ? { opacity: 0.6, cursor: 'not-allowed', '& *': { cursor: 'not-allowed' } } : {}) }} />
          {sinReembolso && <Typography id="reembolsar-porque" variant="body2" sx={{ color: 'text.secondary', pl: 4.5, fontSize: 13 }}>{porQue}</Typography>}
          {d.reembolsar && !sinReembolso && sug && (
            <Box sx={{ pl: { xs: 0, sm: 4.5 }, display: 'grid', gap: 2, mt: 1 }}>
              <Parte titulo="En caja" sub="lo que se pagó en la caja">
                {sug.cajaCentavos > 0 ? (
                  <>
                    {/* `key`: con otro sugerido la decisión vuelve a arrancar; los dos campos también, para que digan lo que se manda. */}
                    <Box sx={CAMPO_ANGOSTO}>
                      <CampoMonto key={claveDelSugerido(sug)} id="monto-caja" etiqueta={`Monto en caja (hasta ${formatoMoneda(sug.cajaCentavos)})`} valor={d.caja} onCambio={(caja) => onCambio({ ...d, caja })}
                        error={!!errores.caja} helperText={errores.caja ?? 'Puedes bajarlo hasta $0.00; no subirlo.'} />
                    </Box>
                    {(d.caja ?? 0) > 0 && <Metodo valor={d.metodo} porOmision={metodoPorOmision(sug.desglose)} error={errores.metodo} onCambio={(metodo) => onCambio({ ...d, metodo })} />}
                  </>
                ) : NADA}
              </Parte>
              <Parte titulo="En línea" sub="lo que se pagó en el portal" separada>
                {sug.enLineaCentavos > 0 ? (
                  <>
                    <Box sx={CAMPO_ANGOSTO}>
                      <CampoMonto key={claveDelSugerido(sug)} id="monto-en-linea" etiqueta={`Monto en línea (hasta ${formatoMoneda(sug.enLineaCentavos)})`} valor={d.enLinea} onCambio={(enLinea) => onCambio({ ...d, enLinea })}
                        error={!!errores.enLinea} helperText={errores.enLinea ?? `Puedes bajarlo hasta $0.00; no subirlo.${ultimo ? ` Si lo bajas, se devuelve empezando por el último mes (${formatoMes(ultimo)}) hacia atrás.` : ''}`} />
                    </Box>
                    <Typography variant="body2" sx={{ color: 'text.secondary', ...AYUDA }}>
                      Lo pagado por <b>SPEI</b> lo devuelve la oficina con una transferencia y registra la clave de rastreo; lo pagado con <b>tarjeta</b> vuelve a la misma tarjeta por Openpay. No sale de la caja ni entra al corte: se sigue en Pagos en línea y en el reporte de cierre.
                    </Typography>
                  </>
                ) : retenidos.length > 0 ? (
                  <Box sx={CAMPO_ANGOSTO}>
                    {/* N3 (frame 02): deshabilitado pero enfocable (`aria-disabled` + solo lectura), para que el aviso de abajo se lea con el foco. */}
                    <Campo id="monto-en-linea" etiqueta="Monto en línea" value={formatoMoneda(0)}
                      slotProps={{ htmlInput: { readOnly: true, 'aria-disabled': true, 'aria-describedby': retenidos.map((r) => `retenido-${r.ticketId}`).join(' '), style: { textAlign: 'right', fontFamily: "'Atkinson Hyperlegible Mono', monospace" } } }}
                      sx={{ '& .MuiInputBase-root': { bgcolor: 'action.hover', color: 'text.secondary' }, '& .MuiOutlinedInput-notchedOutline': { borderStyle: 'dashed' } }} />
                  </Box>
                ) : NADA}
                {retenidos.map((r) => <AvisoDeRetenido key={r.ticketId} r={r} />)}
              </Parte>
            </Box>
          )}
        </Box>
        <Box sx={{ ...OPCION, ...(!d.reembolsar ? ELEGIDA : {}) }}>
          <FormControlLabel value="sin" control={<Radio />} label="Sin reembolso" sx={{ m: 0 }} />
          {!d.reembolsar && <Typography variant="body2" sx={{ color: 'text.secondary', pl: 4.5, fontSize: 13 }}>Se suspende y no se devuelve nada.</Typography>}
        </Box>
      </RadioGroup>
      {!sinReembolso && <Resumen trozos={resumenDeReembolso(d, sug)} />}
    </Box>
  )
}

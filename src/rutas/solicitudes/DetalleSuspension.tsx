import CheckIcon from '@mui/icons-material/Check'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Typography from '@mui/material/Typography'
import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { CampoMonto } from '../../componentes/CampoMonto'
import { formatoFecha, formatoMes, formatoMoneda } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
import { METODO_REEMBOLSO, rangoSinConteo, type MetodoReembolso } from '../../lib/suspension'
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

export interface DecisionReembolso { reembolsar: boolean; monto: number | null; metodo: MetodoReembolso }

/**
 * La decisión de quien aprueba (UX-6): por omisión Reembolsar con el sugerido si es mayor que 0; si no, Sin reembolso. Si el sugerido
 * cambia (409 `SUGERIDO_CAMBIO` y la bandeja se relee), vuelve a arrancar con el nuevo.
 */
export function useDecisionReembolso(sugerido: number) {
  const inicial = (): DecisionReembolso => ({ reembolsar: sugerido > 0, monto: sugerido > 0 ? sugerido : null, metodo: 'efectivo' })
  const [d, setD] = useState(inicial)
  const [visto, setVisto] = useState(sugerido)
  if (visto !== sugerido) {
    setVisto(sugerido)
    setD(inicial())
  }
  return [d, setD] as const
}

/** "Mariana Robles Ibarra · CR-114 · Nissan Versa ABC-123": la unidad y el vehículo salen de la ficha del titular. */
function Encabezado({ x }: { x: Suspension }) {
  const ficha = useFicha(x.titularId ?? '', !!x.titularId)
  const tag = ficha.data?.tags.find((t) => t.id === x.tagId)
  const vehiculo = tag?.vehiculo ? [tag.vehiculo.descripcion, tag.vehiculo.placas].filter(Boolean).join(' ') : null
  const partes = [x.titularNombre, x.unidadClave ?? ficha.data?.unidad?.clave, vehiculo].filter(Boolean)
  return partes.length > 0 ? <Typography sx={{ mb: 2 }}>{partes.join(' · ')}</Typography> : null
}

function Desglose({ x }: { x: Suspension }) {
  const bajoSm = useBajoSm()
  const s = x.sugerido
  if (!s || s.meses === 0) return <Typography>No tiene meses pagados por adelantado.</Typography>
  if (s.desglose.length === 0) {
    return <Typography>Pagado hasta {x.pagadoHasta ? formatoMes(x.pagadoHasta) : '—'} desde la importación de datos: no hay ticket en el sistema. Sugerido: <b>{formatoMoneda(0)}</b>.</Typography>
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
              <Typography variant="body2" color="text.secondary">{rangoSinConteo(d.desde, d.hasta)} ({d.meses}) × {formatoMoneda(d.porMesCentavos)}</Typography>
            </Box>
          ))}
        </ListaDeTarjetasSimple>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', borderTop: 2, borderColor: 'text.primary', pt: 1, fontWeight: 700 }}>
          <span>Sugerido</span><Box component="span" sx={MONO}>{formatoMoneda(s.centavos)}</Box>
        </Box>
      </>
    )
  }
  return (
    <Box component="table" aria-label="Desglose por ticket" sx={{ width: 1, borderCollapse: 'collapse', fontSize: 14, '& th, & td': { py: 1, px: 1, borderBottom: 1, borderColor: 'hairline', textAlign: 'left' }, '& .num': { ...MONO, textAlign: 'right' } }}>
      <thead>
        <tr><th scope="col">Ticket</th><th scope="col">Fecha</th><th scope="col">Meses no usados</th><th scope="col" className="num">Por mes</th><th scope="col" className="num">Subtotal</th></tr>
      </thead>
      <tbody>
        {s.desglose.map((d) => (
          <tr key={`${d.ticketId}-${d.desde}`}>
            <Box component="td" sx={MONO}>{d.folio ?? '—'}</Box>
            <td>{formatoFecha(d.en.slice(0, 10))}</td>
            <td>{rangoSinConteo(d.desde, d.hasta)} ({d.meses})</td>
            <td className="num">{formatoMoneda(d.porMesCentavos)}</td>
            <td className="num">{formatoMoneda(d.subtotalCentavos)}</td>
          </tr>
        ))}
        <Box component="tr" sx={{ fontWeight: 700, '&& > th, && > td': { borderTop: 2, borderTopColor: 'text.primary' } }}>
          <th scope="row" colSpan={4}>Sugerido</th>
          <td className="num">{formatoMoneda(s.centavos)}</td>
        </Box>
      </tbody>
    </Box>
  )
}

const ListaDeTarjetasSimple = ({ children }: { children: ReactNode }) => <Box component="ul" aria-label="Desglose por ticket" sx={{ m: 0, p: 0, listStyle: 'none' }}>{children}</Box>

/** UX-6 (frames 20 a 22): qué se suspende, por qué, los meses no usados y de dónde sale el sugerido. */
export function DatosDeSuspension({ s }: { s: Solicitud }) {
  const x = s.suspension
  if (!x) return null
  const sug = x.sugerido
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
        <Box component="dd">
          <Typography>{sug && sug.meses > 0 && sug.desde && sug.hasta ? `${rangoSinConteo(sug.desde, sug.hasta)} (${sug.meses} ${sug.meses === 1 ? 'mes' : 'meses'})` : 'Ninguno'}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ fontSize: 13 }}>{formatoMes(x.periodoEnCurso)}, el periodo en curso, cuenta como usado.</Typography>
        </Box>
      </Box>
      <Typography sx={{ fontWeight: 700, mb: 1 }}>Desglose por ticket</Typography>
      <Desglose x={x} />
      <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>Lo pagado por mes sale del renglón del ticket: neto de descuento, con IVA, redondeado hacia abajo.</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ my: 2 }}>
        {x.objetivo === 'tag'
          ? `Al aprobar: el TAG se suspende hoy (desde ${formatoMes(x.periodoEnCurso)}) y sale de la siguiente carga. Al rechazar: no cambia nada.`
          : `Al aprobar: la casa se suspende hoy (desde ${formatoMes(x.periodoEnCurso)}) y sus TAGs salen de la siguiente carga. Al rechazar: no cambia nada.`}
      </Typography>
    </>
  )
}

const OPCION = { border: 1, borderColor: 'hairline', borderRadius: 1.5, px: 2, py: 1.5 } as const
const ELEGIDA = { border: 2, borderColor: 'primary.main', px: 'calc(16px - 1px)', py: 'calc(12px - 1px)' } as const

/** "Método": chips de selección única Efectivo / Transferencia (`role="radio"`), navegables con flechas. */
function Metodo({ valor, onCambio }: { valor: MetodoReembolso; onCambio: (m: MetodoReembolso) => void }) {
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
      <Box role="radiogroup" aria-labelledby="metodo-reembolso" onKeyDown={mover} sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        {metodos.map((m) => {
          const elegido = m === valor
          return (
            <Chip key={m} id={`metodo-${m}`} role="radio" aria-checked={elegido} tabIndex={elegido ? 0 : -1} label={METODO_REEMBOLSO[m]} clickable
              color={elegido ? 'primary' : 'default'} variant={elegido ? 'filled' : 'outlined'} icon={elegido ? <CheckIcon aria-hidden="true" sx={{ fontSize: 16 }} /> : undefined}
              onClick={() => onCambio(m)} sx={{ height: { xs: 44, md: 32 }, fontSize: 14, fontWeight: 600, px: 0.5 }} />
          )
        })}
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1, fontSize: 13 }}>
        {valor === 'efectivo' ? 'El efectivo sale hoy de la caja: aparece en el corte como «Reembolsos en efectivo».' : 'No sale de la caja; se registra como reembolso por transferencia.'}
      </Typography>
    </Box>
  )
}

/**
 * "Al aprobar" (UX-6): Reembolsar (monto editable a la baja, hasta el sugerido, y método) o Sin reembolso. Con sugerido 0, Reembolsar
 * va deshabilitada y con su porqué. `errorMonto` lo pinta al intentar aprobar.
 */
export function AlAprobar({ s, d, onCambio, errorMonto }: { s: Solicitud; d: DecisionReembolso; onCambio: (d: DecisionReembolso) => void; errorMonto: string | null }) {
  const sug = s.suspension?.sugerido
  const sugerido = sug?.centavos ?? 0
  const sinReembolso = sugerido === 0
  const porQue = !sug || sug.meses === 0 ? 'No tiene meses pagados por adelantado.'
    : 'No hay ticket del que salga el reembolso: los meses vienen de la importación. Si corresponde devolver algo, se arregla fuera del sistema.'
  return (
    <Box sx={{ mb: 3 }}>
      <Typography id="al-aprobar" sx={{ fontWeight: 700, mb: 1 }}>Al aprobar</Typography>
      <RadioGroup aria-labelledby="al-aprobar" value={d.reembolsar ? 'reembolsar' : 'sin'} onChange={(_, v) => { if (!(sinReembolso && v === 'reembolsar')) onCambio({ ...d, reembolsar: v === 'reembolsar' }) }} sx={{ gap: 1.5 }}>
        <Box sx={{ ...OPCION, ...(d.reembolsar ? ELEGIDA : {}), ...(sinReembolso ? { opacity: 0.6 } : {}) }}>
          {/* UX-6: con sugerido 0, deshabilitada pero enfocable (`aria-disabled`, nunca `disabled`) para que su porqué se lea con el foco. */}
          <FormControlLabel value="reembolsar" control={<Radio slotProps={{ input: sinReembolso ? { 'aria-disabled': true, 'aria-describedby': 'reembolsar-porque' } : {} }} />} label="Reembolsar"
            sx={{ m: 0, ...(sinReembolso ? { cursor: 'not-allowed', '& *': { cursor: 'not-allowed' } } : {}) }} />
          {sinReembolso && <Typography id="reembolsar-porque" variant="body2" color="text.secondary" sx={{ pl: 4.5, fontSize: 13 }}>{porQue}</Typography>}
          {d.reembolsar && !sinReembolso && (
            <Box sx={{ pl: { xs: 0, sm: 4.5 }, display: 'grid', gap: 2, mt: 1 }}>
              <Box sx={{ maxWidth: { sm: 220 } }}>
                <CampoMonto key={sugerido} id="monto-reembolso" etiqueta={`Monto (hasta ${formatoMoneda(sugerido)})`} valor={d.monto} onCambio={(monto) => onCambio({ ...d, monto })}
                  error={!!errorMonto} helperText={errorMonto ?? 'Puedes bajarlo; no subirlo.'} />
              </Box>
              <Metodo valor={d.metodo} onCambio={(metodo) => onCambio({ ...d, metodo })} />
            </Box>
          )}
        </Box>
        <Box sx={{ ...OPCION, ...(!d.reembolsar ? ELEGIDA : {}) }}>
          <FormControlLabel value="sin" control={<Radio />} label="Sin reembolso" sx={{ m: 0 }} />
          {!d.reembolsar && <Typography variant="body2" color="text.secondary" sx={{ pl: 4.5, fontSize: 13 }}>Se suspende y no se devuelve nada.</Typography>}
        </Box>
      </RadioGroup>
    </Box>
  )
}

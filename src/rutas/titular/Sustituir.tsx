import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import type { Ref } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { textoDeLoQueSobra, textosDeSustituir, type Ligado, type MetodoDevolucion } from '../../lib/anulacion'
import { formatoMoneda } from '../../lib/formato'
import { useBajoMd } from '../../lib/medidas'
import type { CuentaConSaldo } from '../../lib/saldo'
import { cobranza, colores } from '../../tema/tokens'
import { SeVende } from './disponibilidad'

// Spec 043 (frames 09 a 12): las piezas del cobro que sustituye a un ticket anulado. Fuera de este cobro y del ticket que sale de él, nada
// habla del saldo.

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const

export interface Sustitucion {
  ticketId: string
  folio: number | null
  /** Lo que no se devolvió al anularlo. */
  saldo: number
  venceEn: string | null
  /** Cómo se propone devolver lo que sobre: como se pagó. */
  forma: MetodoDevolucion | null
  /** Los TAGs del anulado que se pueden usar otra vez. */
  numeros: string[]
  /** Lo que no se pudo traer del anulado. */
  notas: string[]
  /** Spec 052: el ticket todavía está vigente y se anula al confirmar este cobro; `null` si ya estaba anulado. `pidio`: quien pidió una
   * anulación pendiente de ese ticket, si se sabe. */
  anula: { motivo: string; metodo: string; pidio: string | null } | null
}

export function AvisoDeSustituir({ x }: { x: Sustitucion }) {
  const textos = textosDeSustituir(x.folio)
  return (
    <Box role="note" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderLeft: `4px solid ${colores.primary}`, borderRadius: 1.5, px: 3, py: 2 }}>
      <strong>{textos.titulo(x.saldo)}</strong>
      {x.saldo > 0 && <div>{textos.detalle(x.venceEn)}</div>}
      {x.notas.map((n) => <div key={n}>{n}</div>)}
    </Box>
  )
}

/** Spec 052 (05 a 08): en lugar de «Sustituye al ticket N»: aquí el ticket todavía no está anulado. Todo lo que pagó cuenta a favor. */
export function AvisoAnularYCobrar({ x, anula }: { x: Sustitucion; anula: NonNullable<Sustitucion['anula']> }) {
  const sobra = textoDeLoQueSobra(anula.metodo)
  return (
    <Box role="note" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderLeft: `4px solid ${colores.primary}`, borderRadius: 1.5, px: 3, py: 2, display: 'grid', gap: 0.5 }}>
      <strong>Anula el ticket {x.folio} · {formatoMoneda(x.saldo)} a favor</strong>
      <div>Se anula al confirmar este cobro. Si cancelas, el ticket {x.folio} sigue vigente.</div>
      {sobra && <div>{sobra}</div>}
      {x.notas.map((n) => <div key={n}>{n}</div>)}
      <div><Box component="span" sx={{ color: 'text.secondary' }}>Motivo:</Box> {anula.motivo}</div>
    </Box>
  )
}

/** Spec 052 (09 a 12): por qué no se anuló ni se cobró; si otra caja ya lo hizo, el enlace a su ticket. */
export function ErrorDeAnularYCobrar({ texto, ligado }: { texto: string; ligado: Ligado | null }) {
  return (
    <>
      {texto}
      {ligado?.puedeVerlo && (
        <> <Link component={EnlaceRuta} to={`/ticket/${ligado.id}`} sx={{ fontWeight: 600, display: { xs: 'inline-flex', md: 'inline' }, alignItems: 'center', minHeight: { xs: 44, md: 'auto' } }}>Ver el ticket {ligado.folio}</Link></>
      )}
    </>
  )
}

/** Bajo el número de un TAG del anulado. */
export const SePuedeUsar = ({ folio }: { folio: number | null }) => <SeVende>Es el TAG del ticket {folio}. Se puede usar.</SeVende>

/** En el talón, el total y lo que hay a favor, antes de lo que se cobra o se devuelve. */
export function CuentaDelSaldo({ total, cuenta, folio }: { total: number; cuenta: CuentaConSaldo; folio: number | null }) {
  const fila = { display: 'flex', justifyContent: 'space-between', gap: 2 } as const
  return (
    <Box sx={{ borderTop: 1, borderColor: 'hairline', pt: 2, mt: 2, display: 'grid', gap: 1 }}>
      <Box sx={fila}><span>Total</span><Box component="span" sx={MONO}>{formatoMoneda(total)}</Box></Box>
      <Box sx={{ ...fila, color: cobranza.ok.ink, fontWeight: 700 }}><span>{textosDeSustituir(folio).renglon}</span><Box component="span" sx={MONO}>−{formatoMoneda(cuenta.aFavor)}</Box></Box>
    </Box>
  )
}

/** En lugar del método de pago, cuando el ticket nuevo cuesta menos. La devolución la entrega quien cobra, sin otra autorización (decisión del dueño). */
export function ComoSeDevuelve({ ref, valor, onCambio }: { ref: Ref<HTMLDivElement>; valor: MetodoDevolucion | null; onCambio: (m: MetodoDevolucion) => void }) {
  const bajoMd = useBajoMd()
  return (
    <Box sx={{ display: 'flex', gap: 3, alignItems: { xs: 'stretch', md: 'center' }, flexDirection: { xs: 'column', md: 'row' } }}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }} id="devolver-etiqueta">Cómo se devuelve</Typography>
      <ToggleButtonGroup ref={ref} tabIndex={-1} exclusive size="small" color="primary" fullWidth={bajoMd} value={valor} aria-labelledby="devolver-etiqueta" aria-describedby={valor ? undefined : 'metodo-falta'}
        onChange={(_, v: MetodoDevolucion | null) => v && onCambio(v)}>
        {([['efectivo', 'Efectivo'], ['transferencia', 'Transferencia']] as const).map(([m, texto]) => (
          <ToggleButton key={m} value={m} sx={{ textTransform: 'none', height: { xs: 44, md: 36 }, px: { xs: 2, md: 4 } }}>{texto}</ToggleButton>
        ))}
      </ToggleButtonGroup>
      {!valor && <Typography variant="body2" id="metodo-falta" sx={{ fontWeight: 600 }}>Falta elegir cómo se devuelve.</Typography>}
    </Box>
  )
}

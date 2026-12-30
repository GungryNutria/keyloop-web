import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'
import { formatoMes } from '../../lib/formato'
import { sumarMeses } from '../../lib/meses'
import { APAGADO_CON_FOCO, BOTON_DE_PASO as BOTON } from './botonDePaso'

/** Meses sueltos que se pueden cobrar a la vez por TAG (hoy un valor del cliente: la API no lo expone). */
export const TOPE_MESES = 12

const textoMeses = (n: number) => `${n} ${n === 1 ? 'mes' : 'meses'}`

/** "dic 2026 a feb 2027"; con un solo mes, "dic 2026". */
export const periodoDe = (desde: string, hasta: string) => (desde === hasta ? formatoMes(desde) : `${formatoMes(desde)} a ${formatoMes(hasta)}`)

interface Props {
  numero: string
  /** Residente: 1 · 3 · 6 · Anualidad. Los demás: 1 · 3 · 6 · 12 (UX-Q2). */
  conAnualidad: boolean
  meses: number
  anual: boolean
  /** Spec 040 (A2): la anualidad son los mismos 12 meses a los que se llega con «+», así que «−» regresa de ella a 11. */
  anualEsDoce?: boolean
  /** Primer mes que se cobra (el siguiente al pagado hasta) y, si hay mensualidades, el último. */
  periodo: { desde: string; hasta: string } | null
  /** Con anualidad: los meses vencidos que se cobran antes de ella. */
  vencidas?: { desde: string; meses: number } | null
  /** La tira de meses va en el renglón de detalle, arriba del texto. */
  tira: ReactNode
  onMeses: (n: number) => void
  onAnualidad: () => void
  /** Nombres de − y + si no son "Un mes menos/más para <numero>" (la cuota de la casa, spec 008). */
  etiquetas?: { menos: string; mas: string }
  /** Id de la nota que explica por qué no se baja de `minimo` (P-6 y spec 036). */
  describeMenos?: string
  /** Los meses que el ticket tiene que pagar por lo menos (spec 036: hasta el mes en curso, si reactiva). */
  minimo?: number
}

const PRESIONADO = { bgcolor: 'primary.main', color: 'primary.contrastText', borderColor: 'primary.main', '&:hover': { bgcolor: 'primary.dark', borderColor: 'primary.dark' } } as const

// FX-3 (spec 003): el grupo de control no se mueve. Medidas fijas (ancho y alto), sin condicionales por valor;
// lo único que crece es el detalle, en su propio renglón y con alto fijo (corta dentro de él).
export function SelectorMeses({ numero, conAnualidad, meses, anual, anualEsDoce = false, periodo, vencidas, tira, onMeses, onAnualidad, etiquetas, describeMenos, minimo = 1 }: Props) {
  const enTope = meses >= TOPE_MESES
  const atajo = (n: number) => (
    <Button key={n} variant="outlined" aria-pressed={!anual && meses === n} disabled={n < minimo} aria-describedby={n < minimo ? describeMenos : undefined} onClick={() => onMeses(n)} sx={{ ...BOTON, ...(!anual && meses === n ? PRESIONADO : {}) }}>
      {n}
    </Button>
  )
  const antes = anual && vencidas ? `${periodoDe(vencidas.desde, sumarMeses(vencidas.desde, vencidas.meses - 1))} ${vencidas.meses === 1 ? 'vencido' : 'vencidos'} + anualidad ` : ''
  const base = periodo ? `${antes}${periodoDe(periodo.desde, periodo.hasta)} · Pagado hasta ${formatoMes(periodo.hasta)}` : ''
  const tope = !anual && enTope ? ` · Tope: ${TOPE_MESES} meses por ticket` : ''
  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 3, rowGap: 2, mt: 2 }}>
        <Box role="group" aria-label={`Meses de ${numero}`} sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary', display: { xs: 'none', md: 'block' }, width: 48 }}>Meses</Typography>
          <Button variant="outlined" aria-label={etiquetas?.menos ?? `Un mes menos para ${numero}`} aria-describedby={describeMenos} disabled={anual ? !anualEsDoce : meses <= minimo} onClick={() => onMeses(anual ? TOPE_MESES - 1 : meses - 1)} sx={BOTON}>−</Button>
          <Typography component="span" sx={{ width: '9ch', textAlign: 'center', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{textoMeses(anual ? 12 : meses)}</Typography>
          {/* En Anualidad se apaga con `aria-disabled`: se llega a ella con este mismo botón y `disabled` soltaría el foco. */}
          <Button variant="outlined" aria-label={etiquetas?.mas ?? `Un mes más para ${numero}`} disabled={!anual && enTope} aria-disabled={anual || undefined} onClick={() => { if (!anual) onMeses(meses + 1) }} sx={{ ...BOTON, ...APAGADO_CON_FOCO }}>+</Button>
        </Box>
        <Box role="group" aria-label={`Atajos de meses de ${numero}`} sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          {[1, 3, 6].map(atajo)}
          {conAnualidad ? (
            <Button variant="outlined" aria-pressed={anual} onClick={onAnualidad} sx={{ ...BOTON, width: 'auto', px: 2.5, minWidth: 100, ...(anual ? PRESIONADO : {}) }}>
              Anualidad
            </Button>
          ) : atajo(12)}
        </Box>
        <Typography variant="body2" aria-hidden="true" sx={{ color: 'text.secondary', display: { xs: 'none', md: 'block' }, ml: 'auto', whiteSpace: 'nowrap' }}>↑ ↓ meses</Typography>
      </Box>
      <Box sx={{ mt: 1.5 }}>
        {tira}
        <Typography
          variant="body2"
          title={base + tope}
          sx={{
            mt: 1, lineHeight: '20px', height: { xs: 40, sm: 20 }, overflow: 'hidden',
            display: { xs: '-webkit-box', sm: 'block' }, WebkitLineClamp: { xs: 2, sm: 'unset' }, WebkitBoxOrient: 'vertical',
            whiteSpace: { xs: 'normal', sm: 'nowrap' }, textOverflow: { sm: 'ellipsis' },
          }}
        >
          {base}
          {tope && <Box component="span" sx={{ color: 'text.secondary' }}>{tope}</Box>}
        </Typography>
      </Box>
    </>
  )
}

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'
import type { components } from '../../api/tipos'
import { CubiertoPorCasa } from '../../componentes/CubiertoPorCasa'
import { EstadoCobranza } from '../../componentes/Indicadores'
import { TiraDeMeses } from '../../componentes/TiraDeMeses'
import type { Suspension } from '../../lib/estadoCobranza'
import { formatoMes, formatoMoneda } from '../../lib/formato'
import { useAnchoMinimo, useBajoMd } from '../../lib/medidas'
import { sumarMeses } from '../../lib/meses'
import { minimoParaReanudar, notaDelCobro, pagadoAntesDeSuspender, type Reanuda } from '../../lib/reanudar'
import { NotaReanudar } from './NotaReanudar'
import { SelectorMeses, TOPE_MESES } from './SelectorMeses'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

export type TagCubierto = components['schemas']['TagCubiertoDto']

/** La casa del titular en una privada por casa (spec 008): su cuota sustituye a las tarjetas por TAG de los residentes. */
export interface CasaDelCobro {
  clave: string
  /** "AAAA-MM"; nulo si la casa nunca ha pagado (P-6). */
  pagadoHasta: string | null
  estadoActual: string
  /** Dato de la API con `estadoActual` en SUSPENDER (spec 017); la etiqueta siempre es "Moroso" (R2). */
  suspensionActual: Suspension | null
  /** Primer mes que se cobraría: el siguiente al pagado por la casa (o el periodo en curso). */
  desdeMes: string
  /** Meses propuestos; 0 si el ticket no cobra la cuota por omisión (casa al corriente, D-9). */
  meses: number
  precioUnitarioCentavos: number
  tagsCubiertos: TagCubierto[]
  /** Spec 036: la casa está suspendida y la cuota de este ticket la reactiva. */
  reanuda: Reanuda | null
}

const vehiculoDe = (t: TagCubierto) => [t.vehiculo?.descripcion, t.vehiculo?.placas].filter(Boolean).join(' · ')
export const NOTA_SIN_PAGOS = 'La casa todavía no tiene pagos: con un TAG nuevo se cobra al menos 1 mes de cuota.'

// Spec 008 (pantalla 4, frames 11 a 17): la tarjeta "Cuota de la casa <clave>". Sin anualidad (P-10); los TAGs cubiertos solo se
// listan (D-5): sin meses, sin importe y sin Quitar; "Reponer" solo en los del titular que cobra.
export function CuotaCasaCobro({ id, casa, meses, hoy, despues, importe, exigeCuota, propios, reponiendo, campoReposicion, onMeses, onReponer }: {
  id: string
  casa: CasaDelCobro
  meses: number
  /** Periodo en curso de la privada ("AAAA-MM"). */
  hoy: string
  /** Cómo queda la casa con este ticket, de la vista previa. */
  despues: { estadoNuevo: string; suspensionNueva: Suspension | null } | undefined
  /** Lo que cobra la cuota en este ticket (renglón `cuota_unidad`), o `null` mientras calcula. */
  importe: number | null
  /** P-6: la casa no tiene pagos y el ticket vende un TAG: no se baja de 1 mes ni se quita. */
  exigeCuota: boolean
  /** Ids de los TAGs del titular que cobra que se pueden reponer. */
  propios: Set<string>
  reponiendo: Record<string, string>
  campoReposicion: (tagId: string, numero: string) => ReactNode
  onMeses: (n: number) => void
  onReponer: (tagId: string) => void
}) {
  const conCuota = meses > 0
  const bajoMd = useBajoMd()
  const cabeEnUno = useAnchoMinimo(1366)
  const { reanuda } = casa
  // Spec 036: con «Suspendido desde oct 2026 › Al corriente» el encabezado solo cabe en un renglón desde 1366 px.
  const enDosRenglones = !!reanuda && !cabeEnUno
  const minimo = reanuda ? minimoParaReanudar(casa.desdeMes, hoy) : 1
  const hasta = conCuota ? sumarMeses(casa.desdeMes, meses - 1) : null
  const idNota = `nota-cuota-${casa.clave}`
  const idCubiertos = `cubiertos-${casa.clave}`
  const tira = <TiraDeMeses pagadoHasta={reanuda ? pagadoAntesDeSuspender(reanuda) : casa.pagadoHasta} hoy={hoy} estado={reanuda ? 'SUSPENDER' : casa.estadoActual} suspension={casa.suspensionActual} suspendido={reanuda} porCobrar={hasta ? { desde: casa.desdeMes, hasta } : null} />
  const cobrarMeses = () => {
    onMeses(1)
    setTimeout(() => document.querySelector<HTMLElement>('[aria-label="Un mes más de cuota"]')?.focus(), 0)
  }
  return (
    <Box
      id={id}
      role="group"
      aria-label={`Cuota de la casa ${casa.clave}`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (!conCuota || (e.target as HTMLElement).closest('input, textarea, select, [role=combobox]')) return
        if (e.key === 'ArrowUp' && meses < TOPE_MESES) { e.preventDefault(); onMeses(meses + 1) }
        else if (e.key === 'ArrowDown' && meses > minimo) { e.preventDefault(); onMeses(meses - 1) }
      }}
      sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3, scrollMarginBottom: '200px' }}
    >
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', md: enDosRenglones ? 'minmax(0, 1fr) auto' : 'auto minmax(0, 1fr) auto' }, columnGap: 2, rowGap: 1, alignItems: 'center' }}>
        <span>Cuota de la casa <span style={MONO}>{casa.clave}</span></span>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', justifyContent: enDosRenglones ? undefined : { md: 'flex-end' }, gridRow: { xs: 2, md: enDosRenglones ? 2 : 1 }, gridColumn: { xs: '1 / -1', md: enDosRenglones ? '1 / -1' : 2 } }}>
          <EstadoCobranza estado={casa.estadoActual} suspension={casa.suspensionActual} suspendido={reanuda && { desde: bajoMd ? null : reanuda.desde }} />
          {conCuota && despues && <><span aria-hidden="true">›</span><EstadoCobranza estado={despues.estadoNuevo} suspension={despues.suspensionNueva} /></>}
        </Box>
        <span style={{ ...MONO, whiteSpace: 'nowrap', gridRow: 1, gridColumn: -2 }}>{conCuota && importe != null ? formatoMoneda(importe) : '—'}</span>
      </Box>
      {conCuota ? (
        <>
          <SelectorMeses
            numero="la cuota de la casa"
            etiquetas={{ menos: 'Un mes menos de cuota', mas: 'Un mes más de cuota' }}
            describeMenos={exigeCuota || minimo > 1 ? idNota : undefined}
            minimo={minimo}
            conAnualidad={false}
            meses={meses}
            anual={false}
            periodo={hasta ? { desde: casa.desdeMes, hasta } : null}
            tira={tira}
            onMeses={onMeses}
            onAnualidad={() => {}}
          />
          {reanuda ? <NotaReanudar id={idNota} nota={notaDelCobro({ tipo: 'casa', clave: casa.clave, tags: casa.tagsCubiertos.length }, reanuda.adeudoPrevio, hoy)} /> : exigeCuota && (
            <Typography id={idNota} role="note" variant="body2" sx={{ mt: 2, px: 2, py: 1.5, border: 1, borderColor: 'text.primary', borderRadius: 1 }}>{NOTA_SIN_PAGOS}</Typography>
          )}
          <Box sx={{ mt: 1 }}>
            <Button variant="text" size="small" disabled={exigeCuota} aria-describedby={exigeCuota ? idNota : undefined} onClick={() => onMeses(0)} aria-label="Quitar la cuota de la casa del ticket">Quitar</Button>
          </Box>
        </>
      ) : (
        <Box sx={{ mt: 2 }}>
          {tira}
          <Typography variant="body2" sx={{ mt: 1 }}>
            {casa.pagadoHasta ? `Pagado hasta ${formatoMes(casa.pagadoHasta)}. ` : 'Sin pagos. '}
            No se cobra cuota en este ticket.
          </Typography>
          <Button variant="outlined" onClick={cobrarMeses} sx={{ mt: 2, minHeight: { xs: 44, md: 36 } }}>Cobrar meses de cuota</Button>
        </Box>
      )}

      <Box sx={{ borderTop: 1, borderColor: 'hairline', mt: 2, pt: 2 }}>
        <Typography id={idCubiertos} component="h3" sx={{ fontSize: 14, fontWeight: 700 }}>TAGs cubiertos ({casa.tagsCubiertos.length})</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {casa.tagsCubiertos.length > 0 ? 'Se pagan con la cuota de la casa; no llevan meses propios.' : 'Ningún TAG cubierto todavía. El TAG nuevo de este ticket será el primero.'}
        </Typography>
        {casa.tagsCubiertos.length > 0 && (
          <Box component="ul" aria-labelledby={idCubiertos} sx={{ m: 0, mt: 1, p: 0, listStyle: 'none' }}>
            {casa.tagsCubiertos.map((t) => {
              const propio = propios.has(t.tagId)
              const repone = t.tagId in reponiendo
              return (
                <Box component="li" key={t.tagId} sx={{ borderTop: 1, borderColor: 'hairline', py: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', minHeight: 40 }}>
                    <span style={MONO}>{t.numero}</span>
                    <Typography variant="body2" component="span" sx={{ flex: '1 1 auto', minWidth: 0 }}>
                      {vehiculoDe(t)}
                      {!propio && <Box component="span" sx={{ color: 'text.secondary' }}>{vehiculoDe(t) ? ' · ' : ''}de {t.titular}</Box>}
                    </Typography>
                    <CubiertoPorCasa />
                    {/* Las etiquetas quedan en columna aunque la fila no lleve Reponer (TAG de otro titular). Los de la casa que se
                        reactiva no se reponen en este ticket (spec 036). */}
                    {propios.size > 0 && !reanuda && (
                      <Box sx={{ width: 96, display: 'flex', justifyContent: 'flex-end' }}>
                        {propio && (
                          <Button variant="text" size="small" aria-pressed={repone} onClick={() => onReponer(t.tagId)} sx={{ minHeight: { xs: 44, md: 32 } }}>
                            {repone ? 'No reponer' : 'Reponer'}
                          </Button>
                        )}
                      </Box>
                    )}
                  </Box>
                  {repone && <Box sx={{ mt: 1, mb: 1, maxWidth: { md: 360 } }}>{campoReposicion(t.tagId, t.numero)}</Box>}
                </Box>
              )
            })}
          </Box>
        )}
      </Box>
    </Box>
  )
}

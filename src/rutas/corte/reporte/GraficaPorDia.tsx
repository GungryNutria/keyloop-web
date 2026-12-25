import { useId, useLayoutEffect, useRef } from 'react'
import { Rayado, RELLENO, type ClaveDeRelleno } from '../../../componentes/graficas/rellenos'
import { formatoDecimas, formatoMoneda, formatoPorcentaje } from '../../../lib/formato'
import { centroDelDia, columnasPorDia } from '../../../lib/graficas'
import { colores } from '../../../tema/tokens'
import { Desplazable } from './piezas'
import { diasDelMes } from './textos'

export interface DiaDeGrafica {
  dia: number
  totalCentavos: number
  porcentajeDecimas: number | null
  /** De abajo hacia arriba; su suma es el total. `gasto` es la columna de una sola pieza. */
  segmentos: { clave: ClaveDeRelleno | 'gasto'; centavos: number }[]
}

const RENGLON = 17
const LETRA = 12
const LETRA_PCT = 11.5

// `montos` (recaudación): el total girado sobre la columna y el % del mes bajo el día. `porcentajes` (gasto): solo el % girado; el monto
// va en la tabla de al lado.
const FORMAS = {
  montos: { ancho: 1040, alto: 360, izquierda: 64, arriba: 84, renglones: 2, minWidth: 1040, maxWidth: 1240 },
  porcentajes: { ancho: 620, alto: 380, izquierda: 0, arriba: 58, renglones: 1, minWidth: 600, maxWidth: undefined },
} as const

/**
 * Columnas por día del mes (spec 037, R-1 y R-4). El eje lleva todos los días; los posteriores al del reporte van apagados y sin cifra, y
 * el del reporte, con fondo y en negritas. Donde no cabe se desplaza dentro de su región, y abre con el día del reporte a la vista.
 */
export function GraficaPorDia({ nombre, resumen, dias, fecha, forma }: {
  /** Nombre de la región que se desplaza. */
  nombre: string
  /** Los mismos datos en texto, para quien no ve la gráfica. */
  resumen: string
  dias: readonly DiaDeGrafica[]
  fecha: string
  forma: keyof typeof FORMAS
}) {
  const region = useRef<HTMLDivElement>(null)
  const idRayas = `rayas-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const { ancho, alto, izquierda, arriba, renglones, minWidth, maxWidth } = FORMAS[forma]
  const hoy = Number(fecha.slice(8, 10))
  const n = diasDelMes(fecha)
  const base = alto - renglones * RENGLON - 4
  const g = columnasPorDia(dias, { ancho, base, izquierda, arriba, diasDelMes: n })
  const yDia = base + RENGLON - 1
  const yPct = yDia + RENGLON
  const negritas = (si: boolean) => (si ? 700 : undefined)

  useLayoutEffect(() => {
    const r = region.current
    if (r) r.scrollLeft = (r.scrollWidth * (izquierda + g.paso * hoy)) / ancho - r.clientWidth + 24
  }, [ancho, g.paso, hoy, izquierda])

  return (
    <Desplazable nombre={nombre} ref={region}>
      <svg role="img" aria-label={resumen} width="100%" viewBox={`0 0 ${ancho} ${alto}`} fontSize={LETRA} fill={colores.ink} style={{ display: 'block', minWidth, maxWidth }}>
        <defs><Rayado id={idRayas} /></defs>
        <rect x={centroDelDia(hoy, izquierda, g.paso) - g.paso / 2} y="0" width={g.paso} height={alto} fill={colores.railText} />
        {forma === 'montos' && (
          <>
            <text x="0" y={yDia} fill={colores.inkMuted}>Día</text>
            <text x="0" y={yPct} fontSize={LETRA_PCT} fill={colores.inkMuted}>% del mes</text>
          </>
        )}
        {Array.from({ length: n }, (_, i) => i + 1).map((d) => (
          <text key={d} x={centroDelDia(d, izquierda, g.paso)} y={yDia} textAnchor="middle" fontWeight={negritas(d === hoy)} fill={d > dias.length ? colores.inkMuted : undefined}>{d}</text>
        ))}
        {dias.map((d, i) => {
          const c = g.dias[i]!
          const x = c.cx - g.anchoBarra / 2
          const conValor = d.totalCentavos > 0
          const etiqueta = forma === 'montos' ? formatoMoneda(d.totalCentavos) : conValor ? formatoPorcentaje(d.porcentajeDecimas) : ''
          const tx = c.cx + LETRA * 0.36
          const ty = c.tope - LETRA * 0.45
          return (
            <g key={d.dia}>
              {forma === 'montos' && d.porcentajeDecimas !== null && (
                <text x={c.cx} y={yPct} fontSize={LETRA_PCT} textAnchor="middle" fontWeight={negritas(d.dia === hoy)}>{formatoDecimas(d.porcentajeDecimas)}</text>
              )}
              {/* La línea blanca separa los segmentos sin depender del color. */}
              {c.segmentos.map((s) => (
                <rect key={s.clave} x={x} y={s.y} width={g.anchoBarra} height={s.alto} stroke={colores.surface} fill={s.clave === 'transferencia' ? `url(#${idRayas})` : s.clave === 'gasto' ? colores.primary : RELLENO[s.clave]} />
              ))}
              {conValor && <rect x={x} y={c.tope} width={g.anchoBarra} height={base - c.tope} fill="none" stroke={colores.inkMuted} strokeWidth="0.6" />}
              {etiqueta && <text x={tx} y={ty} transform={`rotate(-90 ${tx} ${ty})`} fontWeight={negritas(conValor)} fill={conValor ? undefined : colores.inkMuted}>{etiqueta}</text>}
            </g>
          )
        })}
        <line x1={izquierda} x2={ancho} y1={base} y2={base} stroke={colores.inkMuted} />
      </svg>
    </Desplazable>
  )
}

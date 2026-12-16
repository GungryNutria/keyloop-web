import Box from '@mui/material/Box'
import { useId } from 'react'
import { formatoMoneda } from '../../lib/formato'
import { columnas } from '../../lib/graficas'
import { colores } from '../../tema/tokens'

export interface GrupoDeColumnas {
  /** Mes ("dic 2026"). */
  etiqueta: string
  xCentavos: number
  /** `null` = aún no empieza: sin barra y con "—" sobre la base. */
  yCentavos: number | null
  zCentavos: number
  estimadoCentavos: number
}

// Mismos colores que el PDF de la proyección (spec 014, B2). Z va rayado: nunca solo color.
const SERIES = [
  { nombre: 'Teórico (X)', color: colores.hairline },
  { nombre: 'Cobrado (Y)', color: colores.rail },
  { nombre: 'Pendiente (Z)', color: colores.railBlockBorder, rayado: true },
  { nombre: 'Estimado', color: colores.primary },
] as const

const ANCHO = 520
const ALTO = 220
const POR_GRUPO = SERIES.length + 1

const valores = (g: GrupoDeColumnas) => [g.xCentavos, g.yCentavos, g.zCentavos, g.estimadoCentavos]

/**
 * Columnas agrupadas por mes (spec 014, B2): X, Y, Z y estimado de cada mes, sobre la geometría de `columnas()` con una barra
 * nula de separación entre meses. Sin eje Y ni etiquetas de valor: los montos están en la tabla de al lado.
 */
export function ColumnasAgrupadas({ grupos }: { grupos: readonly GrupoDeColumnas[] }) {
  const id = useId()
  const idRayas = `rayas-z-${id.replace(/[^a-zA-Z0-9]/g, '')}`
  const barras = grupos.flatMap((g, i) => [...valores(g), ...(i < grupos.length - 1 ? [null] : [])].map((v) => ({ valorCentavos: v })))
  const geo = columnas(barras, ANCHO, ALTO)
  const nombre = `Por mes, teórico, cobrado, pendiente y estimado: ${grupos
    .map((g) => `${g.etiqueta}: X ${formatoMoneda(g.xCentavos)}, Y ${g.yCentavos === null ? 'sin dato' : formatoMoneda(g.yCentavos)}, Z ${formatoMoneda(g.zCentavos)}, estimado ${formatoMoneda(g.estimadoCentavos)}`)
    .join('; ')}`

  return (
    <Box component="figure" sx={{ m: 0, minWidth: 0 }}>
      <Box aria-hidden="true" sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 4, rowGap: 1, fontSize: 14, mb: 1.5 }}>
        {SERIES.map((s) => (
          <Box key={s.nombre} component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.5 }}>
            <Box
              component="span"
              sx={{
                width: 11, height: 11, outline: `1px solid ${colores.inkMuted}`, outlineOffset: -1,
                background: 'rayado' in s ? `repeating-linear-gradient(45deg, ${s.color} 0 3px, #fff 3px 4px)` : s.color,
              }}
            />
            {s.nombre}
          </Box>
        ))}
      </Box>
      <svg role="img" aria-label={nombre} width="100%" viewBox={`0 0 ${ANCHO} ${ALTO}`} style={{ maxWidth: ANCHO, display: 'block' }}>
        <defs>
          <pattern id={idRayas} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill={colores.railBlockBorder} />
            <line x1="0" y1="0" x2="0" y2="6" stroke="#fff" strokeWidth="1.5" />
          </pattern>
        </defs>
        <line x1="8" y1={geo.base} x2={ANCHO - 8} y2={geo.base} stroke={colores.inkMuted} />
        {geo.barras.map((b, i) => {
          const serie = SERIES[i % POR_GRUPO]
          const grupo = grupos[Math.floor(i / POR_GRUPO)]
          if (!serie || !grupo) return null
          const sinY = i % POR_GRUPO === 1 && grupo.yCentavos === null
          return (
            <g key={i}>
              {b.rect && (
                <rect x={b.rect.x} y={b.rect.y} width={b.rect.ancho} height={b.rect.alto} fill={'rayado' in serie ? `url(#${idRayas})` : serie.color} stroke={colores.inkMuted} strokeWidth="0.75" />
              )}
              {sinY && <text x={b.cx} y={geo.base - 6} textAnchor="middle" fontSize="12" fill={colores.inkMuted}>—</text>}
            </g>
          )
        })}
        {grupos.map((g, k) => {
          // El mes va centrado bajo su grupo: entre la 2.ª y la 3.ª barra.
          const cx = (geo.barras[k * POR_GRUPO + 1]!.cx + geo.barras[k * POR_GRUPO + 2]!.cx) / 2
          return <text key={g.etiqueta} x={cx} y={geo.base + 18} textAnchor="middle" fontSize="12" fill={colores.ink}>{g.etiqueta}</text>
        })}
      </svg>
      <Box component="figcaption" sx={{ fontSize: 14, color: 'text.secondary', mt: 1 }}>Los montos están en la tabla. El rango del estimado está en la tabla y en el resumen.</Box>
    </Box>
  )
}

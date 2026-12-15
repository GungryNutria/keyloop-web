import Box from '@mui/material/Box'
import { formatoPorcentaje } from '../../lib/formato'
import { columnas } from '../../lib/graficas'
import { colores } from '../../tema/tokens'

export interface BarraDeColumnas {
  /** Mes abreviado ("oct"). */
  etiqueta: string
  /** `null` = sin datos: sin barra y con la etiqueta atenuada. */
  valorCentavos: number | null
  porcentajeDecimas: number | null
}

const ALTO = 220

/**
 * Gasto por mes (B5, UX-D10): el % encima de cada barra y sin eje Y; los montos están en la tabla de al lado, así que el dinero
 * no se abrevia (H-8). `role="img"` con el % de cada mes en su nombre.
 */
export function Columnas({ barras, ancho = 520, pie }: { barras: readonly BarraDeColumnas[]; ancho?: number; pie: string }) {
  const g = columnas(barras, ancho, ALTO)
  const conDatos = barras.filter((b) => b.valorCentavos)
  const nombre = `Gasto por mes, porcentaje del total del año: ${conDatos.map((b) => `${b.etiqueta} ${formatoPorcentaje(b.porcentajeDecimas)}`).join('; ') || 'sin gasto'}`
  return (
    <Box component="figure" sx={{ m: 0, minWidth: 0 }}>
      <svg role="img" aria-label={nombre} width="100%" viewBox={`0 0 ${ancho} ${ALTO}`} style={{ maxWidth: ancho, display: 'block' }}>
        <line x1="8" y1={g.base} x2={ancho - 8} y2={g.base} stroke={colores.inkMuted} />
        {barras.map((b, i) => {
          const d = g.barras[i]!
          return (
            <g key={b.etiqueta}>
              <text x={d.cx} y={g.base + 18} textAnchor="middle" fontSize="12" fill={b.valorCentavos === null ? colores.inkMuted : colores.ink}>{b.etiqueta}</text>
              {d.rect && (
                <>
                  <rect x={d.rect.x} y={d.rect.y} width={d.rect.ancho} height={d.rect.alto} fill={colores.primary} />
                  <text x={d.cx} y={d.rect.y - 6} textAnchor="middle" fontSize="12" fontWeight="600" fill={colores.ink}>{formatoPorcentaje(b.porcentajeDecimas)}</text>
                </>
              )}
            </g>
          )
        })}
      </svg>
      <Box component="figcaption" sx={{ fontSize: 14, color: 'text.secondary', mt: 1 }}>{pie}</Box>
    </Box>
  )
}

import Box from '@mui/material/Box'
import { useId } from 'react'
import { formatoMoneda, formatoPorcentaje } from '../../lib/formato'
import { sectores } from '../../lib/graficas'
import { colores, fuentes } from '../../tema/tokens'

export interface SegmentoDePastel {
  clave: 'efectivo' | 'tarjeta' | 'transferencia' | 'en_linea' | 'sin_metodo'
  etiqueta: string
  centavos: number
  porcentajeDecimas: number | null
}

// UX-D13: legibles en gris. La transferencia lleva rayado a 45°: nunca solo color. "Sin método asignado" (spec 014) va en blanco
// con contorno, como en el PDF. "En línea" (spec 020 F2) va en el azul primario hasta que la T-7 cierre su diseño en el panel.
const RELLENO = { efectivo: colores.rail, tarjeta: colores.railBlockBorder, transferencia: colores.hairline, en_linea: colores.primary, sin_metodo: colores.surface } as const
const MUESTRA = {
  efectivo: colores.rail,
  tarjeta: colores.railBlockBorder,
  transferencia: `repeating-linear-gradient(45deg, ${colores.hairline} 0 3px, ${colores.inkMuted} 3px 4px)`,
  en_linea: colores.primary,
  sin_metodo: colores.surface,
} as const

const R = 64
const LADO = 2 * R + 8
const C = LADO / 2
const MONO = { fontFamily: fuentes.mono, fontVariantNumeric: 'tabular-nums' } as const
const OCULTO = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const

/**
 * Forma de pago de un periodo (B2, UX-D11): el gran total arriba (la suma de los segmentos, AC-2), el pastel y la leyenda,
 * que es una tabla visible con monto y % (D-1). El SVG lleva `role="img"` con los mismos datos en su nombre.
 * `nombre` (spec 014) nombra el SVG y la tabla; por omisión, `Forma de pago <titulo>` (012). `textoVacio` va en el pastel sin total.
 */
export function Pastel({ titulo, periodo, segmentos, totalCentavos, nombre: nombrePropio, textoVacio = 'Sin cobros' }: {
  titulo: string
  periodo: string
  segmentos: readonly SegmentoDePastel[]
  totalCentavos: number
  nombre?: string
  textoVacio?: string
}) {
  const id = useId()
  const idTitulo = `${id}-titulo`
  // El id del patrón va en `url(#…)`: sin los caracteres que `useId` agrega.
  const idRayas = `rayas-${id.replace(/[^a-zA-Z0-9]/g, '')}`
  const base = nombrePropio ?? `Forma de pago ${titulo}`
  const nombre = `${base}: total ${formatoMoneda(totalCentavos)}; ${segmentos.map((s) => `${s.etiqueta} ${formatoMoneda(s.centavos)}, ${formatoPorcentaje(s.porcentajeDecimas)}`).join('; ')}`
  const relleno = (clave: SegmentoDePastel['clave']) => (clave === 'transferencia' ? `url(#${idRayas})` : RELLENO[clave])
  // El sector blanco se separa con su contorno; los demás, con la línea blanca de 2 px.
  const borde = (clave: SegmentoDePastel['clave']) => (clave === 'sin_metodo' ? colores.inkMuted : '#fff')
  const grosor = (clave: SegmentoDePastel['clave']) => (clave === 'sin_metodo' ? 1 : 2)

  return (
    <Box component="figure" aria-labelledby={idTitulo} sx={{ m: 0, p: 3, border: 1, borderColor: 'hairline', borderRadius: 1.5, display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0 }}>
      <Box id={idTitulo} sx={{ textAlign: 'center' }}>
        <Box sx={{ fontSize: 13, fontWeight: 600, color: 'text.secondary' }}>{titulo} · {periodo}</Box>
        <Box sx={{ ...MONO, fontSize: 22, fontWeight: 600 }}>{formatoMoneda(totalCentavos)}</Box>
      </Box>
      <svg role="img" aria-label={nombre} width={LADO} height={LADO} viewBox={`0 0 ${LADO} ${LADO}`} style={{ margin: '8px 0' }}>
        <defs>
          <pattern id={idRayas} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill={colores.hairline} />
            <line x1="0" y1="0" x2="0" y2="6" stroke={colores.inkMuted} strokeWidth="1.5" />
          </pattern>
        </defs>
        {totalCentavos === 0 ? (
          <>
            <circle cx={C} cy={C} r={R} fill="#ECECEC" stroke={colores.inkMuted} />
            <text x={C} y={C + 5} textAnchor="middle" fontSize="13" fill={colores.inkMuted}>{textoVacio}</text>
          </>
        ) : (
          <>
            {sectores(segmentos, C, C, R).map((s) =>
              s.circulo
                ? <circle key={s.clave} cx={C} cy={C} r={R} fill={relleno(s.clave)} stroke={borde(s.clave)} strokeWidth={grosor(s.clave)} />
                : <path key={s.clave} d={s.d} fill={relleno(s.clave)} stroke={borde(s.clave)} strokeWidth={grosor(s.clave)} />,
            )}
            <circle cx={C} cy={C} r={R} fill="none" stroke={colores.inkMuted} />
          </>
        )}
      </svg>
      {/* `overflowWrap: normal`: el tema parte palabras en cualquier punto bajo md y a 360 salía "Transferenci / a". */}
      <Box component="table" sx={{ width: 1, borderCollapse: 'collapse', fontSize: 14, '& th, & td': { py: 1, px: 1, borderBottom: 1, borderColor: 'hairline', overflowWrap: 'normal' }, '& th': { fontSize: 13, fontWeight: 600, textAlign: 'left' } }}>
        <Box component="caption" sx={OCULTO}>{base}</Box>
        <thead>
          <tr><th scope="col">Método</th><Box component="th" scope="col" sx={{ textAlign: 'right !important' }}>Monto</Box><Box component="th" scope="col" sx={{ textAlign: 'right !important' }}>%</Box></tr>
        </thead>
        <tbody>
          {segmentos.map((s) => (
            <tr key={s.clave}>
              <td>
                <Box component="span" aria-hidden="true" sx={{ display: 'inline-block', width: 11, height: 11, mr: 1, verticalAlign: '-1px', background: MUESTRA[s.clave], outline: `1px solid ${colores.inkMuted}`, outlineOffset: -1 }} />
                {s.etiqueta}
              </td>
              <Box component="td" sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap' }}>{formatoMoneda(s.centavos)}</Box>
              <Box component="td" sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap' }}>{formatoPorcentaje(s.porcentajeDecimas)}</Box>
            </tr>
          ))}
          <Box component="tr" sx={{ fontWeight: 700, '& td': { borderTop: 2, borderTopColor: 'text.primary', borderBottom: 0 } }}>
            <td>Total</td>
            <Box component="td" sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap' }}>{formatoMoneda(totalCentavos)}</Box>
            {/* UX-D16: el Total dice siempre 100.0 %, aunque los % redondeados de sus filas sumen 99.9 o 100.1. */}
            <Box component="td" sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap' }}>{formatoPorcentaje(totalCentavos === 0 ? null : 1000)}</Box>
          </Box>
        </tbody>
      </Box>
    </Box>
  )
}

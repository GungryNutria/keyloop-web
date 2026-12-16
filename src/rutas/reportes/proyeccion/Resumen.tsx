import Box from '@mui/material/Box'
import { forwardRef } from 'react'
import { formatoMoneda, formatoPorcentaje } from '../../../lib/formato'
import { MONO } from '../../corte/reporte/piezas'
import { etiquetaDeTarjeta, type MesDelResumen } from '../textosProyeccion'
import { Bloque, Medidor } from './piezas'

function Tarjeta({ m, i }: { m: MesDelResumen; i: number }) {
  const id = `resumen-mes-${i}`
  const fila = (etiqueta: string, valor: number | null, nota?: string) => (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
      <Box component="dt">{etiqueta}{nota && <Box component="span" sx={{ fontSize: 12, color: 'text.secondary' }}> {nota}</Box>}</Box>
      <Box component="dd" sx={{ ...MONO, m: 0, textAlign: 'right', whiteSpace: 'nowrap' }}>{valor === null ? '—' : formatoMoneda(valor)}</Box>
    </Box>
  )
  return (
    <Box component="section" aria-labelledby={id} sx={{ p: 3, border: 1, borderColor: 'hairline', borderRadius: 1.5, minWidth: 0 }}>
      <Box id={id} sx={{ fontSize: 13, fontWeight: 600, color: 'text.secondary', mb: 2 }}>{etiquetaDeTarjeta(m.mes, i)}</Box>
      <Box sx={{ fontSize: 14, color: 'text.secondary' }}>Estimado</Box>
      <Box sx={{ ...MONO, fontSize: 24, fontWeight: 700 }}>{formatoMoneda(m.estimadoCentavos)}</Box>
      <Box sx={{ fontSize: 13, color: 'text.secondary', mb: 1.5 }}>entre {formatoMoneda(m.rangoMinCentavos)} y {formatoMoneda(m.rangoMaxCentavos)}</Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Box component="span" sx={{ fontWeight: 700, fontSize: 14 }}>Confianza {m.etiqueta}</Box>
        <Box component="span" sx={MONO}>{formatoPorcentaje(m.confianzaDecimas)}</Box>
        <Medidor decimas={m.confianzaDecimas} />
      </Box>
      <Box component="dl" sx={{ m: 0, display: 'grid', gap: 1, fontSize: 14 }}>
        {fila('Teórico (X)', m.xCentavos)}
        {fila('Cobrado (Y)', m.yCentavos, m.yCentavos === null ? '(aún no empieza)' : undefined)}
        {fila('Pendiente (Z)', m.zCentavos)}
      </Box>
      {m.yCentavos !== null && m.yCentavos > m.xCentavos && (
        <Box sx={{ fontSize: 13, color: 'text.secondary', mt: 2 }}>Lo cobrado ya supera lo teórico por adelantos o anualidades.</Box>
      )}
    </Box>
  )
}

/** B1 · Resumen: una tarjeta por mes (M, M+1, M+2). El h2 recibe el foco al terminar la corrida. */
export const Resumen = forwardRef<HTMLHeadingElement, { meses: readonly MesDelResumen[] }>(function Resumen({ meses }, ref) {
  return (
    <Bloque ref={ref} titulo="Resumen" id="proyeccion-resumen">
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: 3 }}>
        {meses.map((m, i) => <Tarjeta key={m.mes} m={m} i={i} />)}
      </Box>
    </Bloque>
  )
})

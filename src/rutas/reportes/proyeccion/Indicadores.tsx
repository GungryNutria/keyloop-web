import Box from '@mui/material/Box'
import type { ReactNode } from 'react'
import { ColumnasAgrupadas } from '../../../componentes/graficas/ColumnasAgrupadas'
import { formatoMes, formatoMoneda, formatoPorcentaje } from '../../../lib/formato'
import { Desplazable, NUM, Nota, TABLA } from '../../corte/reporte/piezas'
import type { MesDelResumen, PrivadaProyectada, Proyeccion } from '../textosProyeccion'
import { Bloque } from './piezas'

// Las etiquetas de fila son las de la API (`INDICADORES` del PDF).
const FILAS: [string, (m: MesDelResumen) => ReactNode][] = [
  ['Recaudación teórica (X)', (m) => formatoMoneda(m.xCentavos)],
  ['Cobrado en caja (Y)', (m) => (m.yCentavos === null ? '—' : formatoMoneda(m.yCentavos))],
  ['Pendiente teórico (Z)', (m) => formatoMoneda(m.zCentavos)],
  ['Probable de lo pendiente', (m) => formatoMoneda(m.probableCentavos)],
  ['Estimado (Y + probable)', (m) => formatoMoneda(m.estimadoCentavos)],
  ['Rango del estimado', (m) => <>{formatoMoneda(m.rangoMinCentavos)}<br />a {formatoMoneda(m.rangoMaxCentavos)}</>],
  ['Confianza', (m) => `${formatoPorcentaje(m.confianzaDecimas)} (${m.etiqueta})`],
]

/** B2 · Indicadores por mes: tabla (indicadores en filas, meses en columnas) y columnas agrupadas; abajo de la tabla bajo md. */
export function Indicadores({ meses }: { meses: readonly MesDelResumen[] }) {
  return (
    <Bloque titulo="Indicadores por mes" id="proyeccion-indicadores">
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'auto minmax(260px, 1fr)' }, gap: { xs: 4, md: 6 }, alignItems: 'start' }}>
        <Box sx={{ minWidth: 0 }}>
          <Desplazable nombre="Indicadores por mes">
            <Box component="table" aria-labelledby="proyeccion-indicadores" sx={{ ...TABLA, width: 'auto', minWidth: { xs: 560, md: 0 } }}>
              <thead>
                <tr>
                  <th scope="col" style={{ textAlign: 'left' }}>Indicador</th>
                  {meses.map((m) => <Box component="th" scope="col" key={m.mes} sx={{ textAlign: 'right', pl: '24px !important' }}>{formatoMes(m.mes)}</Box>)}
                </tr>
              </thead>
              <tbody>
                {FILAS.map(([nombre, valor]) => {
                  const estimado = nombre.startsWith('Estimado')
                  return (
                    <Box component="tr" key={nombre} sx={estimado ? { fontWeight: 700, bgcolor: 'background.default' } : undefined}>
                      <th scope="row">{nombre}</th>
                      {meses.map((m) => <Box component="td" key={m.mes} sx={{ ...NUM, pl: '24px !important' }}>{valor(m)}</Box>)}
                    </Box>
                  )
                })}
              </tbody>
            </Box>
          </Desplazable>
          <Nota>Y solo existe en el mes en curso (—). Z no es X menos Y: es lo que falta cobrar a quienes aún no pagan este periodo.</Nota>
        </Box>
        <ColumnasAgrupadas grupos={meses.map((m) => ({ etiqueta: formatoMes(m.mes), xCentavos: m.xCentavos, yCentavos: m.yCentavos, zCentavos: m.zCentavos, estimadoCentavos: m.estimadoCentavos }))} />
      </Box>
    </Bloque>
  )
}

/** B1b · Solo "Todas": el mes en curso por privada más el total (la misma tabla que la P3 del PDF). */
export function PorPrivada({ proyeccion }: { proyeccion: Proyeccion }) {
  const total = proyeccion.total?.[0]
  const mes = proyeccion.privadas[0]?.meses[0]?.mes
  if (!total || !mes) return null
  const fila = (nombre: string, m: Pick<PrivadaProyectada['meses'][number], 'xCentavos' | 'yCentavos' | 'zCentavos' | 'estimadoCentavos' | 'confianzaDecimas'>, esTotal = false) => (
    <Box component="tr" key={nombre} sx={esTotal ? { fontWeight: 700, '&& > th, && > td': { borderTop: 2, borderTopColor: 'text.primary' } } : undefined}>
      <th scope="row">{nombre}</th>
      <Box component="td" sx={NUM}>{formatoMoneda(m.xCentavos)}</Box>
      <Box component="td" sx={NUM}>{m.yCentavos === null ? '—' : formatoMoneda(m.yCentavos)}</Box>
      <Box component="td" sx={NUM}>{formatoMoneda(m.zCentavos)}</Box>
      <Box component="td" sx={NUM}>{formatoMoneda(m.estimadoCentavos)}</Box>
      <Box component="td" sx={NUM}>{formatoPorcentaje(m.confianzaDecimas)}</Box>
    </Box>
  )
  const titulo = `${formatoMes(mes)} por privada`
  return (
    <Bloque titulo={titulo} id="proyeccion-por-privada">
      <Desplazable nombre={titulo}>
        <Box component="table" aria-labelledby="proyeccion-por-privada" sx={{ ...TABLA, minWidth: 560 }}>
          <thead>
            <tr>
              <th scope="col" style={{ textAlign: 'left' }}>Privada</th>
              {['Teórico (X)', 'Cobrado (Y)', 'Pendiente (Z)', 'Estimado', 'Confianza'].map((c) => <Box component="th" scope="col" key={c} sx={{ textAlign: 'right' }}>{c}</Box>)}
            </tr>
          </thead>
          <tbody>
            {proyeccion.privadas.map((p) => fila(p.nombre, p.meses[0]!))}
            {fila('Total', total, true)}
          </tbody>
        </Box>
      </Desplazable>
      <Nota>La confianza del total se pondera por lo teórico (X) de cada privada. La matriz por TAG solo se ve al proyectar una privada.</Nota>
    </Bloque>
  )
}

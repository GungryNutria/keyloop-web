import Box from '@mui/material/Box'
import { Pastel } from '../../../componentes/graficas/Pastel'
import { Panel } from '../../../componentes/Panel'
import { NOTA_REDONDEO, Nota } from './piezas'
import { etiquetasDePeriodo, METODO, type Periodo, type Reporte } from './textos'

const PERIODOS: readonly Periodo[] = ['dia', 'mtd', 'ytd']

/** B2 · Forma de pago (R-2, R-3, UX-D11): tres pasteles DÍA | MTD | YTD (MTD al centro), cada uno con su gran total encima. */
export function FormaDePago({ reporte }: { reporte: Reporte }) {
  const etiquetas = etiquetasDePeriodo(reporte.fecha)
  return (
    <Panel titulo="Forma de pago">
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 4 }}>
        {PERIODOS.map((p) => {
          const fp = reporte.formaDePago[p]
          return (
            <Pastel
              key={p}
              titulo={etiquetas[p].nombre}
              periodo={etiquetas[p].periodo}
              totalCentavos={fp.granTotalCentavos}
              segmentos={fp.segmentos.map((s) => ({ clave: s.metodo, etiqueta: METODO[s.metodo], centavos: s.centavos, porcentajeDecimas: s.porcentajeDecimas }))}
            />
          )
        })}
      </Box>
      <Nota>{NOTA_REDONDEO}</Nota>
    </Panel>
  )
}

import Box from '@mui/material/Box'
import { Fragment, useId } from 'react'
import { MarcaEnLinea } from '../../../componentes/MarcaEnLinea'
import { Panel } from '../../../componentes/Panel'
import { formatoMoneda } from '../../../lib/formato'
import { Desplazable, NUM, Nota, TABLA, TOTAL } from './piezas'
import { etiquetasDePeriodo, METODO, montoNegativo, NOTA_IVA, notaDeResultados, type Periodo, type Reporte } from './textos'

const PERIODOS: readonly Periodo[] = ['dia', 'mtd', 'ytd']
// Neto cierra cada grupo con una línea a su derecha (separa DÍA | MTD | YTD).
const SEPARADOR = { borderRight: 1, borderRightColor: 'hairline' } as const
/**
 * El desglose de «− Devoluciones» bajo el neto: el método puede partirse en su propia línea («Transferencia» / «−$900.00») para que la
 * celda no ensanche su columna; a 1366 la tabla cabe entera, sin desplazarse (seguimiento de la T-0 019).
 */
const DESGLOSE = { display: 'block', fontSize: 11, color: 'text.secondary', whiteSpace: 'normal' } as const

/**
 * Renglón bajo «Total» que no se suma: «—» en Ingresos y Gastos y el monto en Neto, como en el PDF. `centavos`: el de cada periodo.
 */
function Informativo({ titulo, centavos }: { titulo: string; centavos: (p: Periodo) => number | undefined }) {
  return (
    <Box component="tr" sx={{ color: 'text.secondary', fontStyle: 'italic', '& > *': { borderTop: '1px dashed', borderTopColor: 'hairline' } }}>
      <th scope="row" style={{ fontWeight: 400 }}>
        {titulo}
        <Box component="span" sx={{ display: 'block', fontSize: 12 }}>informativo · fuera del total</Box>
      </th>
      {PERIODOS.map((p, i) => (
        <Fragment key={p}>
          <Box component="td" sx={NUM}>—</Box>
          <Box component="td" sx={NUM}>—</Box>
          <Box component="td" sx={{ ...NUM, ...(i < 2 ? SEPARADOR : {}) }}>{formatoMoneda(centavos(p) ?? 0)}</Box>
        </Fragment>
      ))}
    </Box>
  )
}

/**
 * B1 · Resultados (UX-D9, D-10): una sola rejilla que junta al pintar las 3 `TablaConTotales` de la API. Cada periodo lleva su
 * fila Total y su columna Neto; nunca hay un total entre periodos. Los gastos son siempre en efectivo: "—" en los demás métodos.
 */
export function Resultados({ reporte }: { reporte: Reporte }) {
  const idTitulo = useId()
  const etiquetas = etiquetasDePeriodo(reporte.fecha)
  const fila = (p: Periodo, m: Reporte['metodos'][number]) => reporte.resultados[p].filas.find((f) => f.etiqueta === m)
  // Spec 019 (frame 25): la API manda la fila en los 3 periodos solo si hubo reembolsos en el año; sin ella la tabla queda igual. T-0 019
  // (frame 08): «En línea» (devoluciones a la tarjeta) va con efectivo y transferencia, en los mismos 3 periodos.
  const conReembolsos = PERIODOS.some((p) => !!reporte.resultados[p].reembolsos)
  // Spec 025: la API manda `cargoServicio` solo si hubo pagos SPEI en el año.
  const conCargo = PERIODOS.some((p) => !!reporte.resultados[p].cargoServicio)

  // Spec 044: la API lo manda en los 3 periodos solo si hubo en el año.
  const conIva = PERIODOS.some((p) => !!reporte.resultados[p].ivaIncluido)

  return (
    <Panel titulo="Resultados: ingresos, gastos y neto" idTitulo={idTitulo}>
      <Desplazable nombre="Resultados">
        <Box component="table" aria-labelledby={idTitulo} sx={{ ...TABLA, minWidth: 900, '& th, & td': { ...TABLA['& th, & td'], px: 1 } }}>
          <colgroup><col /></colgroup>
          {PERIODOS.map((p) => <colgroup key={p} span={3} />)}
          <thead>
            <tr>
              <th rowSpan={2} scope="col" style={{ textAlign: 'left', whiteSpace: 'nowrap' }}>Método</th>
              {PERIODOS.map((p, i) => (
                <Box component="th" key={p} colSpan={3} scope="colgroup" sx={{ textAlign: 'center', ...(i < 2 ? SEPARADOR : {}) }}>
                  {etiquetas[p].nombre}
                  <Box component="span" sx={{ display: 'block', fontWeight: 400 }}>{etiquetas[p].periodo}</Box>
                </Box>
              ))}
            </tr>
            <tr>
              {PERIODOS.map((p, i) => (
                <Fragment key={p}>
                  <Box component="th" scope="col" sx={{ textAlign: 'right' }}>Ingresos</Box>
                  <Box component="th" scope="col" sx={{ textAlign: 'right' }}>Gastos</Box>
                  <Box component="th" scope="col" sx={{ textAlign: 'right', ...(i < 2 ? SEPARADOR : {}) }}>Neto</Box>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {reporte.metodos.map((m) => (
              // Spec 020 F2 (frame 11): «En línea» con su marca y fondo tenue, para no confundirlo con «Tarjeta» de la caja.
              <Box component="tr" key={m} sx={m === 'en_linea' ? { bgcolor: 'rgba(56,88,144,.06)' } : undefined}>
                <th scope="row">{m === 'en_linea' ? <MarcaEnLinea /> : METODO[m]}</th>
                {PERIODOS.map((p, i) => {
                  const f = fila(p, m)
                  const [ingresos = 0, gastos = 0] = f?.valores ?? []
                  return (
                    <Fragment key={p}>
                      <Box component="td" sx={NUM}>{formatoMoneda(ingresos)}</Box>
                      <Box component="td" sx={NUM}>{m === 'efectivo' ? formatoMoneda(gastos) : '—'}</Box>
                      <Box component="td" sx={{ ...NUM, ...(i < 2 ? SEPARADOR : {}) }}>{formatoMoneda(f?.total ?? 0)}</Box>
                    </Fragment>
                  )
                })}
              </Box>
            ))}
            {conReembolsos && (
              <tr>
                <th scope="row">− Devoluciones</th>
                {PERIODOS.map((p, i) => {
                  const r = reporte.resultados[p].reembolsos
                  return (
                    <Fragment key={p}>
                      <Box component="td" sx={NUM}>—</Box>
                      <Box component="td" sx={NUM}>—</Box>
                      <Box component="td" sx={{ ...NUM, ...(i < 2 ? SEPARADOR : {}) }}>
                        {montoNegativo(r?.totalCentavos ?? 0)}
                        {r?.porMetodo.map((x) => (
                          <Box key={x.metodo} component="span" sx={DESGLOSE}>{METODO[x.metodo]} <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{montoNegativo(x.centavos)}</Box></Box>
                        ))}
                      </Box>
                    </Fragment>
                  )
                })}
              </tr>
            )}
            <Box component="tr" sx={TOTAL}>
              <th scope="row">Total</th>
              {PERIODOS.map((p, i) => {
                const t = reporte.resultados[p]
                return (
                  <Fragment key={p}>
                    <Box component="td" sx={NUM}>{formatoMoneda(t.totalesColumna[0] ?? 0)}</Box>
                    <Box component="td" sx={NUM}>{formatoMoneda(t.totalesColumna[1] ?? 0)}</Box>
                    <Box component="td" sx={{ ...NUM, ...(i < 2 ? SEPARADOR : {}) }}>{formatoMoneda(t.granTotal)}</Box>
                  </Fragment>
                )
              })}
            </Box>
            {conIva && <Informativo titulo="IVA incluido" centavos={(p) => reporte.resultados[p].ivaIncluido?.centavos} />}
            {/* Spec 025 (frame 20, ADR 0008 §3): lo cobra InnovAccess. */}
            {conCargo && <Informativo titulo="Cargo por servicio en línea" centavos={(p) => reporte.resultados[p].cargoServicio?.centavos} />}
          </tbody>
        </Box>
      </Desplazable>
      {conIva && <Nota>{NOTA_IVA}</Nota>}
      {conCargo && <Nota>El cargo por servicio en línea (por cada pago SPEI) lo cobra InnovAccess: no es ingreso de la privada, no entra al total ni al corte.</Nota>}
      <Nota>{notaDeResultados(conReembolsos, reporte.metodos.includes('en_linea'), PERIODOS.some((p) => reporte.resultados[p].reembolsos?.porMetodo.some((x) => x.metodo === 'en_linea')))}</Nota>
    </Panel>
  )
}

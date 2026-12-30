import Box from '@mui/material/Box'
import { useId, type ReactNode } from 'react'
import { MarcaEnLinea } from '../../../componentes/MarcaEnLinea'
import { Panel } from '../../../componentes/Panel'
import { formatoPorcentaje } from '../../../lib/formato'
import { useBajoSm } from '../../../lib/medidas'
import { Desplazable, MONO, Nota, NUM, TABLA, TOTAL } from '../../corte/reporte/piezas'
import { METODO, montoNegativo, notaDeCargo, type Metodo } from '../../corte/reporte/textos'
import { monto, notaDeIva, RAYA, type ReportePeriodo } from './textos'

const nombreDeMetodo = (m: Metodo): ReactNode => (m === 'en_linea' ? <MarcaEnLinea /> : METODO[m])
const DETALLE = { display: 'block', fontSize: 12, lineHeight: '16px', color: 'text.secondary', whiteSpace: 'normal' } as const
const INFORMATIVO = 'informativo · fuera del total'

export function PorFormaDePago({ r }: { r: ReportePeriodo }) {
  const angosto = useBajoSm()
  const idTitulo = useId()
  const { cargoServicio, ivaIncluido } = r.resultados
  return (
    <Panel titulo="Por forma de pago" idTitulo={idTitulo}>
      {angosto ? <Lista r={r} idTitulo={idTitulo} /> : <Tabla r={r} idTitulo={idTitulo} />}
      <Nota>Todos los gastos son en efectivo.</Nota>
      {ivaIncluido && <Nota>{notaDeIva(r.tipo)}</Nota>}
      {!!cargoServicio?.centavos && <Nota>{notaDeCargo(cargoServicio.centavos)}</Nota>}
    </Panel>
  )
}

const porcentaje = (r: ReportePeriodo, m: Metodo) => formatoPorcentaje(r.formaDePago.segmentos.find((s) => s.metodo === m)?.porcentajeDecimas ?? null)
const devueltoPorMetodo = (r: ReportePeriodo) => r.resultados.reembolsos?.porMetodo.filter((x) => x.centavos !== 0) ?? []

function Tabla({ r, idTitulo }: { r: ReportePeriodo; idTitulo: string }) {
  const { filas, reembolsos, ivaIncluido, totalesColumna: [cobrado = 0, gastos = 0], granTotal } = r.resultados
  const sinCifra = (n: number) => Array.from({ length: n }, (_, i) => <Box component="td" key={i} sx={NUM}>{RAYA}</Box>)
  return (
    <Desplazable nombre="Por forma de pago">
      <Box component="table" aria-labelledby={idTitulo} sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], px: 1 } }}>
        <thead>
          <tr>{['Método', 'Cobrado', '%', 'Gastos', 'Neto'].map((k, i) => <th key={k} scope="col" style={{ textAlign: i ? 'right' : 'left' }}>{k}</th>)}</tr>
        </thead>
        <tbody>
          {filas.map(({ etiqueta: m, valores: [ingresos = 0, gasto = 0], total }) => (
            <tr key={m}>
              <th scope="row">{nombreDeMetodo(m)}</th>
              <Box component="td" sx={NUM}>{monto(ingresos)}</Box>
              <Box component="td" sx={NUM}>{porcentaje(r, m)}</Box>
              <Box component="td" sx={NUM}>{m === 'efectivo' ? montoNegativo(gasto) : RAYA}</Box>
              <Box component="td" sx={NUM}>{monto(total)}</Box>
            </tr>
          ))}
          {reembolsos && (
            <tr>
              <th scope="row">− Devoluciones</th>
              {sinCifra(3)}
              <Box component="td" sx={NUM}>
                {montoNegativo(reembolsos.totalCentavos)}
                {devueltoPorMetodo(r).map((x) => (
                  <Box key={x.metodo} component="span" sx={DETALLE}>{METODO[x.metodo]} <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{montoNegativo(x.centavos)}</Box></Box>
                ))}
              </Box>
            </tr>
          )}
          <Box component="tr" sx={TOTAL}>
            <th scope="row">Total</th>
            <Box component="td" sx={NUM}>{monto(cobrado)}</Box>
            <Box component="td" sx={NUM}>{formatoPorcentaje(cobrado ? 1000 : null)}</Box>
            <Box component="td" sx={NUM}>{montoNegativo(gastos)}</Box>
            <Box component="td" sx={NUM}>{monto(granTotal)}</Box>
          </Box>
          {ivaIncluido && (
            <Box component="tr" sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
              <th scope="row">IVA incluido<Box component="span" sx={DETALLE}>{INFORMATIVO}</Box></th>
              {sinCifra(3)}
              <Box component="td" sx={NUM}>{monto(ivaIncluido.centavos)}</Box>
            </Box>
          )}
        </tbody>
      </Box>
    </Desplazable>
  )
}

function Lista({ r, idTitulo }: { r: ReportePeriodo; idTitulo: string }) {
  const { filas, reembolsos, ivaIncluido, totalesColumna: [cobrado = 0] } = r.resultados
  return (
    <Box component="ul" aria-labelledby={idTitulo} sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {filas.map(({ etiqueta: m, valores: [ingresos = 0, gasto = 0], total }) => (
        <Renglon key={m} nombre={nombreDeMetodo(m)} cifra={monto(ingresos)} detalle={[porcentaje(r, m), ...(gasto ? [`gastos ${montoNegativo(gasto)}`, `neto ${monto(total)}`] : [])].join(' · ')} />
      ))}
      <Renglon nombre="Total cobrado" cifra={monto(cobrado)} total />
      {reembolsos && <Renglon nombre="− Devoluciones" cifra={montoNegativo(reembolsos.totalCentavos)} detalle={devueltoPorMetodo(r).map((x) => `${METODO[x.metodo]} ${montoNegativo(x.centavos)}`).join(' · ')} />}
      {ivaIncluido && <Renglon nombre="IVA incluido" cifra={monto(ivaIncluido.centavos)} detalle={INFORMATIVO} />}
    </Box>
  )
}

function Renglon({ nombre, cifra, detalle, total }: { nombre: ReactNode; cifra: string; detalle?: string; total?: boolean }) {
  return (
    <Box component="li" sx={{ py: 2, borderBottom: 1, borderColor: 'hairline', ...(total ? { borderTop: 2, borderTopColor: 'text.primary', fontWeight: 700 } : {}) }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
        <span>{nombre}</span>
        <Box component="span" sx={{ ...MONO, fontSize: 15 }}>{cifra}</Box>
      </Box>
      {detalle && <Box sx={{ ...DETALLE, fontSize: 13 }}>{detalle}</Box>}
    </Box>
  )
}

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { Panel } from '../../../componentes/Panel'
import { ListaDeTarjetas, TarjetaDeLista } from '../../../componentes/Tarjetas'
import { formatoFecha, formatoMes, formatoMoneda, formatoMonedaConSigno } from '../../../lib/formato'
import { useBajoSm } from '../../../lib/medidas'
import { ChipNeutro, Desplazable, NUM, Nota, TABLA } from './piezas'
import { estadoDelAjuste, operacionDelAjuste, type AjusteDelReporte } from './textos'

const CHICO = { display: 'block', fontSize: 13, color: 'text.secondary' } as const
const DERECHA = { ...NUM, textAlign: 'right !important' } as const
const SIN_PARTIR = { whiteSpace: 'nowrap' } as const

function Cuando({ a, fecha }: { a: AjusteDelReporte; fecha: string }) {
  return (
    <>
      {formatoFecha(a.fechaAjuste)}, {a.horaAjuste}
      {a.fechaAjuste === fecha && <Box component="span" sx={CHICO}>Hecho este día</Box>}
    </>
  )
}

function Tabla({ ajustes, fecha, idTitulo }: { ajustes: AjusteDelReporte[]; fecha: string; idTitulo: string }) {
  return (
    <Desplazable nombre="Ajustes y cancelaciones">
      <Box component="table" aria-labelledby={idTitulo} sx={{ ...TABLA, minWidth: 960, '& th, & td': { ...TABLA['& th, & td'], textAlign: 'left' } }}>
        <thead>
          {/* En dos renglones, para que Motivo tenga lugar. */}
          <tr>
            <th scope="col">Operación</th>
            <th scope="col">Fecha de la <br />operación</th>
            <th scope="col">Fecha y hora <br />del ajuste</th>
            <Box component="th" scope="col" sx={{ textAlign: 'right !important' }}>Importe <br />anterior</Box>
            <Box component="th" scope="col" sx={{ textAlign: 'right !important' }}>Importe <br />nuevo</Box>
            <Box component="th" scope="col" sx={{ textAlign: 'right !important' }}>Diferencia</Box>
            <th scope="col" style={{ width: '36%', paddingLeft: 16 }}>Motivo</th>
          </tr>
        </thead>
        <tbody>
          {/* Sin id en el contrato: la lista no se reordena, así que basta la posición. */}
          {ajustes.map((a, i) => (
            <tr key={i}>
              <Box component="td" sx={SIN_PARTIR}><b>{operacionDelAjuste(a)}</b><Box component="span" sx={CHICO}>{estadoDelAjuste(a)}</Box></Box>
              <Box component="td" sx={SIN_PARTIR}>{formatoFecha(a.fechaOperacion)}</Box>
              <Box component="td" sx={SIN_PARTIR}><Cuando a={a} fecha={fecha} /></Box>
              <Box component="td" sx={DERECHA}>{formatoMoneda(a.anteriorCentavos)}</Box>
              <Box component="td" sx={DERECHA}>{formatoMoneda(a.nuevoCentavos)}</Box>
              <Box component="td" sx={DERECHA}>{formatoMonedaConSigno(a.diferenciaCentavos)}</Box>
              <td style={{ paddingLeft: 16, overflowWrap: 'anywhere' }}>{a.motivo || '—'}</td>
            </tr>
          ))}
        </tbody>
      </Box>
    </Desplazable>
  )
}

function Tarjetas({ ajustes, fecha }: { ajustes: AjusteDelReporte[]; fecha: string }) {
  return (
    <ListaDeTarjetas etiqueta="Ajustes y cancelaciones">
      {ajustes.map((a, i) => (
        <TarjetaDeLista
          key={i}
          titulo={operacionDelAjuste(a)}
          tituloEnTexto
          indicadores={<ChipNeutro>{estadoDelAjuste(a)}</ChipNeutro>}
          pares={[
            ['Fecha de la operación', formatoFecha(a.fechaOperacion)],
            ['Fecha del ajuste', <Cuando key="cuando" a={a} fecha={fecha} />],
            ['Importe anterior', formatoMoneda(a.anteriorCentavos), true],
            ['Importe nuevo', formatoMoneda(a.nuevoCentavos), true],
            ['Diferencia', formatoMonedaConSigno(a.diferenciaCentavos), true],
          ]}
          pie={<><Box component="span" sx={{ color: 'text.secondary' }}>Motivo:</Box> {a.motivo || '—'}</>}
        />
      ))}
    </ListaDeTarjetas>
  )
}

/** Spec 037 (R-5): lo que cambió un importe ya registrado. Sin gran total: sumar tickets, gastos y saldos no significa nada. */
export function Ajustes({ ajustes, fecha }: { ajustes: AjusteDelReporte[]; fecha: string }) {
  const idTitulo = useId()
  const movil = useBajoSm()
  return (
    <Panel titulo={`Ajustes y cancelaciones del mes · ${formatoMes(fecha)}`} idTitulo={idTitulo}>
      {ajustes.length === 0 ? (
        <Typography variant="body2">Sin ajustes ni cancelaciones en el mes.</Typography>
      ) : (
        <>
          {movil ? <Tarjetas ajustes={ajustes} fecha={fecha} /> : <Tabla ajustes={ajustes} fecha={fecha} idTitulo={idTitulo} />}
          <Nota>Salen los ajustes hechos en el mes y los de operaciones del mes, hasta el día del reporte. Las devoluciones van en Devoluciones del día.</Nota>
        </>
      )}
    </Panel>
  )
}

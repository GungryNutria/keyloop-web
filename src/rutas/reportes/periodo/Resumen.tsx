import Box from '@mui/material/Box'
import { Panel } from '../../../componentes/Panel'
import { useBajoSm } from '../../../lib/medidas'
import { fuentes } from '../../../tema/tokens'
import { MONO } from '../../corte/reporte/piezas'
import { cuantosTickets, monto, type ReportePeriodo } from './textos'

interface Parte {
  /** Fuera del nombre accesible. */
  signo?: '−' | '='
  nombre: string
  centavos: number
  nota?: string
}

/** Cobrado − Gastos − Devoluciones = Neto, con los totales de la API. Sin «Devoluciones» cuando las hubo, la cuenta sería falsa. */
export function Resumen({ r }: { r: ReportePeriodo }) {
  const angosto = useBajoSm()
  const { reembolsos, totalesColumna: [, gastos = 0], granTotal } = r.resultados
  const partes: Parte[] = [
    { nombre: 'Cobrado', centavos: r.formaDePago.granTotalCentavos, nota: cuantosTickets(r.tickets) },
    { signo: '−', nombre: 'Gastos', centavos: Math.abs(gastos), nota: 'en efectivo' },
    ...(reembolsos ? [{ signo: '−', nombre: 'Devoluciones', centavos: Math.abs(reembolsos.totalCentavos) } as const] : []),
    { signo: '=', nombre: 'Neto', centavos: granTotal },
  ]
  return (
    <Panel aria-label="Cobrado, gastos y neto">
      <Box component="dl" sx={{ m: 0, display: angosto ? 'grid' : 'flex', gap: angosto ? 2 : 4, justifyContent: angosto ? 'stretch' : 'space-between' }}>
        {partes.map(({ signo, nombre, centavos, nota }) => {
          const neto = signo === '='
          return (
            <Box key={nombre} sx={angosto ? { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 2, ...(neto ? { borderTop: 2, borderColor: 'text.primary', pt: 2 } : {}) } : { minWidth: 0 }}>
              <Box component="dt" sx={{ fontSize: 15, fontWeight: neto ? 700 : 400 }}>
                {signo && <Box component="span" aria-hidden="true" sx={{ color: 'text.secondary', mr: 1 }}>{signo}</Box>}
                {nombre}
                {angosto && nota && <Box component="span" sx={{ color: 'text.secondary', fontSize: 13 }}> · {nota}</Box>}
              </Box>
              <Box component="dd" sx={{ ...MONO, m: 0, fontSize: angosto ? (neto ? 22 : 18) : 24, fontWeight: neto ? 700 : 500, whiteSpace: 'nowrap', lineHeight: 1.3 }}>
                {monto(centavos)}
                {!angosto && nota && <Box component="span" sx={{ display: 'block', fontFamily: fuentes.ui, fontSize: 13, fontWeight: 400, lineHeight: '16px', color: 'text.secondary' }}>{nota}</Box>}
              </Box>
            </Box>
          )
        })}
      </Box>
    </Panel>
  )
}

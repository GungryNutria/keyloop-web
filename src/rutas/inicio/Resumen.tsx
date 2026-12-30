import Box from '@mui/material/Box'
import type { UseQueryResult } from '@tanstack/react-query'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { formatoNumero } from '../../lib/formato'
import type { SesionVista } from '../../sesion/sesion'
import { colores } from '../../tema/tokens'
import type { useConfiguracion } from '../configuracion/datos'
import { MONO } from '../corte/Etiquetas'
import { mesLargo } from '../corte/reporte/textos'
import { useReportePeriodo } from '../reportes/periodo/datos'
import { monto, type ReportePeriodo } from '../reportes/periodo/textos'
import { Ir, Tarjeta } from './piezas'
import { cifrasDelResumen, type Cifras } from './textos'

const FILAS: readonly { clave: Exclude<keyof Cifras, 'tickets'>; nombre: string; signo?: '−' | '=' }[] = [
  { clave: 'cobrado', nombre: 'Cobrado' },
  { clave: 'gastos', nombre: 'Gastos', signo: '−' },
  { clave: 'devoluciones', nombre: 'Devoluciones', signo: '−' },
  { clave: 'neto', nombre: 'Neto', signo: '=' },
]

const Signo = ({ children }: { children?: string }) => <Box component="span" aria-hidden="true" sx={{ display: 'inline-block', width: 16, color: 'text.secondary' }}>{children}</Box>

function Tabla({ r }: { r: ReportePeriodo }) {
  const { hoy, mes } = cifrasDelResumen(r)
  return (
    <Box
      component="table"
      sx={{
        width: '100%', borderCollapse: 'collapse',
        '& th, & td': { p: 0, height: { xs: 38, md: 40 }, textAlign: 'right', fontWeight: 400, borderBottom: `1px solid ${colores.hairline}` },
        '& tbody th, & thead td': { textAlign: 'left' },
        '& thead th': { color: 'text.secondary', fontWeight: 600, height: 28 },
        '& tbody td': { ...MONO, fontSize: { xs: 14, md: 16 }, whiteSpace: 'nowrap' },
        '& tr.neto > *': { fontWeight: 700 },
        '& tbody tr.neto > td': { fontSize: { xs: 15, md: 20 } },
        '& tbody tr:last-of-type > *': { borderBottom: 0 },
      }}
    >
      <thead><tr><td /><th scope="col">Hoy</th><th scope="col">{mesLargo(r.periodo)}</th></tr></thead>
      <tbody>
        {FILAS.map(({ clave, nombre, signo }) => (
          <tr key={clave} className={clave}><th scope="row"><Signo>{signo}</Signo>{nombre}</th><td>{hoy ? monto(hoy[clave]) : '—'}</td><td>{monto(mes[clave])}</td></tr>
        ))}
        <tr><th scope="row"><Signo />Tickets</th><td>{hoy ? formatoNumero(hoy.tickets) : '—'}</td><td>{formatoNumero(mes.tickets)}</td></tr>
      </tbody>
    </Box>
  )
}

/** Supervisor y administrador. Es la misma consulta que la pestaña Mes: mismas cifras. */
export function Resumen({ sesion, config }: { sesion: SesionVista; config: ReturnType<typeof useConfiguracion> }) {
  // Al volver a la ventana se relee, igual que el corte de al lado: si no, las dos tarjetas dirían cosas distintas.
  const reporte = useReportePeriodo('mes', config.data?.hoy.slice(0, 7) ?? '', sesion.privadaActiva?.id, true, true)
  // Sin configuración no hay mes que pedir.
  const consulta: Pick<UseQueryResult, 'isError' | 'error' | 'refetch'> = config.data ? reporte : config
  // Al cambiar de mes, `data` es un momento el del anterior.
  const r = reporte.isPlaceholderData ? undefined : reporte.data
  return (
    <Tarjeta titulo={`Resumen de ${sesion.privadaActiva?.nombre ?? ''}`} nota="Son las cifras de Reportes, calculadas al momento. Tickets no cuenta las entregas en $0.00.">
      {consulta.isError ? <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} /> : r ? <Tabla r={r} /> : <Cargando filas={5} />}
      <Box sx={{ display: 'flex', columnGap: 5, flexWrap: 'wrap', mt: 2 }}><Ir a="/reportes/dia">Ver el día</Ir><Ir a="/reportes/mes">Ver el mes</Ir></Box>
    </Tarjeta>
  )
}

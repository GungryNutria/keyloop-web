import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { formatoMoneda, formatoNumero } from '../../lib/formato'
import type { SesionVista } from '../../sesion/sesion'
import { colores } from '../../tema/tokens'
import { MONO } from '../corte/Etiquetas'
import { mesLargo } from '../corte/reporte/textos'
import { useMiResumen } from './datos'
import { Ir, Tarjeta } from './piezas'
import { filasDeMisTickets, type MisTicketsVista } from './textos'

const SOLO_LECTOR = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' } as const

function Periodo({ titulo, t, sin, a }: { titulo: string; t: MisTicketsVista; sin: string; a?: string }) {
  return (
    <Box sx={{ minWidth: 0, position: 'relative' }}>
      <Typography component="h3" sx={{ fontWeight: 600, color: 'text.secondary' }}>{titulo}</Typography>
      <Box sx={{ display: 'flex', alignItems: 'baseline', columnGap: 2, mb: 2 }}>
        <Typography component="span" sx={{ ...MONO, fontSize: 32, fontWeight: 700, lineHeight: 1.2 }}>{formatoNumero(t.tickets)}</Typography>{' '}
        <Typography component="span" sx={{ fontSize: 16 }}>{t.tickets === 1 ? 'ticket' : 'tickets'}</Typography>
      </Box>
      {t.tickets === 0 ? <Typography sx={{ color: 'text.secondary' }}>{sin}</Typography> : (
        <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& th, & td': { p: 0, height: 32, fontWeight: 400, textAlign: 'right' }, '& th': { textAlign: 'left' }, '& td': { ...MONO, fontSize: 14, whiteSpace: 'nowrap' }, '& tfoot th, & tfoot td': { fontWeight: 700, borderTop: `1px solid ${colores.hairline}` } }}>
          <Box component="caption" sx={SOLO_LECTOR}>{titulo}: tickets y lo que entró, por método</Box>
          <tbody>{filasDeMisTickets(t).map((f) => <tr key={f.nombre}><th scope="row">{f.nombre}</th><td>{formatoNumero(f.tickets)}</td><td>{formatoMoneda(f.centavos)}</td></tr>)}</tbody>
          <tfoot><tr><th scope="row">Entró</th><td /><td>{formatoMoneda(t.entroCentavos)}</td></tr></tfoot>
        </Box>
      )}
      {a && t.tickets > 0 && <Box sx={{ mt: 1 }}><Ir a={a}>Ver los de hoy</Ir></Box>}
    </Box>
  )
}

/** Spec 056 (E3): lo que cobró quien está en la caja, hoy y en el mes. Son los mismos tickets que le lista Reportes › Tickets. */
export function MisTickets({ sesion, hoy }: { sesion: SesionVista; hoy: string | undefined }) {
  const consulta = useMiResumen(sesion)
  const r = consulta.data
  return (
    <Tarjeta titulo="Mis tickets" nota="Todos los que cobraste tú, también los anulados y las entregas en $0.00. El resumen de la privada no cuenta las entregas en $0.00. Las devoluciones no se restan aquí.">
      {consulta.isError ? <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} /> : !r ? <Cargando filas={5} /> : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) minmax(0, 1fr)' }, columnGap: { sm: 6, lg: 10 }, rowGap: 5 }}>
          {/* Sin saber qué día es, el enlace abre todos: no se inventa una fecha. */}
          <Periodo titulo="Hoy" t={r.hoy} sin="Tu primer cobro del día sale aquí." a={`/reportes/tickets${hoy ? `?fecha=${hoy}` : ''}`} />
          <Periodo titulo={hoy ? mesLargo(hoy.slice(0, 7)) : 'Este mes'} t={r.mes} sin="Todavía no cobras este mes." />
        </Box>
      )}
    </Tarjeta>
  )
}

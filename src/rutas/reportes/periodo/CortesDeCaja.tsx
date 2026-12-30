import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { Panel } from '../../../componentes/Panel'
import { MONO, Nota } from '../../corte/reporte/piezas'
import { comoEran, conCorrecciones, diasConCambios, diasSinCerrar, efectoDeLosCambios, loGuardado, montoORaya, notaDeRetiros, queSeCorrigio, type ReportePeriodo } from './textos'

/** Lo guardado al cerrar, con las correcciones (spec 057); lo demás de la pantalla es en vivo. Son tres cifras sueltas, sin signos ni total: no son una cuenta. */
export function CortesDeCaja({ r: { cortes: c, tipo } }: { r: ReportePeriodo }) {
  return (
    <Panel titulo="Cortes de caja">
      <Box component="dl" sx={{ m: 0 }}>
        {([['Retiros para corte', c.retiroCentavos], ['Faltantes', c.faltantesCentavos], ['Sobrantes', c.sobrantesCentavos]] as const).map(([nombre, centavos]) => (
          <Box key={nombre} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 1.25, borderBottom: 1, borderColor: 'hairline' }}>
            <dt>{nombre}</dt>
            <Box component="dd" sx={{ ...MONO, fontSize: 15, m: 0 }}>{montoORaya(centavos)}</Box>
          </Box>
        ))}
      </Box>
      <Typography variant="body2" sx={{ mt: 3 }}>{loGuardado(c)}</Typography>
      {conCorrecciones(c) && <Typography variant="body2" sx={{ mt: 2 }}><b>{queSeCorrigio(c, tipo)}</b> {comoEran(c)}</Typography>}
      {c.diasSinCerrar > 0 && <Typography variant="body2" sx={{ mt: 2 }}><b>{diasSinCerrar(c.diasSinCerrar)}</b>. Lo cobrado y los gastos sí están sumados.</Typography>}
      {c.diasConCambios > 0 && <Typography variant="body2" sx={{ mt: 2 }}><b>{diasConCambios(c.diasConCambios)}</b>{efectoDeLosCambios(c.efectoPosteriorCentavos, conCorrecciones(c))}</Typography>}
      {c.diasCerrados > 0 && <Nota>{notaDeRetiros(tipo)}</Nota>}
    </Panel>
  )
}

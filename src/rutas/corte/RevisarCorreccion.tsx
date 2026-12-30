import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'
import { formatoFechaConDia, formatoMoneda } from '../../lib/formato'
import { piezasMovidas } from './correccion'
import type { CuerpoCorreccion, VistaDeCorreccion } from './datos'
import { piezasDe } from './denominaciones'
import { Diferencia } from './Renglon'
import { NUM, TABLA } from './reporte/piezas'

/** `despues` nulo: no cambia. */
type Fila = [nombre: string, antes: ReactNode, despues: ReactNode | null]

function ComoQueda({ titulo, sub, filas, nota }: { titulo: string; sub: string; filas: Fila[]; nota: string }) {
  return (
    <Box sx={{ border: 1, borderColor: 'hairline', borderRadius: 1.5, p: { xs: 2, sm: 3 }, minWidth: 0 }}>
      <Typography component="h3" sx={{ fontWeight: 700 }}>{titulo}</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>{sub}</Typography>
      <Box component="table" aria-label={`${titulo}, ${sub}`} sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], px: { xs: 0.5, sm: 1 }, py: 1 }, '& tbody th': { ...TABLA['& tbody th'], whiteSpace: 'normal' } }}>
        <thead><tr><td /><Box component="th" scope="col" sx={{ textAlign: 'right' }}>Ahora</Box><Box component="th" scope="col" sx={{ textAlign: 'right' }}>Quedará</Box></tr></thead>
        <tbody>
          {filas.map(([nombre, antes, despues]) => (
            <tr key={nombre}>
              <th scope="row">{nombre}</th>
              <Box component="td" sx={{ ...NUM, color: 'text.secondary' }}>{antes}</Box>
              <Box component="td" sx={{ ...NUM, fontSize: 14, ...(despues === null ? { fontFamily: 'inherit', color: 'text.secondary' } : { fontWeight: 700 }) }}>{despues ?? 'Igual'}</Box>
            </tr>
          ))}
        </tbody>
      </Box>
      <Typography variant="body2" sx={{ mt: 1.5 }}>{nota}</Typography>
    </Box>
  )
}

/** Spec 057 (diseño, 06 y 07): cómo quedan este corte y el que sigue, o el día de hoy. */
export function RevisarCorreccion({ fecha, cuerpo, motivo, vista: { este, siguiente: s, diaAbierto: h } }: { fecha: string; cuerpo: CuerpoCorreccion; motivo: string; vista: VistaDeCorreccion }) {
  const quita = cuerpo.correccionCentavos < 0
  const cambia = (nombre: string, antes: number, despues: number): Fila => [nombre, formatoMoneda(antes), antes === despues ? null : formatoMoneda(despues)]
  return (
    <>
      <Typography sx={{ mb: 0.5 }}><b>{quita ? 'Se quita' : 'Se mete'} {formatoMoneda(Math.abs(cuerpo.correccionCentavos))}:</b> {piezasMovidas(piezasDe(cuerpo.desglose))}.</Typography>
      <Typography sx={{ mb: 3, overflowWrap: 'anywhere' }}><b>Motivo:</b> {motivo}</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 3, alignItems: 'start' }}>
        <ComoQueda
          titulo="Este corte" sub={formatoFechaConDia(fecha)} nota={quita ? 'Salió más dinero del que decía el corte.' : 'Entró más dinero del que decía el corte.'}
          filas={[
            cambia('Contado', este.antes.contadoCentavos, este.despues.contadoCentavos), cambia('Retiro para corte', este.antes.retiroBancoCentavos, este.despues.retiroBancoCentavos),
            cambia('Saldo a continuar', este.antes.saldoAContinuarCentavos, este.despues.saldoAContinuarCentavos),
          ]}
        />
        {s ? (
          <ComoQueda
            titulo="El corte siguiente" sub={formatoFechaConDia(s.fecha)} nota="Hasta aquí llega el cambio. Los demás días quedan igual."
            filas={[
              cambia('Saldo inicial', s.antes.saldoInicialCentavos, s.despues.saldoInicialCentavos), cambia('Esperado en caja', s.antes.esperadoCentavos, s.despues.esperadoCentavos),
              cambia('Contado', s.antes.contadoCentavos, s.despues.contadoCentavos),
              ['Diferencia', <Diferencia key="antes" contado={s.antes.contadoCentavos} esperado={s.antes.esperadoCentavos} />, <Diferencia key="despues" contado={s.despues.contadoCentavos} esperado={s.despues.esperadoCentavos} />],
              cambia('Saldo a continuar', s.antes.saldoAContinuarCentavos, s.despues.saldoAContinuarCentavos),
            ]}
          />
        ) : h ? (
          <ComoQueda
            titulo="El día de hoy" sub={`${formatoFechaConDia(h.fecha)} · sin cerrar`} nota="Es lo que debe haber al contar hoy."
            filas={[cambia('Saldo inicial', h.antes.saldoInicialCentavos, h.despues.saldoInicialCentavos), cambia('Esperado en caja', h.antes.esperadoCentavos, h.despues.esperadoCentavos)]}
          />
        ) : <Typography>Mañana se empieza con <b>{formatoMoneda(este.despues.saldoAContinuarCentavos)}</b>.</Typography>}
      </Box>
      <Typography variant="body2" sx={{ mt: 3, color: 'text.secondary' }}>Queda guardado tu nombre, la hora y el motivo. No se borra: si te equivocas, haz otra corrección al revés.</Typography>
    </>
  )
}

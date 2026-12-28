import Box from '@mui/material/Box'
import { useId } from 'react'
import type { components } from '../../api/tipos'
import { Panel } from '../../componentes/Panel'
import { formatoFecha, formatoMoneda } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
import { Desplazable, MONO, NUM, Nota, TABLA } from './reporte/piezas'

type Retenido = components['schemas']['DineroRetenidoDto']

/** «26 dic»: el día de estos tickets siempre es de los últimos. */
export const diaCorto = (iso: string): string => formatoFecha(iso).replace(/ \d{4}$/, '')

/** Sale el día en que se usó o se perdió, así que lo perdido se perdió en `dia`. Igual que en el PDF de keyloop-api. */
export const quePaso = (x: Pick<Retenido, 'destino' | 'folioNuevo'>, dia: string): string =>
  x.destino === 'usado' ? `Se usaron en el ticket ${x.folioNuevo ?? '—'}` : `Se perdieron el ${diaCorto(dia)}: nadie los usó`

/** Spec 043 (frames 19 y 20): lo que no se devolvió de los tickets anulados. No lleva total: ya se contó el día en que se cobró. */
export function DineroRetenido({ filas, dia }: { filas: readonly Retenido[]; dia: string }) {
  const idTitulo = useId()
  const movil = useBajoSm()
  if (filas.length === 0) return null
  return (
    <Panel titulo="Dinero que se quedó de tickets anulados" idTitulo={idTitulo}>
      {movil ? (
        <Box component="ul" aria-labelledby={idTitulo} sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {filas.map((x) => (
            <Box component="li" key={x.folio} sx={{ borderTop: 1, borderColor: 'hairline', py: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, fontWeight: 700 }}><span>Ticket {x.folio}</span><Box component="span" sx={MONO}>{formatoMoneda(x.quedoCentavos)}</Box></Box>
              <Box sx={{ color: 'text.secondary' }}>Cobrado {formatoMoneda(x.cobradoCentavos)} · {diaCorto(x.cobradoEl)} · devuelto {formatoMoneda(x.devueltoCentavos)}</Box>
              {quePaso(x, dia)}
            </Box>
          ))}
        </Box>
      ) : (
        <Desplazable nombre="Dinero que se quedó de tickets anulados">
          <Box component="table" aria-labelledby={idTitulo} sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], textAlign: 'left' } }}>
            <thead>
              <tr>
                <th scope="col">Ticket</th><th scope="col">Cobrado</th>
                {['Devuelto', 'Se quedó'].map((k) => <Box component="th" key={k} scope="col" sx={{ textAlign: 'right !important', whiteSpace: 'nowrap' }}>{k}</Box>)}
                <th scope="col">Qué pasó</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((x) => (
                <tr key={x.folio}>
                  <Box component="td" sx={MONO}>{x.folio}</Box>
                  <td>{formatoMoneda(x.cobradoCentavos)} · {diaCorto(x.cobradoEl)}</td>
                  <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>{formatoMoneda(x.devueltoCentavos)}</Box>
                  <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>{formatoMoneda(x.quedoCentavos)}</Box>
                  <td>{quePaso(x, dia)}</td>
                </tr>
              ))}
            </tbody>
          </Box>
        </Desplazable>
      )}
      <Nota><strong>No se suma aquí.</strong> Este dinero ya se contó en el corte del día en que se cobró el ticket.</Nota>
    </Panel>
  )
}

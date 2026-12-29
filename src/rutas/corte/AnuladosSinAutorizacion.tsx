import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import type { components } from '../../api/tipos'
import { Panel } from '../../componentes/Panel'
import { enQue } from '../../lib/anulacion'
import { formatoMoneda } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
import { fuentes } from '../../tema/tokens'
import { diaCorto } from './DineroRetenido'
import { Desplazable, MONO, NUM, Nota, TABLA, TOTAL } from './reporte/piezas'

type Anulados = components['schemas']['AnuladosSinAutorizacionDto']
type Fila = Anulados['filas'][number]

/** Igual que `NOTA_SIN_AUTORIZACION` del PDF de keyloop-api (`reportes/pdf/reporte-imprimible.ts`): si cambia, en los dos en el mismo release. */
export const NOTA_SIN_AUTORIZACION = 'No se suma aquí. Lo devuelto ya está en Devoluciones del día y lo cobrado en los ingresos. Diferencia: + se cobró lo que faltaba, − se devolvió lo que sobraba.'

export const TITULO_ANULADOS = 'Anulados y cobrados de nuevo sin autorización'

/** «−$300.00», «+$200.00» o «$0.00». */
export const conSigno = (c: number): string => (c === 0 ? '$0.00' : `${c < 0 ? '−' : '+'}${formatoMoneda(Math.abs(c))}`)

/** «devuelto en efectivo», «cobrado con tarjeta»; nada si no hubo diferencia. */
export const textoDeDiferencia = (x: Pick<Fila, 'diferenciaCentavos' | 'diferenciaMetodo'>): string =>
  x.diferenciaCentavos === 0 ? '' : `${x.diferenciaCentavos < 0 ? 'devuelto' : 'cobrado'}${x.diferenciaMetodo ? ` ${enQue(x.diferenciaMetodo)}` : ''}`

/** En el celular: «Se devolvieron $300.00 en efectivo.» */
export function fraseDeDiferencia(x: Pick<Fila, 'diferenciaCentavos' | 'diferenciaMetodo'>): string {
  if (x.diferenciaCentavos === 0) return 'Sin diferencia.'
  const como = x.diferenciaMetodo ? ` ${enQue(x.diferenciaMetodo)}` : ''
  return `${x.diferenciaCentavos < 0 ? 'Se devolvieron' : 'Se cobraron'} ${formatoMoneda(Math.abs(x.diferenciaCentavos))}${como}.`
}

const PEQUENO = { display: 'block', fontSize: 12, color: 'text.secondary' } as const

/**
 * Spec 052 (frames 16 y 17): lo que se anuló y se cobró de nuevo sin autorización ese día, en el corte y en el reporte. Informativo: lo devuelto
 * y lo cobrado ya están en sus lugares de siempre. Las cifras son de la API, también el total por usuario. Sin filas no sale; una API anterior
 * a la 052 no lo manda.
 */
export function AnuladosSinAutorizacion({ anulados }: { anulados: Anulados | null | undefined }) {
  const idTitulo = useId()
  const movil = useBajoSm()
  if (!anulados?.filas.length) return null
  const { filas, porUsuario, total } = anulados
  return (
    <Panel titulo={`${TITULO_ANULADOS} (${filas.length})`} idTitulo={idTitulo}>
      {movil ? (
        <Box component="ul" aria-labelledby={idTitulo} sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {filas.map((x) => (
            <Box component="li" key={x.anulado.ticketId} sx={{ borderTop: 1, borderColor: 'hairline', py: 2, display: 'grid', gap: 0.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, fontWeight: 700 }}>
                <span>Ticket {x.anulado.folio} → {x.nuevo.folio}</span><Box component="span" sx={MONO}>{conSigno(x.diferenciaCentavos)}</Box>
              </Box>
              <Box sx={{ color: 'text.secondary' }}>{x.hora} · {x.usuario.nombre}</Box>
              <div>Anulado: {formatoMoneda(x.anulado.totalCentavos)} {enQue(x.anulado.metodo)} · {diaCorto(x.anulado.dia)}</div>
              <div>Nuevo: {formatoMoneda(x.nuevo.totalCentavos)}. {fraseDeDiferencia(x)}</div>
              <div><Box component="span" sx={{ color: 'text.secondary' }}>Motivo:</Box> {x.motivo}</div>
            </Box>
          ))}
        </Box>
      ) : (
        <Desplazable nombre={TITULO_ANULADOS}>
          <Box component="table" aria-labelledby={idTitulo} sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], textAlign: 'left' } }}>
            <thead>
              <tr>
                <th scope="col">Hora y usuario</th><th scope="col">Anulado</th><th scope="col">Nuevo</th>
                <Box component="th" scope="col" sx={{ textAlign: 'right !important' }}>Diferencia</Box>
              </tr>
            </thead>
            {filas.map((x) => (
              // Un tbody por operación: la fila del motivo queda pegada a la suya.
              <Box component="tbody" key={x.anulado.ticketId} sx={{ '& tr:first-of-type td': { borderBottom: 0, pb: 0.5 } }}>
                <tr>
                  <Box component="td" sx={{ whiteSpace: 'nowrap' }}><Box component="span" sx={MONO}>{x.hora}</Box><Box component="span" sx={PEQUENO}>{x.usuario.nombre}</Box></Box>
                  <Box component="td" sx={{ whiteSpace: 'nowrap' }}>
                    <Box component="span" sx={MONO}>{x.anulado.folio}</Box> · {formatoMoneda(x.anulado.totalCentavos)}
                    <Box component="span" sx={PEQUENO}>{diaCorto(x.anulado.dia)} · {enQue(x.anulado.metodo)}</Box>
                  </Box>
                  <Box component="td" sx={{ whiteSpace: 'nowrap' }}><Box component="span" sx={MONO}>{x.nuevo.folio}</Box> · {formatoMoneda(x.nuevo.totalCentavos)}</Box>
                  <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>
                    {conSigno(x.diferenciaCentavos)}
                    <Box component="span" sx={{ ...PEQUENO, fontFamily: fuentes.ui, whiteSpace: 'normal' }}>{textoDeDiferencia(x)}</Box>
                  </Box>
                </tr>
                <tr><Box component="td" colSpan={4} sx={{ pt: '0 !important' }}><Box component="span" sx={{ color: 'text.secondary' }}>Motivo:</Box> {x.motivo}</Box></tr>
              </Box>
            ))}
          </Box>
        </Desplazable>
      )}
      <Typography variant="subtitle2" component="h3" sx={{ mt: 3, mb: 1 }}>Por usuario</Typography>
      <Desplazable nombre={`${TITULO_ANULADOS}, por usuario`}>
        <Box component="table" sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], textAlign: 'left' } }}>
          <thead>
            <tr>
              <th scope="col">Usuario</th>
              {['Veces', 'Devuelto', 'Cobrado'].map((k) => <Box component="th" key={k} scope="col" sx={{ textAlign: 'right !important' }}>{k}</Box>)}
            </tr>
          </thead>
          <tbody>
            {[...porUsuario.map((x) => ({ ...x, clave: x.usuario.id, nombre: x.usuario.nombre, esTotal: false })), { ...total, clave: 'total', nombre: 'Total', esTotal: true }].map((x) => (
              <Box component="tr" key={x.clave} sx={x.esTotal ? TOTAL : undefined}>
                <th scope="row">{x.nombre}</th>
                <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>{x.veces}</Box>
                <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>{formatoMoneda(x.devueltoCentavos)}</Box>
                <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>{formatoMoneda(x.cobradoCentavos)}</Box>
              </Box>
            ))}
          </tbody>
        </Box>
      </Desplazable>
      <Nota><strong>No se suma aquí.</strong> {NOTA_SIN_AUTORIZACION.replace(/^No se suma aquí\. /, '')}</Nota>
    </Panel>
  )
}

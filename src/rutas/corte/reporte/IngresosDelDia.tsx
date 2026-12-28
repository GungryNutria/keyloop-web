import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useId, useState } from 'react'
import { MarcaEnLinea } from '../../../componentes/MarcaEnLinea'
import { Panel } from '../../../componentes/Panel'
import { ListaDeTarjetas, TarjetaDeLista } from '../../../componentes/Tarjetas'
import { formatoMoneda } from '../../../lib/formato'
import { useBajoSm } from '../../../lib/medidas'
import { Desplazable, MONO, NUM, Nota, TABLA, TOTAL } from './piezas'
import { mesesDelTicket, METODO, notaDeCargo, notaDelSaldo, NOTA_INGRESOS, nTickets, type Reporte, type TicketDelDia } from './textos'

// Cuántos salen antes de «Ver los N tickets»: un día pesado puede traer 200.
const PRIMEROS = { tabla: 20, tarjetas: 10 } as const

/** Un anulado conserva lo que entró ese día (spec 043): se dice, para que no parezca vigente. */
const meses = (t: TicketDelDia) => `${mesesDelTicket(t)}${t.anulado ? ' · Anulado' : ''}`
const DE_DONDE = { display: 'block', fontSize: 12, fontWeight: 400, color: 'text.secondary' } as const

// Spec 042: `ticketCentavos` y no `totalCentavos`: un ticket cubierto por el saldo de un anulado entra en $0.00 y sí tuvo cobro.
const formaDePago = (t: Pick<TicketDelDia, 'metodo' | 'ticketCentavos'>) => (t.ticketCentavos === 0 ? 'Sin cobro' : t.metodo === 'en_linea' ? <MarcaEnLinea /> : METODO[t.metodo])

function Tabla({ tickets, total, resumen, idTitulo }: { tickets: TicketDelDia[]; total: string; resumen: string; idTitulo: string }) {
  return (
    <Desplazable nombre="Ingresos del día">
      <Box component="table" aria-labelledby={idTitulo} sx={{ ...TABLA, minWidth: 760, '& th, & td': { ...TABLA['& th, & td'], textAlign: 'left' } }}>
        <thead>
          <tr>
            {['Folio', 'Hora', 'Titular', 'Meses', 'Forma de pago'].map((k) => <th key={k} scope="col">{k}</th>)}
            <Box component="th" scope="col" sx={{ textAlign: 'right !important' }}>Importe</Box>
          </tr>
        </thead>
        <tbody>
          {tickets.map((t) => (
            <tr key={t.folio}>
              <Box component="td" sx={MONO}>{t.folio}</Box>
              <Box component="td" sx={MONO}>{t.hora}</Box>
              <td>{t.titularNombre || '—'}</td>
              <td>{meses(t)}</td>
              <td>{formaDePago(t)}</td>
              <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>{formatoMoneda(t.totalCentavos)}{notaDelSaldo(t) && <Box component="span" sx={{ ...DE_DONDE, whiteSpace: 'normal' }}>{notaDelSaldo(t)}</Box>}</Box>
            </tr>
          ))}
          <Box component="tr" sx={TOTAL}>
            <td colSpan={5}>{resumen}</td>
            <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>{total}</Box>
          </Box>
        </tbody>
      </Box>
    </Desplazable>
  )
}

function Tarjetas({ tickets, total, resumen }: { tickets: TicketDelDia[]; total: string; resumen: string }) {
  return (
    <>
      <ListaDeTarjetas etiqueta="Ingresos del día">
        {tickets.map((t) => (
          <TarjetaDeLista
            key={t.folio}
            titulo={`${t.folio} · ${t.hora}`}
            indicadores={<Box component="span" sx={{ ...MONO, fontSize: 15, fontWeight: 700 }}>{formatoMoneda(t.totalCentavos)}</Box>}
            extra={t.titularNombre || '—'}
            pares={[['Meses', meses(t)], ['Forma de pago', formaDePago(t)], ...(notaDelSaldo(t) ? [['Importe', notaDelSaldo(t)!] as [string, string]] : [])]}
          />
        ))}
      </ListaDeTarjetas>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 3, fontWeight: 700, borderTop: 2, borderColor: 'text.primary', pt: 2, mt: 3 }}>
        <span>{resumen}</span>
        <Box component="span" sx={{ ...MONO, fontSize: 15 }}>{total}</Box>
      </Box>
    </>
  )
}

/**
 * Spec 037 (R-3): un renglón por ticket, por folio, con lo que entró ese día (spec 043). Tabla desde `sm` y tarjetas por debajo, con los primeros y un botón para ver
 * todos. El total es siempre el del día completo, por eso dice cuántos tickets suma.
 */
export function IngresosDelDia({ ingresos, cargoServicioCentavos }: { ingresos: Reporte['ingresosDelDia']; cargoServicioCentavos: number }) {
  const idTitulo = useId()
  const movil = useBajoSm()
  const [todos, setTodos] = useState(false)
  const { tickets, totalCentavos } = ingresos
  const n = tickets.length
  const primeros = movil ? PRIMEROS.tarjetas : PRIMEROS.tabla
  const lista = { tickets: todos ? tickets : tickets.slice(0, primeros), total: formatoMoneda(totalCentavos), resumen: `Total del día · ${nTickets(n)}` }
  return (
    <Panel titulo={n === 0 ? 'Ingresos del día' : `Ingresos del día (${n})`} idTitulo={idTitulo}>
      {n === 0 ? (
        <Typography variant="body2">Sin tickets este día.</Typography>
      ) : (
        <>
          {movil ? <Tarjetas {...lista} /> : <Tabla {...lista} idTitulo={idTitulo} />}
          {n > primeros && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 3, my: 2 }}>
              <Typography component="span" variant="body2" sx={{ color: 'text.secondary' }} aria-live="polite">
                {todos ? `Se muestran los ${n} tickets.` : `Se muestran ${primeros} de ${n} tickets.`}
              </Typography>
              <Button variant="outlined" aria-expanded={todos} onClick={() => setTodos(!todos)} sx={{ width: { xs: 1, sm: 'auto' } }}>
                {todos ? `Ver solo ${primeros}` : `Ver los ${n} tickets`}
              </Button>
            </Box>
          )}
          <Nota>{NOTA_INGRESOS}</Nota>
          {cargoServicioCentavos > 0 && <Nota>{notaDeCargo(cargoServicioCentavos)}</Nota>}
        </>
      )}
    </Panel>
  )
}

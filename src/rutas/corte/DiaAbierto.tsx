import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { Link as RouterLink } from 'react-router-dom'
import { formatoFechaConDia, formatoMoneda } from '../../lib/formato'
import { CONTAR_PRIMERO, origenDelSaldo, PEDIR_LA_CAJA, RUTA_DE_LA_CAJA, textoDeDevoluciones, textoDeDiaSinCerrar, textoDeGastosDelCierre, textoDeTickets, type CierreDia } from './cierre'
import { AVISO, MONO } from './Etiquetas'
import { Flujo, type FilaDelFlujo } from './Flujo'

/** D-2, UX-D8: el arrastre con días sin cerrar, desglosado (abierto: se ve sin pedirlo). */
function ComoSeCalculo({ d }: { d: CierreDia }) {
  const s = d.saldoInicial!
  return (
    <Box component="details" open sx={{ mt: 1, '& summary': { cursor: 'pointer', color: 'primary.main', fontWeight: 600, py: 0.5 } }}>
      <summary>Cómo se calculó</summary>
      <Box component="table" sx={{ width: 1, borderCollapse: 'collapse', mt: 1, fontSize: 13, color: 'text.secondary', '& td': { py: 1, borderBottom: 1, borderColor: 'hairline' }, '& td:first-of-type': { pr: 2 } }}>
        <tbody>
          <tr>
            <td>{s.desdeCierre ? `Cierre del ${formatoFechaConDia(s.desdeCierre)}` : 'Lo que se contó en Configuración'}</td>
            <Box component="td" sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap' }}>{formatoMoneda(s.centavos - s.diasSinCerrar.reduce((t, x) => t + x.netoCentavos, 0))}</Box>
          </tr>
          {s.diasSinCerrar.map((x) => (
            <tr key={x.fecha}>
              <td>{textoDeDiaSinCerrar(x)}</td>
              <Box component="td" sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap' }}>{x.netoCentavos >= 0 ? '+' : ''}{formatoMoneda(x.netoCentavos)}</Box>
            </tr>
          ))}
        </tbody>
      </Box>
    </Box>
  )
}

/** Las filas del flujo de un día sin cierre propio (abierto o fuera de orden). */
export function filasDelFlujo(d: CierreDia): FilaDelFlujo[] {
  const origen = origenDelSaldo(d)
  const conDias = !!d.saldoInicial?.diasSinCerrar.length
  return [
    {
      clave: 'saldoInicial', concepto: 'Saldo inicial', monto: d.saldoInicial?.centavos ?? null,
      sub: origen ?? undefined, detalle: conDias ? <ComoSeCalculo d={d} /> : undefined,
    },
    { clave: 'efectivo', operador: '+', concepto: 'Efectivo cobrado', sub: textoDeTickets(d.ticketsEfectivo, d.ticketsConSaldo), monto: d.efectivoCobradoCentavos },
    { clave: 'gastos', operador: '−', concepto: 'Gastos en efectivo', sub: textoDeGastosDelCierre(d.gastosRegistrados, d.gastosCancelados), monto: d.gastosEfectivoCentavos },
    // Spec 019 (UX-7): siempre visible, también con $0.00; solo el efectivo resta (la transferencia no sale de la caja).
    {
      clave: 'reembolsos', operador: '−', concepto: 'Devoluciones en efectivo', monto: d.reembolsosEfectivoCentavos,
      sub: textoDeDevoluciones(d.reembolsos.filter((r) => r.metodo === 'efectivo')),
    },
    { clave: 'esperado', operador: '=', concepto: 'Esperado en caja', monto: d.esperadoCentavos },
  ]
}

/**
 * `/corte` con el día abierto (spec 053, frames 01, 16, 19 y 20): el esperado en vivo. «Contar la caja» está arriba de los gastos
 * (SCRUM-83).
 */
export function DiaAbierto({ d, privada, admin, cajero }: { d: CierreDia; privada: string; admin: boolean; cajero: boolean }) {
  const bloqueo = d.ajustePendiente
  return (
    <>
      {!d.cajaConfigurada && (
        <Box role="note" sx={{ ...AVISO, mb: 3 }}>
          <Typography sx={{ fontWeight: 700 }}>Todavía no se puede hacer el corte de {privada} ni agregar gastos.</Typography>
          <Typography>{admin ? `${CONTAR_PRIMERO} Se hace en Configuración.` : PEDIR_LA_CAJA}</Typography>
          {admin && <Button variant="contained" component={RouterLink} to={RUTA_DE_LA_CAJA} sx={{ minHeight: 44, mt: 2 }}>Poner el dinero de la caja</Button>}
        </Box>
      )}
      <Flujo filas={filasDelFlujo(d)} />
      {bloqueo && (
        <Box role="note" sx={AVISO}>
          <Typography sx={{ fontWeight: 700 }}>No se puede cerrar este día todavía.</Typography>
          <Typography>
            El ajuste de saldo del cierre del {formatoFechaConDia(bloqueo.cierreFecha)} espera la autorización de un administrador.
            {!cajero && <>{' '}<Link component={RouterLink} to="/solicitudes">Ver en Solicitudes</Link></>}
          </Typography>
        </Box>
      )}
    </>
  )
}

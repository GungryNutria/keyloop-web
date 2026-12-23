import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { Panel } from '../../componentes/Panel'
import { formatoMoneda } from '../../lib/formato'
import { METODO_REEMBOLSO, textoDeAprobacion } from '../../lib/suspension'
import type { ReembolsoDelDia } from './cierre'
import type { Rol } from '../../sesion/sesion'
import { puedeVerPagosEnLinea, RUTA_PAGOS_EN_LINEA } from '../pagos/textos'
import { Desplazable, MONO, NUM, Nota, TABLA } from './reporte/piezas'

/**
 * Spec 019 (UX-7, frames 23 y 25): "Reembolsos del día" en /corte (columna derecha) y en el reporte de cierre. Hora · Concepto (con
 * quién aprobó y los folios) · Método · Monto. Sin reembolsos no se muestra.
 */
export function ReembolsosDelDia({ reembolsos, rol }: { reembolsos: ReembolsoDelDia[]; rol: Rol }) {
  // T-0 019: el enlace a Pagos en línea, solo para quien la ve (`ROLES_PAGO_VER`); las páginas solo pasan el rol.
  const veLosPagos = puedeVerPagosEnLinea(rol)
  const idTitulo = useId()
  if (reembolsos.length === 0) return null
  return (
    <Panel titulo={`Reembolsos del día (${reembolsos.length})`} idTitulo={idTitulo}>
      <Desplazable nombre="Reembolsos del día">
        <Box component="table" aria-labelledby={idTitulo} sx={{ ...TABLA, minWidth: 420, '& th, & td': { ...TABLA['& th, & td'], textAlign: 'left' } }}>
          <thead>
            <tr>
              {['Hora', 'Concepto', 'Método'].map((k) => <th key={k} scope="col">{k}</th>)}
              <Box component="th" scope="col" sx={{ textAlign: 'right !important' }}>Monto</Box>
            </tr>
          </thead>
          <tbody>
            {reembolsos.map((r) => (
              <tr key={r.id}>
                <Box component="td" sx={MONO}>{r.hora}</Box>
                <td>
                  {r.concepto}{r.titularNombre ? ` · ${r.titularNombre}` : ''}
                  <Typography component="span" sx={{ display: 'block', fontSize: 13, color: 'text.secondary' }}>{textoDeAprobacion(r.autorizoPor.nombre, r.ticketFolios)}</Typography>
                </td>
                <td>{METODO_REEMBOLSO[r.metodo]}</td>
                <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>{formatoMoneda(r.montoCentavos)}</Box>
              </tr>
            ))}
          </tbody>
        </Box>
      </Desplazable>
      <Nota>Solo el efectivo resta del esperado en caja. Se registran al aprobar la solicitud; no se capturan aquí.</Nota>
      {/* T-0 019 (frame 08): la devolución de lo pagado en línea no sale de la caja. El enlace, solo para quien ve Pagos en línea (`ROLES_PAGO_VER`). */}
      <Nota>
        Solo lo que salió de la caja; la devolución de lo pagado en línea está en{' '}
        {veLosPagos ? <Link component={EnlaceRuta} to={RUTA_PAGOS_EN_LINEA}>Pagos en línea</Link> : 'Pagos en línea'}.
      </Nota>
    </Panel>
  )
}

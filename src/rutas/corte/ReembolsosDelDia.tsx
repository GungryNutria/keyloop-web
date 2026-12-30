import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { Panel } from '../../componentes/Panel'
import { formatoMoneda } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
import { METODO_REEMBOLSO, textoDeAprobacion } from '../../lib/suspension'
import type { ReembolsoDelDia } from './cierre'
import type { Rol } from '../../sesion/sesion'
import { puedeVerPagosEnLinea, RUTA_PAGOS_EN_LINEA } from '../pagos/textos'
import { Desplazable, MONO, NUM, Nota, TABLA } from './reporte/piezas'

/**
 * Specs 019 (UX-7, frames 23 y 25) y 043: "Devoluciones del día" (en la API, `reembolsos`) en /corte (columna derecha) y en el reporte de cierre. Hora · Concepto (con
 * quién aprobó y los folios) · Método · Monto. Sin devoluciones no se muestra.
 */
/** Al anular, el folio ya va en el concepto; el sobrante lo entrega quien cobra, sin que nadie lo apruebe. */
const quien = (r: ReembolsoDelDia) => (!r.autorizoPor ? '' : r.tipo === 'sobrante' ? `Entregó ${r.autorizoPor.nombre}` : textoDeAprobacion(r.autorizoPor.nombre, r.tipo === 'anulacion' ? [] : r.ticketFolios))

export function ReembolsosDelDia({ reembolsos, rol }: { reembolsos: ReembolsoDelDia[]; rol: Rol }) {
  // T-0 019: el enlace a Pagos en línea, solo para quien la ve (`ROLES_PAGO_VER`); las páginas solo pasan el rol.
  const veLosPagos = puedeVerPagosEnLinea(rol)
  const idTitulo = useId()
  const movil = useBajoSm()
  if (reembolsos.length === 0) return null
  return (
    <Panel titulo={`Devoluciones del día (${reembolsos.length})`} idTitulo={idTitulo}>
      {movil ? (
        <Box component="ul" aria-labelledby={idTitulo} sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {reembolsos.map((r) => (
            <Box component="li" key={r.id} sx={{ borderTop: 1, borderColor: 'hairline', py: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}><span>{r.concepto}{r.titularNombre ? ` · ${r.titularNombre}` : ''}</span><Box component="span" sx={{ ...MONO, whiteSpace: 'nowrap' }}>{formatoMoneda(r.montoCentavos)}</Box></Box>
              <Box sx={{ color: 'text.secondary', fontSize: 13 }}>{r.hora} · {METODO_REEMBOLSO[r.metodo]} · {quien(r)}</Box>
            </Box>
          ))}
        </Box>
      ) : <Desplazable nombre="Devoluciones del día">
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
                <Box component="td" sx={{ ...MONO, whiteSpace: 'nowrap' }}>{r.hora}</Box>
                <td>
                  {r.concepto}{r.titularNombre ? ` · ${r.titularNombre}` : ''}
                  <Typography component="span" sx={{ display: 'block', fontSize: 13, color: 'text.secondary' }}>{quien(r)}</Typography>
                </td>
                <td>{METODO_REEMBOLSO[r.metodo]}</td>
                <Box component="td" sx={{ ...NUM, textAlign: 'right !important' }}>{formatoMoneda(r.montoCentavos)}</Box>
              </tr>
            ))}
          </tbody>
        </Box>
      </Desplazable>}
      <Nota>Solo el efectivo resta del esperado en caja. Se registran al aprobar la solicitud{reembolsos.some((r) => r.tipo === 'sobrante') && ' o al cobrar de nuevo'}; no se capturan aquí.</Nota>
      {/* T-0 019 (frame 08): la devolución de lo pagado en línea no sale de la caja. El enlace, solo para quien ve Pagos en línea (`ROLES_PAGO_VER`). */}
      <Nota>
        Solo lo que salió de la caja; la devolución de lo pagado en línea está en{' '}
        {veLosPagos ? <Link component={EnlaceRuta} to={RUTA_PAGOS_EN_LINEA}>Pagos en línea</Link> : 'Pagos en línea'}.
      </Nota>
    </Panel>
  )
}

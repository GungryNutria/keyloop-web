import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import type { UseQueryResult } from '@tanstack/react-query'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { formatoFecha, formatoHora } from '../../lib/formato'
import { CapturaDelCierre, filasDelFlujo } from './CapturaDelCierre'
import type { CierreDia } from './cierre'
import { DiaCerrado } from './DiaCerrado'
import { EstadoDelDia } from './Etiquetas'
import { Flujo } from './Flujo'

const ID_TITULO = 'cierre-del-dia'
const enfocarTitulo = () => setTimeout(() => document.getElementById(ID_TITULO)?.focus())

/** Un día sin cierre propio anterior al último cierre: solo lectura, no se cierra (spec/02, "fuera de orden"). */
function FueraDeOrden({ d, privada }: { d: CierreDia; privada: string }) {
  const antesDelPrimero = d.primerCierreFecha !== null && d.fecha < d.primerCierreFecha
  return (
    <>
      <Box role="note" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, px: 2, py: 1.5, mb: 3 }}>
        <Typography>
          {antesDelPrimero
            ? `Este día es anterior al primer cierre de ${privada} (${formatoFecha(d.primerCierreFecha!)}). No se cierra: sus movimientos quedaron antes del saldo inicial que capturó el administrador.`
            : `Este día no se cerró y ya hay un cierre posterior (${formatoFecha(d.ultimoCierreFecha!)}). Sus movimientos se sumaron al saldo arrastrado.`}
        </Typography>
      </Box>
      <Flujo filas={filasDelFlujo(d, null)} />
    </>
  )
}

/**
 * Panel "Cierre del día" de `/corte` (spec 011, frames 06 a 13), solo para supervisor y administrador (Q4). La consulta la hace
 * `Corte`, que también usa el estado del día para el encabezado y para bloquear el alta de gastos en un día cerrado (Q3).
 */
export function CierreDelDia({ consulta, privada, privadaId, admin, zona }: {
  consulta: UseQueryResult<CierreDia>
  privada: string
  privadaId: string | undefined
  admin: boolean
  zona: string
}) {
  const d = consulta.data
  const cerrado = d?.estado === 'cerrado'
  const refrescar = async () => (await consulta.refetch()).data

  return (
    <Panel aria-label="Cierre del día">
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Typography id={ID_TITULO} tabIndex={-1} variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700, outline: 'none' }}>Cierre del día</Typography>
        {d && (cerrado ? <EstadoDelDia cerrado /> : (
          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>Cifras en vivo · {formatoHora(new Date(consulta.dataUpdatedAt), zona)}</Typography>
            <Button variant="text" onClick={() => void consulta.refetch()} sx={{ minHeight: { xs: 44, md: 32 } }}>Actualizar</Button>
          </Box>
        ))}
      </Box>
      {consulta.isPending ? <Cargando filas={6} />
        : consulta.isError ? <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} />
        : d!.estado === 'cerrado' ? <DiaCerrado d={d!} privadaId={privadaId} admin={admin} zona={zona} />
        : d!.estado === 'fueraDeOrden' ? <FueraDeOrden d={d!} privada={privada} />
        : <CapturaDelCierre key={d!.fecha} d={d!} privada={privada} privadaId={privadaId} admin={admin} onRefrescar={refrescar} onCerrado={enfocarTitulo} />}
    </Panel>
  )
}

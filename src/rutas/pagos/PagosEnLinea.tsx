import CheckIcon from '@mui/icons-material/Check'
import ErrorIcon from '@mui/icons-material/ErrorOutlineOutlined'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import MenuItem from '@mui/material/MenuItem'
import Pagination from '@mui/material/Pagination'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { Ruta } from '../../componentes/Ruta'
import { type SesionVista } from '../../sesion/sesion'
import { Activacion } from './Activacion'
import { usePagosEnLinea, type FiltrosPagos } from './datos'
import { ListaDePagos } from './ListaDePagos'
import { estadoDelBarrido, FILTRO_INICIAL, FILTROS, textoDelPie, textoSinPagos, type Barrido, type Filtro } from './textos'

/** El estado de la conciliación con Openpay: aviso rojo con qué hacer si está atrasada; si no, una línea discreta. */
function EstadoDeConciliacion({ barrido }: { barrido: Barrido }) {
  const e = estadoDelBarrido(barrido)
  if (!e) return null
  if (!e.atrasado) return <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{e.texto}</Typography>
  return (
    <Box role="alert" sx={{ display: 'flex', gap: 1.5, border: 2, borderColor: 'error.main', borderRadius: 1.5, bgcolor: 'background.paper', px: 3, py: 2, mb: 2 }}>
      <ErrorIcon color="error" fontSize="small" aria-hidden="true" sx={{ mt: '2px' }} />
      <Box>
        <Typography sx={{ fontWeight: 700, color: 'error.main' }}>{e.texto}</Typography>
        <Typography variant="body2">{e.queHacer}</Typography>
      </Box>
    </Box>
  )
}

/**
 * Spec 020 F2 (T-7; diseño 020-f2, frame 12): «Pagos en línea» del supervisor y el administrador (`pago.ver`). Por omisión, «Con alerta»
 * de la privada activa. Cada alerta dice qué hacer y se resuelve con motivo; el administrador enciende o apaga el Pagar de la privada.
 */
export function PagosEnLinea({ sesion }: { sesion: SesionVista }) {
  const activa = sesion.privadaActiva
  const [filtros, setFiltros] = useState<FiltrosPagos>({ filtro: FILTRO_INICIAL, privadaId: activa?.id, desde: '', hasta: '', pagina: 1 })
  const cambiar = (c: Partial<FiltrosPagos>) => setFiltros((f) => ({ ...f, pagina: 1, ...c }))
  const lista = usePagosEnLinea(filtros)
  const datos = lista.data
  const admin = sesion.usuario.rol === 'administrador'
  const nombre = filtros.privadaId ? (sesion.privadas.find((p) => p.id === filtros.privadaId)?.nombre ?? activa?.nombre ?? '') : 'todas tus privadas'
  const deLaActiva = datos?.privadas.find((p) => p.privadaId === activa?.id)
  const paginas = datos ? Math.max(1, Math.ceil(datos.total / datos.tamano)) : 1

  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Pagos en línea' }]} />
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 3, flexWrap: 'wrap' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h1" component="h1">Pagos en línea · {nombre}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
            Pagos con tarjeta desde el portal del residente (Openpay). Revisa las alertas cada día durante el piloto.
          </Typography>
        </Box>
        {admin && datos && deLaActiva && activa && <Activacion privada={activa.nombre} activo={deLaActiva.activo} pagarDisponible={datos.pagarDisponible} />}
      </Box>

      {datos && <EstadoDeConciliacion barrido={datos.barrido} />}

      <Box role="group" aria-label="Filtrar pagos" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 2 }}>
        {FILTROS.map((f) => {
          const elegido = f.valor === filtros.filtro
          const etiqueta = f.valor === 'con_alerta' && datos ? `${f.etiqueta} (${datos.alertasAbiertas})` : f.etiqueta
          return (
            <Chip key={f.valor} label={etiqueta} clickable aria-pressed={elegido} color={elegido ? 'primary' : 'default'} variant={elegido ? 'filled' : 'outlined'}
              icon={elegido ? <CheckIcon aria-hidden="true" sx={{ fontSize: 18 }} /> : undefined} onClick={() => cambiar({ filtro: f.valor as Filtro })}
              sx={{ height: { xs: 44, md: 32 }, fontSize: 14, px: 1 }} />
          )
        })}
      </Box>
      <Box sx={{ display: 'flex', gap: 3, mb: 3, flexWrap: 'wrap' }}>
        {sesion.privadas.length > 1 && (
          <Box sx={{ width: { xs: '100%', sm: 240 } }}>
            <Campo etiqueta="Privada" select value={filtros.privadaId ?? ''} onChange={(e) => cambiar({ privadaId: e.target.value || undefined })}>
              {sesion.privadas.map((p) => <MenuItem key={p.id} value={p.id}>{p.nombre}{p.id === activa?.id ? ' (activa)' : ''}</MenuItem>)}
              <MenuItem value="">Todas mis privadas</MenuItem>
            </Campo>
          </Box>
        )}
        <Box sx={{ width: { xs: 'calc(50% - 6px)', sm: 170 } }}>
          <Campo etiqueta="Desde" type="date" value={filtros.desde} onChange={(e) => cambiar({ desde: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        </Box>
        <Box sx={{ width: { xs: 'calc(50% - 6px)', sm: 170 } }}>
          <Campo etiqueta="Hasta" type="date" value={filtros.hasta} onChange={(e) => cambiar({ hasta: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        </Box>
      </Box>

      {lista.isPending && <Cargando />}
      {lista.isError && <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} />}
      {datos && (datos.items.length === 0 ? (
        <Panel><Typography role="status" color="text.secondary">{textoSinPagos(filtros.filtro)}</Typography></Panel>
      ) : (
        <>
          <ListaDePagos pagos={datos.items} conPrivada={!filtros.privadaId} />
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3, flexWrap: 'wrap', mt: 2 }}>
            <Typography role="status" variant="body2" color="text.secondary">{textoDelPie(filtros.filtro, datos.total)}</Typography>
            {paginas > 1 && (
              <Pagination aria-label="Páginas de pagos en línea" count={paginas} page={filtros.pagina} color="primary" onChange={(_, n) => setFiltros((f) => ({ ...f, pagina: n }))} />
            )}
          </Box>
        </>
      ))}
    </>
  )
}

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { EstadoAdministrativo, EstadoCobranza } from '../../componentes/Indicadores'
import { Panel } from '../../componentes/Panel'
import { Ruta } from '../../componentes/Ruta'
import { formatoMes } from '../../lib/formato'
import { exigir } from '../../sesion/sesion'
import { TIPO_TITULAR, type Ficha } from './datos'
import { CuotaDeLaCasa, titularesCubiertos } from './CuotaDeLaCasa'
import { CubiertoPorCasa } from '../../componentes/CubiertoPorCasa'
import { useConfiguracion } from '../configuracion/datos'
import { suspendidoVigente } from '../../lib/estadoCobranza'
import { useSesion } from '../../sesion/sesion'
import { useSuspensionesPendientes } from '../solicitudes/datos'
import { AccionEstadoCasa } from './AccionEstadoCasa'

// Captura 12: la unidad con sus titulares y los TAGs ligados. Aquí no se cobra: se cobra desde el titular.
export function FichaUnidad() {
  const { id = '' } = useParams()
  const unidad = useQuery({ queryKey: ['unidad', id], queryFn: () => exigir(api.GET('/api/v1/unidades/{id}', { params: { path: { id } } })) })
  // La tira de la casa (spec 008) necesita el periodo en curso; en una privada por TAG no se espera a la configuración.
  const config = useConfiguracion()
  const rol = useSesion().data?.usuario.rol
  const pendientes = useSuspensionesPendientes()
  if (unidad.isPending || (unidad.data?.casa && config.isPending)) return <Cargando />
  if (unidad.isError) return <ErrorConReintento error={unidad.error} onReintentar={() => void unidad.refetch()} />
  const u = unidad.data
  const residentes = u.titulares.filter((t) => t.estado === 'activo' && t.tipo === 'residente')
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4 }}>
      <Box>
        <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, { etiqueta: u.clave }]} />
        <Typography variant="h1" component="h1">{u.clave}</Typography>
        <Typography sx={{ color: 'text.secondary' }}>{u.calle}{u.edificio ? `, ${u.edificio}` : ''}, {u.interior}</Typography>
      </Box>
      {u.casa && config.data && (
        <CuotaDeLaCasa casa={u.casa} hoy={config.data.periodoEnCurso} conClave={false} titulares={titularesCubiertos(u)} cierre="Se cobra desde la ficha de cualquiera de sus residentes."
          pendiente={pendientes.casas.has(u.casa.unidadId)}
          // Al reanudar se va al cobro del primer residente activo con TAGs cubiertos o, si ninguno tiene, del primer residente activo (spec 036:
          // mientras haya uno, la casa solo se reanuda cobrando).
          accionEstado={<AccionEstadoCasa casa={u.casa} supervisa={rol === 'supervisor' || rol === 'administrador'} directo={rol === 'administrador'} pendiente={pendientes.casas.has(u.casa.unidadId)}
            periodoEnCurso={config.data.periodoEnCurso} tags={titularesCubiertos(u).length}
            titularId={(residentes.find((t) => t.tags.some((g) => g.cubiertoPorCasa)) ?? residentes[0])?.id ?? null} />} />
      )}
      {u.titulares.length === 0 && <Typography sx={{ color: 'text.secondary' }}>Esta unidad todavía no tiene titulares.</Typography>}
      {u.titulares.map((t) => (
        <Panel key={t.id} titulo={`${t.nombre} · ${TIPO_TITULAR[t.tipo as Ficha['tipo']] ?? t.tipo}${t.estado === 'baja' ? ' · dado de baja' : ''}`}>
          <Typography component={Link} to={`/titular/${t.id}`} sx={{ display: 'inline-flex', alignItems: 'center', minHeight: { xs: 44, md: 0 }, mb: 2 }}>Abrir ficha del titular</Typography>
          {t.tags.map((g) => (
            <Box key={g.id} sx={{ display: 'flex', gap: 3, alignItems: 'center', py: 1, flexWrap: 'wrap' }}>
              <span style={{ fontFamily: "'Atkinson Hyperlegible Mono', monospace" }}>{g.numero}</span>
              {/* Spec 008 (P-1) y 017 (UX-W2-1): el TAG sin cobro lleva su marco "Sin cobro" en lugar de la píldora. */}
              <EstadoCobranza estado={g.estadoCobranza} suspension={g.suspension} suspendido={suspendidoVigente(g.suspendido)} sinCobro={g.sinCobro} />
              <EstadoAdministrativo estado={g.estadoAdmin} />
              <span>{g.pagadoHasta ? `Pagado hasta ${formatoMes(g.pagadoHasta)}` : 'Sin pagos'}</span>
              {g.cubiertoPorCasa && <CubiertoPorCasa />}
            </Box>
          ))}
        </Panel>
      ))}
    </Box>
  )
}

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

// Captura 12: la unidad con sus titulares y los TAGs ligados. Aquí no se cobra: se cobra desde el titular.
export function FichaUnidad() {
  const { id = '' } = useParams()
  const unidad = useQuery({ queryKey: ['unidad', id], queryFn: () => exigir(api.GET('/api/v1/unidades/{id}', { params: { path: { id } } })) })
  // La tira de la casa (spec 008) necesita el periodo en curso; en una privada por TAG no se espera a la configuración.
  const config = useConfiguracion()
  if (unidad.isPending || (unidad.data?.casa && config.isPending)) return <Cargando />
  if (unidad.isError) return <ErrorConReintento error={unidad.error} onReintentar={() => void unidad.refetch()} />
  const u = unidad.data
  return (
    <Box sx={{ display: 'grid', gap: 4, maxWidth: 900 }}>
      <Box>
        <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, { etiqueta: u.clave }]} />
        <Typography variant="h1" component="h1">{u.clave}</Typography>
        <Typography color="text.secondary">{u.calle}{u.edificio ? `, ${u.edificio}` : ''}, {u.interior}</Typography>
      </Box>
      {u.casa && config.data && (
        <CuotaDeLaCasa casa={u.casa} hoy={config.data.periodoEnCurso} conClave={false} titulares={titularesCubiertos(u)} cierre="Se cobra desde la ficha de cualquiera de sus residentes." />
      )}
      {u.titulares.length === 0 && <Typography color="text.secondary">Esta unidad todavía no tiene titulares.</Typography>}
      {u.titulares.map((t) => (
        <Panel key={t.id} titulo={`${t.nombre} · ${TIPO_TITULAR[t.tipo as Ficha['tipo']] ?? t.tipo}${t.estado === 'baja' ? ' · dado de baja' : ''}`}>
          <Typography component={Link} to={`/titular/${t.id}`} sx={{ display: 'inline-flex', alignItems: 'center', minHeight: { xs: 44, md: 0 }, mb: 2 }}>Abrir ficha del titular</Typography>
          {t.tags.map((g) => (
            <Box key={g.id} sx={{ display: 'flex', gap: 3, alignItems: 'center', py: 1, flexWrap: 'wrap' }}>
              <span style={{ fontFamily: "'Atkinson Hyperlegible Mono', monospace" }}>{g.numero}</span>
              <EstadoCobranza estado={g.estadoCobranza} />
              <EstadoAdministrativo estado={g.estadoAdmin} />
              <span>{g.pagadoHasta ? `Pagado hasta ${formatoMes(g.pagadoHasta)}` : 'Sin pagos'}</span>
              {g.cubiertoPorCasa && <CubiertoPorCasa />}
              {/* Spec 008 (P-1): en una casa, el TAG sin cobro no lo cubre la cuota; se dice con su marco, sin la etiqueta. */}
              {u.casa && g.sinCobro && <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', height: 24, px: 1.5, borderRadius: '2px', fontSize: 13, fontWeight: 600, color: 'text.secondary', border: 1, borderColor: 'text.secondary' }}>Sin cobro</Box>}
            </Box>
          ))}
        </Panel>
      ))}
    </Box>
  )
}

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

// Captura 12: la unidad con sus titulares y los TAGs ligados. Aquí no se cobra: se cobra desde el titular.
export function FichaUnidad() {
  const { id = '' } = useParams()
  const unidad = useQuery({ queryKey: ['unidad', id], queryFn: () => exigir(api.GET('/api/v1/unidades/{id}', { params: { path: { id } } })) })
  if (unidad.isPending) return <Cargando />
  if (unidad.isError) return <ErrorConReintento error={unidad.error} onReintentar={() => void unidad.refetch()} />
  const u = unidad.data
  return (
    <Box sx={{ display: 'grid', gap: 4, maxWidth: 900 }}>
      <Box>
        <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, { etiqueta: u.clave }]} />
        <Typography variant="h1" component="h1">{u.clave}</Typography>
        <Typography color="text.secondary">{u.calle}{u.edificio ? `, ${u.edificio}` : ''}, {u.interior}</Typography>
      </Box>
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
            </Box>
          ))}
        </Panel>
      ))}
    </Box>
  )
}

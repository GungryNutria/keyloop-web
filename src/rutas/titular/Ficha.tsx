import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { EstadoAdministrativo, EstadoCobranza } from '../../componentes/Indicadores'
import { Panel } from '../../componentes/Panel'
import { Tecla } from '../../componentes/Tecla'
import { TiraDeMeses } from '../../componentes/TiraDeMeses'
import { formatoFechaHora, formatoMes, formatoMoneda } from '../../lib/formato'
import { mesDeHoy } from '../../lib/meses'
import { useAtajo } from '../shell/Shell'
import { entraEnLaCarga, TIPO_TITULAR, useFicha } from './datos'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

// Captura 11 (T-18, con la tira de meses de T-19). El cajero no ve Editar, Sacar ni Reintegrar (T-25).
export function FichaTitular() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const ficha = useFicha(id)
  const hoy = mesDeHoy()
  const puedeCobrar = !!ficha.data && ficha.data.estado === 'activo' && ficha.data.tags.some((t) => t.estadoAdmin === 'activo' && !t.sinCobro)
  // Sin esperar a que cargue la ficha: la pantalla de cobro trae su propia propuesta y avisa si no hay nada que cobrar.
  useAtajo('cobrar', () => { if (!ficha.data || puedeCobrar) navegar(`/titular/${id}/cobrar`) })

  if (ficha.isPending) return <Cargando />
  if (ficha.isError) return <ErrorConReintento error={ficha.error} onReintentar={() => void ficha.refetch()} />
  const f = ficha.data

  return (
    <Box sx={{ display: 'grid', gap: 4, maxWidth: 1100 }}>
      <Panel>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
          <Box>
            <Typography variant="h1" component="h1">{f.nombre}</Typography>
            <Typography color="text.secondary">
              {TIPO_TITULAR[f.tipo]}
              {f.unidad && <> · Unidad <Link to={`/unidad/${f.unidad.id}`}>{f.unidad.clave}</Link></>}
              {f.celular && <> · <span style={MONO}>{f.celular}</span></>}
              {f.estado === 'baja' && <> · <strong>Dado de baja{f.motivoBaja ? `: ${f.motivoBaja}` : ''}</strong></>}
            </Typography>
            {f.vehiculos.length > 0 && (
              <Typography>
                Vehículos: {f.vehiculos.map((v) => `${v.marcaModelo ?? 'Sin marca'} · ${v.placas}`).join('   ')}
              </Typography>
            )}
          </Box>
          <Box sx={{ display: 'flex', gap: 3, alignItems: 'flex-start' }}>
            <Button variant="contained" disabled={!puedeCobrar} onClick={() => navegar(`/titular/${id}/cobrar`)} sx={{ gap: 2 }}>
              Cobrar <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>F2</Tecla>
            </Button>
          </Box>
        </Box>
      </Panel>

      <Panel titulo={`Sus TAGs (${f.tags.length}) · cada TAG se cobra y cambia de estado por separado`}>
        {f.tags.length === 0 ? (
          <Typography color="text.secondary">Este titular no tiene TAGs.</Typography>
        ) : (
          <Table aria-label="TAGs del titular">
            <TableHead>
              <TableRow>
                <TableCell>TAG</TableCell>
                <TableCell>Estado de cobranza y administrativo</TableCell>
                <TableCell>Pagado hasta</TableCell>
                <TableCell>Atraso</TableCell>
                <TableCell>Próxima carga</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {f.tags.map((t) => (
                <TableRow key={t.id} sx={{ height: 48 }}>
                  <TableCell sx={MONO}>{t.numero}</TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                      <EstadoCobranza estado={t.estadoCobranza} />
                      <EstadoAdministrativo estado={t.estadoAdmin} />
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <span>{t.pagadoHasta ? formatoMes(t.pagadoHasta) : 'Sin pagos'}</span>
                      <TiraDeMeses pagadoHasta={t.pagadoHasta} hoy={hoy} estado={t.estadoCobranza} />
                    </Box>
                  </TableCell>
                  <TableCell>{t.mesesAtraso > 0 ? `${t.mesesAtraso} ${t.mesesAtraso === 1 ? 'mes' : 'meses'} de atraso` : 'Al corriente'}</TableCell>
                  <TableCell>{entraEnLaCarga(t) ? 'Entra en la carga' : 'Sale de la carga'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>

      <Panel titulo="Últimos tickets">
        {f.ultimosTickets.length === 0 ? (
          <Typography color="text.secondary">Todavía no hay tickets.</Typography>
        ) : (
          <Table aria-label="Últimos tickets">
            <TableHead>
              <TableRow>
                <TableCell>Folio</TableCell>
                <TableCell>Fecha</TableCell>
                <TableCell align="right">Total</TableCell>
                <TableCell>Estado</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {f.ultimosTickets.map((t) => (
                <TableRow key={t.id}>
                  <TableCell sx={MONO}>{t.folio ?? 'En espera'}</TableCell>
                  <TableCell>{formatoFechaHora(t.creadoEn)}</TableCell>
                  <TableCell align="right" sx={MONO}>{formatoMoneda(t.totalCentavos)}</TableCell>
                  <TableCell>{t.estado === 'vigente' ? 'Vigente' : t.estado === 'anulado' ? 'Anulado' : t.estado}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
    </Box>
  )
}

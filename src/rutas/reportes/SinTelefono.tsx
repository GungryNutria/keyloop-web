import Typography from '@mui/material/Typography'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Link from '@mui/material/Link'
import { useQuery } from '@tanstack/react-query'
import { Link as EnlaceRuta } from 'react-router-dom'
import { api } from '../../api/cliente'
import { Cargando, ErrorConReintento, SinPermiso } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { Ruta } from '../../componentes/Ruta'
import { ListaDeTarjetas, TarjetaDeLista } from '../../componentes/Tarjetas'
import { useBajoSm } from '../../lib/medidas'
import { exigir, type SesionVista } from '../../sesion/sesion'
import { TIPO_TITULAR } from '../titular/datos'

// REQ-16 (spec 003, FX-6 paso 4): los titulares que todavía no tienen teléfono real, para completarlos desde su ficha.
export function SinTelefono({ sesion }: { sesion: SesionVista }) {
  const permitido = sesion.usuario.rol === 'supervisor' || sesion.usuario.rol === 'administrador'
  const movil = useBajoSm()
  const lista = useQuery({ queryKey: ['sin-telefono', sesion.privadaActiva?.id], enabled: permitido, queryFn: () => exigir(api.GET('/api/v1/titulares/sin-telefono')) })
  if (!permitido) return <SinPermiso pantalla="Titulares sin teléfono" quien="del supervisor y el administrador" rol={sesion.usuario.rol} />
  const privada = sesion.privadaActiva?.nombre ?? ''
  const n = lista.data?.length ?? 0

  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Reportes', a: '/reportes' }, { etiqueta: 'Titulares sin teléfono' }]} />
      <Typography variant="h1" component="h1">Titulares sin teléfono</Typography>
      {lista.data && <Typography role="status" variant="body2" color="text.secondary" sx={{ mb: 3 }}>{n === 0 ? `Todos los titulares de ${privada} tienen teléfono` : `${n} ${n === 1 ? 'titular sin teléfono' : 'titulares sin teléfono'}`}</Typography>}
      {lista.isPending && <Cargando />}
      {lista.isError && <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} />}
      {lista.data && n > 0 && (movil ? (
        <ListaDeTarjetas etiqueta="Titulares sin teléfono">
          {lista.data.map((t) => (
            <TarjetaDeLista
              key={t.id}
              titulo={t.nombre}
              pares={[['Tipo', TIPO_TITULAR[t.tipo]], ['Unidad', t.unidad?.clave ?? '—'], ['Acceso', <Link key="f" component={EnlaceRuta} to={`/titular/${t.id}`} aria-label={`Abrir la ficha de ${t.nombre}`}>Abrir ficha ›</Link>]]}
            />
          ))}
        </ListaDeTarjetas>
      ) : (
        <Panel>
          <Table aria-label="Titulares sin teléfono">
            <TableHead>
              <TableRow><TableCell>Nombre</TableCell><TableCell>Tipo</TableCell><TableCell>Unidad</TableCell><TableCell>Acceso</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {lista.data.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>{t.nombre}</TableCell>
                  <TableCell>{TIPO_TITULAR[t.tipo]}</TableCell>
                  <TableCell>{t.unidad?.clave ?? '—'}</TableCell>
                  <TableCell><Link component={EnlaceRuta} to={`/titular/${t.id}`} aria-label={`Abrir la ficha de ${t.nombre}`}>Abrir ficha ›</Link></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      ))}
    </>
  )
}

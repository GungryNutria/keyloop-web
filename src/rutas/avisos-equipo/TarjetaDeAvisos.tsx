import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { Link } from 'react-router-dom'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import type { SesionVista } from '../../sesion/sesion'
import { Ir, Tarjeta } from '../inicio/piezas'
import { COMO_SE_ESCRIBIO } from './Cuerpo'
import { useAvisosDelEquipo, useMisAvisos } from './datos'
import { hastaCuando, paraQuien } from './textos'

/** Inicio: los vigentes, aunque ya se hayan entendido. El administrador ve los de todos los roles, y de aquí publica y retira. */
export function TarjetaDeAvisos({ sesion, hoy, zona }: { sesion: SesionVista; hoy: string | undefined; zona: string | undefined }) {
  const administra = sesion.usuario.rol === 'administrador'
  const mios = useMisAvisos(sesion, { activa: !administra })
  const todos = useAvisosDelEquipo(sesion, administra)
  const consulta = administra ? todos : mios
  const avisos = administra ? todos.data?.filter((a) => a.estado === 'vigente') : mios.data?.avisos
  return (
    <Tarjeta titulo="Avisos al equipo" marca={administra && <Button component={Link} to="/avisos-equipo/nuevo" variant="contained" sx={{ minHeight: { xs: 44, md: 36 } }}>Nuevo aviso</Button>}>
      {!avisos ? (consulta.isError ? <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} /> : <Cargando />) : avisos.length === 0 ? (
        <Typography sx={{ color: 'text.secondary' }}>{administra ? 'No hay avisos publicados. El que publiques le sale a tu equipo en la pantalla que tenga abierta.' : 'Sin avisos por ahora.'}</Typography>
      ) : (
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {avisos.map((a) => (
            <Box component="li" key={a.id} sx={{ '& + &': { borderTop: 1, borderColor: 'hairline', mt: 3, pt: 3 } }}>
              <Typography sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{a.titulo}</Typography>
              <Typography sx={COMO_SE_ESCRIBIO}>{a.texto}</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5, overflowWrap: 'anywhere' }}>{administra ? `Para: ${paraQuien(a.roles)}` : a.autor} · {hastaCuando(a.fin, hoy, zona)}</Typography>
            </Box>
          ))}
        </Box>
      )}
      {administra && avisos && <Box sx={{ mt: 3 }}><Ir a="/avisos-equipo">{avisos.length ? 'Ver programados y anteriores' : 'Ver los anteriores'}</Ir></Box>}
    </Tarjeta>
  )
}

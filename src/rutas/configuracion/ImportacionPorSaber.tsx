import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { Panel } from '../../componentes/Panel'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from './datos'

/** `GET /importaciones/:id` los manda, pero su `openapi.json` no los declara. */
interface ConEstado { estado?: string; archivoNombre?: string }

const CADA = 10_000

/**
 * Cómo terminó la importación que se estaba guardando al recargar. Todo se guarda en una transacción, así que hasta el final la API responde `vista_previa`,
 * lo mismo que si no se guardó: solo se afirma que quedó guardada; lo demás no se sabe.
 */
export function ImportacionPorSaber({ id, privada, onVista }: { id: string; privada: string; onVista: () => void }) {
  const q = useQuery({
    queryKey: ['importacion', id], networkMode: 'always', gcTime: 0,
    // La respuesta trae la vista previa entera: solo se conserva esto.
    queryFn: async () => {
      const { estado, archivoNombre } = (await exigir(api.GET('/api/v1/importaciones/{id}', { params: { path: { id } } }))) as ConEstado
      return { guardada: estado === 'confirmada', archivo: archivoNombre }
    },
    refetchInterval: ({ state }) => (state.data && !state.data.guardada ? CADA : false),
  })
  // De otra privada: aquí no hay nada que decir.
  if (q.error instanceof ErrorDeApi && q.error.estado === 404) return null
  const archivo = q.data?.archivo ? `«${q.data.archivo}»` : 'el archivo'
  return (
    <Panel titulo="Tu última importación" destacado>
      <Box role="status">
        {q.isPending && <Typography>Revisando si se guardó…</Typography>}
        {q.data?.guardada && <Typography>Sí se guardó {archivo} en {privada}.</Typography>}
        {q.data && !q.data.guardada && <Typography>No sabemos si se guardó {archivo}: puede seguir guardándose o no haberse guardado. En cuanto quede guardado, aquí lo verás.</Typography>}
      </Box>
      {q.error && <Typography role="alert" color="error">No se pudo revisar si se guardó. {mensajeDe(q.error)}</Typography>}
      {q.data?.guardada && <Button variant="outlined" onClick={onVista} sx={{ mt: 2 }}>Entendido</Button>}
      {q.error && <Button variant="outlined" onClick={() => void q.refetch()} sx={{ mt: 2 }}>Revisar otra vez</Button>}
    </Panel>
  )
}

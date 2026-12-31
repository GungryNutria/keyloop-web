import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import { cabecerasDeSondeo, useSondeoDe } from '../../api/sondeo'
import { Panel } from '../../componentes/Panel'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from './datos'

const CADA = 10_000

/**
 * Cómo terminó la importación que se estaba guardando al recargar. Todo se guarda en una transacción, así que hasta el final la API responde `vista_previa`,
 * lo mismo que si no se guardó: solo se afirma que quedó guardada; lo demás no se sabe.
 */
export function ImportacionPorSaber({ id, privada, onVista }: { id: string; privada: string; onVista: () => void }) {
  const q = useQuery({
    queryKey: ['importaciones', id], networkMode: 'always', gcTime: 0,
    // La lista y no `/importaciones/:id`, que trae la vista previa entera.
    queryFn: async (contexto) => {
      const esta = (await exigir(api.GET('/api/v1/importaciones', { headers: cabecerasDeSondeo(contexto) }))).find((x) => x.id === id)
      return esta ? { guardada: esta.estado === 'confirmada', archivo: esta.archivoNombre } : null
    },
  })
  useSondeoDe(q, q.data && !q.data.guardada ? CADA : undefined)
  // De otra privada: aquí no hay nada que decir.
  if (q.data === null) return null
  const archivo = q.data && `«${q.data.archivo}»`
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

import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import { exigir, type SesionVista } from '../../sesion/sesion'

/** `GET /tickets/mi-resumen` (spec 056, E3): siempre lo de quien está en sesión. Lo leen «Mis tickets» y «Mi ritmo»; se pide una vez. */
export const useMiResumen = (sesion: SesionVista) =>
  useQuery({
    queryKey: ['tickets', 'mi-resumen', sesion.usuario.id, sesion.privadaActiva?.id],
    enabled: !!sesion.privadaActiva,
    refetchOnWindowFocus: true,
    queryFn: () => exigir(api.GET('/api/v1/tickets/mi-resumen')),
  })

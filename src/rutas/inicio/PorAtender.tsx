import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { Link } from 'react-router-dom'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import type { SesionVista } from '../../sesion/sesion'
import { useCorteDeHoy } from '../corte/datos'
import { useConsultaDeAlertas } from '../pagos/datos'
import { useSolicitudes } from '../solicitudes/datos'
import { Tarjeta } from './piezas'
import { pendienteDeAlertas, pendienteDeCorte, pendienteDeSolicitudes } from './textos'

/** Supervisor y administrador. Las tres consultas son las del corte y las del menú: comparten caché, así que dicen lo mismo y no se piden dos veces. */
export function PorAtender({ sesion }: { sesion: SesionVista }) {
  const corte = useCorteDeHoy(sesion.privadaActiva?.id)
  const solicitudes = useSolicitudes({ estado: 'pendiente' })
  const alertas = useConsultaDeAlertas(sesion)
  const consultas = [corte, solicitudes, alertas]
  const fallidas = consultas.filter((c) => c.isError)
  const cosas = [pendienteDeCorte(corte.data), pendienteDeSolicitudes(solicitudes.data?.items), pendienteDeAlertas(alertas.data?.alertasAbiertas)].filter((x) => x !== null)

  return (
    <Tarjeta titulo="Por atender">
      {consultas.some((c) => c.isPending) ? <Cargando /> : (
        <>
          {cosas.length > 0 && (
            <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, mx: -4, mb: fallidas.length ? 3 : -4 }}>
              {cosas.map((c) => (
                <Box component="li" key={c.a} sx={{ borderTop: 1, borderColor: 'hairline' }}>
                  <Box component={Link} to={c.a} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, px: 4, py: 2, minHeight: 56, color: 'text.primary', textDecoration: 'none', '&:hover': { bgcolor: 'background.default' }, '&:focus-visible': { outlineOffset: -2 } }}>
                    <span>
                      <Box component="span" sx={{ fontWeight: 600, display: 'block' }}>{c.titulo}</Box>
                      <Typography component="span" variant="body2" sx={{ color: 'text.secondary' }}>{c.detalle}</Typography>
                    </span>
                    <ChevronRightIcon aria-hidden="true" sx={{ color: 'text.secondary' }} />
                  </Box>
                </Box>
              ))}
            </Box>
          )}
          {/* Con algo sin leer no se dice «Nada pendiente»: no se sabe. */}
          {fallidas[0]
            ? <ErrorConReintento error={fallidas[0].error} onReintentar={() => { for (const c of fallidas) void c.refetch() }} />
            : cosas.length === 0 && <Typography sx={{ color: 'text.secondary' }}>Nada pendiente: no hay días sin cerrar, solicitudes ni alertas.</Typography>}
        </>
      )}
    </Tarjeta>
  )
}

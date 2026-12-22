import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useNavigate } from 'react-router-dom'
import { useBajoSm } from '../../lib/medidas'
import type { SesionVista } from '../../sesion/sesion'
import { useAccesoPadres, useConfiguracion } from '../configuracion/datos'
import { avisoDeCarga } from './avisoDeCarga'
import { generaCargas } from './corteDelPeriodo'
import { useHistorialDeCargas } from './datos'

type Donde = 'caja' | 'carga'

/**
 * Aviso de la carga en Caja y en Carga al panel: el del día de corte (spec 017, W-4; UX-W4-1..3) y el del acceso de padres (spec 028).
 * Informativo, sin botón de cerrar ni live region. Los que piden generar desaparecen solos al generar una carga. Si la configuración
 * falla no se muestra nada; si falla GET /cargas o el acceso, se avisa con lo que haya.
 */
export function AvisoDeCorte({ sesion, en }: { sesion: SesionVista; en: Donde }) {
  const rol = sesion.usuario.rol
  const genera = generaCargas(rol)
  const config = useConfiguracion()
  const acceso = useAccesoPadres()
  // El cajero no pide GET /cargas.
  const cargas = useHistorialDeCargas(genera)
  const movil = useBajoSm()
  const navegar = useNavigate()
  // Se espera a todo lo que decide cuál aviso va: si no, uno se cambiaría por otro a la vista.
  if (!config.data || acceso.isPending || (genera && cargas.isPending)) return null
  const aviso = avisoDeCarga({ rol, hoy: config.data.hoy, corte: config.data.corteDelPeriodo, zona: config.data.zonaHoraria, cargas: cargas.data, acceso: acceso.data })
  if (!aviso) return null

  return (
    <Box
      role="region"
      aria-label="Carga del periodo"
      sx={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: { xs: 'wrap', sm: 'nowrap' }, columnGap: 4, rowGap: 2,
        bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderLeft: 4, borderLeftColor: 'primary.main', borderRadius: 1.5,
        py: 3, px: 4,
        ...(en === 'caja' ? { maxWidth: 720, mb: 6 } : { maxWidth: 1200, mb: 4 }),
      }}
    >
      <Box>
        <Typography sx={{ fontWeight: 700 }}>{aviso.titulo}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{aviso.detalle}{en === 'carga' && aviso.pideCarga ? ' Revisa el resumen y descarga.' : ''}</Typography>
        {/* /carga es solo escritorio: en el celular se dice dónde, sin botón. */}
        {en === 'caja' && movil && aviso.pideCarga && <Typography variant="body2" sx={{ color: 'text.secondary', mt: 3 }}>Descárgala desde una computadora, en Carga al panel.</Typography>}
      </Box>
      {en === 'caja' && !movil && aviso.pideCarga && <Button variant="outlined" onClick={() => navegar('/carga')} sx={{ flexShrink: 0 }}>Ir a Carga al panel</Button>}
    </Box>
  )
}

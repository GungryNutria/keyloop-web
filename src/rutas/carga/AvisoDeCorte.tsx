import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useNavigate } from 'react-router-dom'
import { formatoFecha } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
import type { SesionVista } from '../../sesion/sesion'
import { useConfiguracion } from '../configuracion/datos'
import { avisoDeCorte, generaCargas } from './corteDelPeriodo'
import { useHistorialDeCargas } from './datos'

type Donde = 'caja' | 'carga'

/**
 * Aviso del día de corte (spec 017, W-4; UX-W4-1..3): informativo, sin botón de cerrar ni live region. Desaparece solo al
 * generar una carga. Si la configuración o GET /cargas fallan, no se muestra nada.
 */
export function AvisoDeCorte({ sesion, en }: { sesion: SesionVista; en: Donde }) {
  // El cajero no pide GET /cargas.
  if (!generaCargas(sesion.usuario.rol)) return null
  return <Aviso sesion={sesion} en={en} />
}

function Aviso({ sesion, en }: { sesion: SesionVista; en: Donde }) {
  const config = useConfiguracion()
  const cargas = useHistorialDeCargas(true)
  const movil = useBajoSm()
  const navegar = useNavigate()
  if (!config.data) return null
  const aviso = avisoDeCorte({ rol: sesion.usuario.rol, hoy: config.data.hoy, corte: config.data.corteDelPeriodo, zona: config.data.zonaHoraria, cargas: cargas.data })
  if (!aviso) return null

  const ultima = aviso.ultimaCarga ? `la última carga es del ${formatoFecha(aviso.ultimaCarga)}.` : 'todavía no hay cargas.'
  const detalle = `El corte fue el ${formatoFecha(aviso.corte)} y ${ultima}${en === 'carga' ? ' Revisa el resumen y descarga.' : ''}`
  return (
    <Box
      role="region"
      aria-label="Carga del periodo"
      sx={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 4, rowGap: 2,
        bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderLeft: 4, borderLeftColor: 'primary.main', borderRadius: 1.5,
        py: 3, px: 4,
        ...(en === 'caja' ? { maxWidth: 720, mb: 6 } : { maxWidth: 1200, mb: 4 }),
      }}
    >
      <Box>
        <Typography sx={{ fontWeight: 700 }}>Ya puedes descargar la carga del periodo.</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{detalle}</Typography>
        {/* /carga es solo escritorio: en el celular se dice dónde, sin botón. */}
        {en === 'caja' && movil && <Typography variant="body2" sx={{ color: 'text.secondary', mt: 3 }}>Descárgala desde una computadora, en Carga al panel.</Typography>}
      </Box>
      {en === 'caja' && !movil && <Button variant="outlined" onClick={() => navegar('/carga')}>Ir a Carga al panel</Button>}
    </Box>
  )
}

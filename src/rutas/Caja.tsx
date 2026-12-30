import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Tecla } from '../componentes/Tecla'
import type { SesionVista } from '../sesion/sesion'
import { ResumenDeAvisos } from './avisos/ResumenDeAvisos'
import { AvisoDeCorte } from './carga/AvisoDeCorte'
import { BotonRetomar } from './preRegistro/Retomar'
import { useShell } from './shell/Shell'

// Pantalla de inicio de la caja: la búsqueda vacía con el foco puesto (FX-27, AC-UX-69).
// Los resultados y las fichas llegan con T-24. Arriba, el aviso del día de corte (spec 017, W-4) o el del acceso de padres (spec 028).
export function Caja({ sesion }: { sesion: SesionVista }) {
  const { enfocarBusqueda } = useShell()
  const navegar = useNavigate()
  useEffect(enfocarBusqueda, [enfocarBusqueda])

  return (
    <>
      <AvisoDeCorte sesion={sesion} en="caja" />
      <Typography variant="h1" component="h1" sx={{ mb: 2 }}>
        Caja
      </Typography>
      <Typography color="text.secondary" sx={{ maxWidth: 640 }}>
        Busca un titular, un TAG o un folio. Escribe el nombre, el TAG (completo o sus últimos 4 dígitos), las placas, el teléfono, la unidad (como
        UNO-B-204) o el folio. Enter abre el resultado.
      </Typography>
      <Button variant="text" onClick={() => navegar('/alta')} sx={{ mt: 2, gap: 2 }}>
        Dar de alta <Tecla>Alt N</Tecla>
      </Button>
      <BotonRetomar />
      {/* Spec 021 (D-6): debajo de lo de Caja, para no quitarle el foco a la búsqueda. */}
      <ResumenDeAvisos sesion={sesion} />
    </>
  )
}

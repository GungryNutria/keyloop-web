import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Tecla } from '../componentes/Tecla'
import type { SesionVista } from '../sesion/sesion'
import { ResumenDeAvisos } from './avisos/ResumenDeAvisos'
import { ListaDeTitulares } from './caja/ListaDeTitulares'
import { AvisoDeCorte } from './carga/AvisoDeCorte'
import { BotonRetomar } from './preRegistro/Retomar'
import { useShell } from './shell/Shell'

// La caja: la búsqueda vacía con el foco puesto (FX-27, AC-UX-69) y la lista de titulares (spec 056, E1). Arriba, el aviso del día de corte (spec 017, W-4) o el del acceso de padres (spec 028).
export function Caja({ sesion }: { sesion: SesionVista }) {
  const { enfocarBusqueda } = useShell()
  const navegar = useNavigate()
  useEffect(enfocarBusqueda, [enfocarBusqueda])

  return (
    <>
      <AvisoDeCorte sesion={sesion} en="caja" />
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3, mb: 3 }}>
        <Typography variant="h1" component="h1" sx={{ flexShrink: 0 }}>Caja</Typography>
        {/* Spec 051: retomar un pre-registro va junto a «Dar de alta». */}
        <Box sx={{ display: 'flex', flexWrap: 'wrap-reverse', justifyContent: 'flex-end', gap: 2 }}>
          <BotonRetomar />
          <Button variant="contained" onClick={() => navegar('/alta')} sx={{ gap: 2 }}>
            Dar de alta <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Alt N</Tecla>
          </Button>
        </Box>
      </Box>
      <ListaDeTitulares sesion={sesion} />
      {/* Spec 021 (D-6): debajo de lo de Caja, para no quitarle el foco a la búsqueda. */}
      <ResumenDeAvisos sesion={sesion} />
    </>
  )
}

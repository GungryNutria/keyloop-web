import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { useState, type ReactNode, type Ref } from 'react'
import { AvisoFiscal } from './piezas'

/** No se pudo saber si hay facturación (un 500 o un corte). No es lo mismo que estar apagada, así que se dice. */
export function SinSaberFacturacion({ ref, nombre, titulo, texto, onReintentar, children }: { /** Del grupo, para poner ahí el foco. */ ref?: Ref<HTMLDivElement>; nombre?: string; titulo: string; texto: string; onReintentar: () => Promise<unknown>; /** Otra salida, junto a Reintentar. */ children?: ReactNode }) {
  const [ocupado, setOcupado] = useState(false)
  return (
    <Box ref={ref} {...(nombre ? { role: 'group', 'aria-label': nombre, tabIndex: -1 } : {})} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2, justifyItems: { xs: 'stretch', md: 'start' } }}>
      <AvisoFiscal tono="rojo" titulo={titulo}>{texto}</AvisoFiscal>
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 2 }}>
        <Button variant="outlined" loading={ocupado} onClick={() => { setOcupado(true); void onReintentar().finally(() => setOcupado(false)) }} sx={{ minHeight: { xs: 44, md: 36 } }}>Reintentar</Button>
        {children}
      </Box>
    </Box>
  )
}

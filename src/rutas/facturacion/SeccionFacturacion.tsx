import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { Seccion } from '../titular/Seccion'
import { useGuardarDatosFiscales, type CatalogoFiscal, type DatosFiscalesGuardados } from './datos'
import { DatosEnPares } from './DatosEnPares'
import { DialogoFacturacion } from './DialogoFacturacion'
import { paraEditar } from './validar'

const ID = 'sec-facturacion'

/** Frames 03 y 11: «Facturación» en la ficha. Agregar, los tres roles; editar, supervisor y administrador. */
export function SeccionFacturacion({ titularId, guardados: g, catalogo, activo, supervisa }: {
  titularId: string; guardados: DatosFiscalesGuardados | null; catalogo: CatalogoFiscal; activo: boolean; supervisa: boolean
}) {
  const avisar = useAviso()
  const [abierto, setAbierto] = useState(false)
  const guardar = useGuardarDatosFiscales(titularId, () => {
    setAbierto(false)
    avisar('Datos de facturación guardados')
    // Para el cajero, «Agregar» ya no está: el foco queda en el título de la sección.
    setTimeout(() => (document.querySelector<HTMLElement>('[data-facturacion]') ?? document.getElementById(ID))?.focus(), 0)
  })
  const accion = !activo ? null : !g ? 'Agregar' : supervisa ? 'Editar' : null
  return (
    <>
      <Seccion id={ID} enfocable titulo="Facturación"
        accion={accion && <Button data-facturacion variant="text" size="small" aria-label={`${accion} datos de facturación`} onClick={() => { guardar.reset(); setAbierto(true) }} sx={{ minHeight: { xs: 44, md: 32 } }}>{accion}</Button>}>
        <Box sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 2.5 }}>
          {!g ? <Typography>Sin datos de facturación.</Typography> : <DatosEnPares datos={g} catalogo={catalogo} />}
        </Box>
      </Seccion>
      {abierto && <DialogoFacturacion catalogo={catalogo} inicial={g && paraEditar(g)} guardando={guardar.isPending} error={guardar.error} onGuardar={(d) => { if (!guardar.isPending) guardar.mutate(d) }} onCerrar={() => setAbierto(false)} />}
    </>
  )
}

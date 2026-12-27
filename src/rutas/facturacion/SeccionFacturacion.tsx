import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { FaltaDato } from '../../componentes/FaltaDato'
import { Seccion } from '../titular/Seccion'
import { useGuardarDatosFiscales, type CatalogoFiscal, type DatosFiscales, type DatosFiscalesGuardados } from './datos'
import { DialogoFacturacion } from './DialogoFacturacion'
import { textoDeClave } from './validar'

const ID = 'sec-facturacion'
const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace" } as const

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
  const datos: DatosFiscales | null = g && { rfc: g.rfc, razonSocial: g.razonSocial, regimenFiscal: g.regimenFiscal ?? '', codigoPostal: g.codigoPostal ?? '', usoCfdi: g.usoCfdi ?? '', correo: g.correo ?? '' }
  const pares: [etiqueta: string, valor: string, mono?: boolean][] = !datos ? [] : [
    ['RFC', datos.rfc, true],
    ['Nombre', datos.razonSocial],
    ['Régimen', textoDeClave(catalogo.regimenes, datos.regimenFiscal)],
    ['Código postal', datos.codigoPostal, true],
    ['Uso de CFDI', textoDeClave(catalogo.usos, datos.usoCfdi)],
    ['Correo', datos.correo],
  ]
  return (
    <>
      <Seccion id={ID} enfocable titulo="Facturación"
        accion={accion && <Button data-facturacion variant="text" size="small" aria-label={`${accion} datos de facturación`} onClick={() => { guardar.reset(); setAbierto(true) }} sx={{ minHeight: { xs: 44, md: 32 } }}>{accion}</Button>}>
        <Box sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 2.5 }}>
          {!datos ? <Typography>Sin datos de facturación.</Typography> : (
            <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(96px, auto) minmax(0, 1fr)', columnGap: 4, rowGap: 1 }}>
              {pares.map(([etiqueta, valor, mono]) => (
                <Box key={etiqueta} sx={{ display: 'contents' }}>
                  <Typography component="dt" sx={{ color: 'text.secondary' }}>{etiqueta}</Typography>
                  <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere', ...(mono && valor ? MONO : {}) }}>{valor || <FaltaDato />}</Box>
                </Box>
              ))}
            </Box>
          )}
        </Box>
      </Seccion>
      {abierto && <DialogoFacturacion catalogo={catalogo} inicial={datos} guardando={guardar.isPending} error={guardar.error} onGuardar={(d) => { if (!guardar.isPending) guardar.mutate(d) }} onCerrar={() => setAbierto(false)} />}
    </>
  )
}

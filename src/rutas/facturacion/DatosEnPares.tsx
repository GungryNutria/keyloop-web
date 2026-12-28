import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { FaltaDato } from '../../componentes/FaltaDato'
import type { CatalogoFiscal, DatosFiscalesGuardados } from './datos'
import { textoDeClave } from './validar'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace" } as const

/** Los seis datos de facturación, uno por renglón (frames 11 y 17). */
export function DatosEnPares({ datos: d, catalogo }: { datos: DatosFiscalesGuardados; catalogo: CatalogoFiscal }) {
  const pares: [etiqueta: string, valor: string, mono?: boolean][] = [
    ['RFC', d.rfc, true],
    ['Nombre', d.razonSocial],
    ['Régimen', textoDeClave(catalogo.regimenes, d.regimenFiscal ?? '')],
    ['Código postal', d.codigoPostal ?? '', true],
    ['Uso de CFDI', textoDeClave(catalogo.usos, d.usoCfdi ?? '')],
    ['Correo', d.correo ?? ''],
  ]
  return (
    <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(96px, auto) minmax(0, 1fr)', columnGap: 4, rowGap: 1 }}>
      {pares.map(([etiqueta, valor, mono]) => (
        <Box key={etiqueta} sx={{ display: 'contents' }}>
          <Typography component="dt" sx={{ color: 'text.secondary' }}>{etiqueta}</Typography>
          <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere', ...(mono && valor ? MONO : {}) }}>{valor || <FaltaDato />}</Box>
        </Box>
      ))}
    </Box>
  )
}

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import Typography from '@mui/material/Typography'
import { useId, useState } from 'react'
import { imprimirPdf } from '../../lib/impresion'
import { colores } from '../../tema/tokens'
import { AvisoDeError, conDedo, OTRA_PESTANA, TOCA } from './piezas'

export interface Vista {
  id: string
  /** «la INE» */
  el: string
  titulo: string
  nombre: string
  filas: [string, string][]
  /** Al descargarlo; nunca lleva el nombre de la persona. */
  archivo: string
  /** Lo firmado: la copia impresa para quien la pida. */
  imprime?: boolean
}

/**
 * Frame 23. En iPad y celular un PDF incrustado solo enseña su primera hoja, así que ahí se abre completo en otra pestaña: con lo que ya se descargó,
 * porque pedirlo otra vez registraría otra apertura.
 */
export function VerDocumento({ vista: v, url, pdf, onCerrar }: { vista: Vista; /** De lo ya descargado. */ url: string; pdf: Blob; onCerrar: () => void }) {
  const id = useId()
  const dedo = conDedo()
  const [sinImprimir, setSinImprimir] = useState(false)
  return (
    <Dialog open fullScreen aria-labelledby={id} onClose={onCerrar} slotProps={{ paper: { sx: { bgcolor: 'background.default' } } }}>
      <Box sx={{ bgcolor: colores.rail, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, px: 4, minHeight: 56, flexShrink: 0 }}>
        <Typography id={id} component="h2" sx={{ fontWeight: 700, fontSize: 17 }}>{v.titulo}</Typography>
        <Button variant="outlined" autoFocus onClick={onCerrar} sx={{ ...TOCA, color: '#fff', borderColor: '#fff' }}>Cerrar</Button>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, p: { xs: 3, md: 4 }, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '320px minmax(0, 1fr)' }, gridTemplateRows: { xs: dedo ? 'auto' : 'auto minmax(320px, 1fr)', md: 'minmax(0, 1fr)' }, gap: 4 }}>
        <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 4, display: 'grid', gap: 2, alignSelf: 'start', overflowWrap: 'anywhere' }}>
          <Typography sx={{ fontWeight: 700 }}>{v.nombre}</Typography>
          {v.filas.map(([k, x]) => <div key={k}><Box component="span" sx={{ color: 'text.secondary' }}>{k}:</Box> {x}</div>)}
          <Box sx={{ color: 'text.secondary' }}>Queda registrado que lo abriste.</Box>
          {dedo && <Button variant="contained" component="a" href={url} target="_blank" rel="noopener" sx={TOCA}>Ver el PDF</Button>}
          {dedo && <Box sx={{ color: 'text.secondary' }}>{OTRA_PESTANA}</Box>}
          {v.imprime && !dedo && <Button variant="contained" onClick={() => { setSinImprimir(false); void imprimirPdf(pdf).catch(() => setSinImprimir(true)) }} sx={TOCA}>Imprimir</Button>}
          <Button variant="outlined" component="a" href={url} download={v.archivo} sx={TOCA}>Descargar PDF</Button>
          {sinImprimir && <AvisoDeError>No se pudo imprimir. Descárgalo e imprímelo.</AvisoDeError>}
        </Box>
        {!dedo && <Box component="iframe" title={`${v.titulo} en PDF`} src={url} sx={{ width: '100%', height: '100%', border: 0, borderRadius: 1, bgcolor: '#5F636B' }} />}
      </Box>
    </Dialog>
  )
}

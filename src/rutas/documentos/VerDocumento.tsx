import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { formatoFechaHora } from '../../lib/formato'
import { colores } from '../../tema/tokens'
import { TOCA } from './piezas'
import { DOCUMENTO, type Documento } from './textos'

/**
 * Frame 23, para lo subido. En iPad y celular un PDF incrustado solo enseña su primera hoja, así que ahí se abre completo en otra pestaña: con lo que ya
 * se descargó, porque pedirlo otra vez registraría otra apertura.
 */
export function VerDocumento({ doc, url, nombre, zona, onCerrar }: { doc: Documento; /** De lo ya descargado. */ url: string; nombre: string; zona: string | undefined; onCerrar: () => void }) {
  const id = useId()
  const conDedo = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  const t = DOCUMENTO[doc.clase]
  const dato = (k: string, v: string) => <div><Box component="span" sx={{ color: 'text.secondary' }}>{k}:</Box> {v}</div>
  return (
    <Dialog open fullScreen aria-labelledby={id} onClose={onCerrar} slotProps={{ paper: { sx: { bgcolor: 'background.default' } } }}>
      <Box sx={{ bgcolor: colores.rail, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, px: 4, minHeight: 56, flexShrink: 0 }}>
        <Typography id={id} component="h2" sx={{ fontWeight: 700, fontSize: 17 }}>{t.titulo}</Typography>
        <Button variant="outlined" autoFocus onClick={onCerrar} sx={{ ...TOCA, color: '#fff', borderColor: '#fff' }}>Cerrar</Button>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, p: { xs: 3, md: 4 }, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '320px minmax(0, 1fr)' }, gridTemplateRows: { xs: conDedo ? 'auto' : 'auto minmax(320px, 1fr)', md: 'minmax(0, 1fr)' }, gap: 4 }}>
        <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 4, display: 'grid', gap: 2, alignSelf: 'start', overflowWrap: 'anywhere' }}>
          <Typography sx={{ fontWeight: 700 }}>{nombre}</Typography>
          {dato('Subido', formatoFechaHora(doc.subidoEn, zona))}
          {dato('Lo subió', doc.subidoPor.nombre)}
          {doc.paginas !== null && dato('Fotos', String(doc.paginas))}
          <Box sx={{ color: 'text.secondary' }}>Queda registrado que lo abriste.</Box>
          {conDedo && <Button variant="contained" component="a" href={url} target="_blank" rel="noopener" sx={TOCA}>Ver el PDF</Button>}
          {conDedo && <Box sx={{ color: 'text.secondary' }}>Se abre en otra pestaña. Ciérrala para volver aquí.</Box>}
          <Button variant="outlined" component="a" href={url} download={`${doc.clase.replaceAll('_', '-')}.pdf`} sx={TOCA}>Descargar PDF</Button>
        </Box>
        {!conDedo && <Box component="iframe" title={`${t.titulo} en PDF`} src={url} sx={{ width: '100%', height: '100%', border: 0, borderRadius: 1, bgcolor: '#5F636B' }} />}
      </Box>
    </Dialog>
  )
}

import Box from '@mui/material/Box'
import qrcode from 'qrcode-generator'
import { useMemo } from 'react'

/** El QR se dibuja aquí mismo: el código no se manda a ningún otro lado. */
export function Qr({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const { lado, camino } = useMemo(() => {
    const q = qrcode(0, 'M')
    q.addData(texto)
    q.make()
    const n = q.getModuleCount()
    let d = ''
    for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) if (q.isDark(f, c)) d += `M${c + 4} ${f + 4}h1v1h-1z`
    // Cuatro cuadros en blanco alrededor: sin ellos muchas cámaras no lo leen.
    return { lado: n + 8, camino: d }
  }, [texto])
  return (
    <Box component="svg" role="img" aria-label={etiqueta} viewBox={`0 0 ${lado} ${lado}`} shapeRendering="crispEdges" sx={{ width: 258, height: 258, maxWidth: '100%', bgcolor: '#fff', border: 1, borderColor: 'hairline', borderRadius: 1.5, display: 'block' }}>
      <path d={camino} fill="#000" />
    </Box>
  )
}

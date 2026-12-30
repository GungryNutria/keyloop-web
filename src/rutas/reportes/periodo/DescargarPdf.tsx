import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import { useMutation } from '@tanstack/react-query'
import type { paths } from '../../../api/tipos'
import { descargarArchivo } from '../../../lib/descarga'
import { mensajeDelPdf } from '../../corte/reporte/datos'
import type { TipoDePeriodo } from './textos'

const RUTA = { mes: '/api/v1/reportes/mes/pdf', anio: '/api/v1/reportes/anio/pdf' } as const satisfies Record<TipoDePeriodo, keyof paths>

/** El PDF lo genera el servidor, con los mismos datos y su hora. Va con `key` = periodo: al cambiarlo, el error anterior no se queda. */
export function DescargarPdf({ tipo, periodo, disponible }: { tipo: TipoDePeriodo; periodo: string; /** Hay un reporte con datos en pantalla. */ disponible: boolean }) {
  const pdf = useMutation({ mutationFn: () => descargarArchivo(`${RUTA[tipo]}?${tipo}=${encodeURIComponent(periodo)}`, `reporte-${tipo}-${periodo}.pdf`) })
  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Button variant="contained" disabled={!disponible || pdf.isPending} onClick={() => pdf.mutate()} sx={{ height: 44, gap: 2 }}>
          {pdf.isPending && <CircularProgress size={16} color="inherit" aria-hidden="true" />}
          Descargar PDF
        </Button>
        <Typography component="span" variant="body2" aria-live="polite">{pdf.isPending ? 'Generando PDF…' : ''}</Typography>
      </Box>
      {pdf.isError && (
        <Box role="alert" sx={{ width: 1, p: 3, border: 1, borderColor: 'error.main', borderRadius: 1, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 3 }}>
          <Typography sx={{ flex: '1 1 240px' }}>{mensajeDelPdf(pdf.error)}</Typography>
          <Button variant="outlined" onClick={() => pdf.mutate()} sx={{ height: 44 }}>Reintentar</Button>
        </Box>
      )}
    </>
  )
}

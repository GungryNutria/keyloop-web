import Box from '@mui/material/Box'
import TablePagination from '@mui/material/TablePagination'
import Typography from '@mui/material/Typography'
import { forwardRef, type ReactNode } from 'react'
import { formatoPorcentaje } from '../../../lib/formato'
import { colores } from '../../../tema/tokens'

// Piezas propias de la pantalla de proyección (spec 014). Las de tablas y notas se reúsan de corte/reporte/piezas.

export const OCULTO = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const

/** Medidor de confianza de 0 a 100 con marcas en 40 y 70. El color no cambia con el nivel: el nivel siempre va escrito. */
export function Medidor({ decimas }: { decimas: number }) {
  const marca = (en: number) => <Box component="span" sx={{ position: 'absolute', top: -3, bottom: -3, left: `${en}%`, borderLeft: `1px dashed ${colores.ink}` }} />
  return (
    <Box
      component="span"
      role="img"
      aria-label={`Confianza ${formatoPorcentaje(decimas)}; alta desde 70 %, media desde 40 %`}
      sx={{ position: 'relative', display: 'inline-block', flex: '1 1 80px', minWidth: 60, height: 10, border: `1px solid ${colores.inkMuted}`, bgcolor: 'background.paper', verticalAlign: 'middle' }}
    >
      <Box component="span" sx={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, Math.max(0, decimas / 10))}%`, bgcolor: colores.primary }} />
      {marca(40)}
      {marca(70)}
    </Box>
  )
}

/** Bloque de la pantalla: sección con su h2 (el del Resumen recibe el foco al terminar la corrida). */
export const Bloque = forwardRef<HTMLHeadingElement, { titulo: string; id: string; children: ReactNode }>(function Bloque({ titulo, id, children }, ref) {
  return (
    <Box component="section" aria-labelledby={id} sx={{ p: 4, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, m: '1px', minWidth: 0 }}>
      <Typography ref={ref} id={id} tabIndex={-1} variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700, mb: 3, '&:focus': { outline: 'none' }, '&:focus-visible': { outline: 2, outlineColor: 'primary.main' } }}>
        {titulo}
      </Typography>
      {children}
    </Box>
  )
})

/** Dos paneles lado a lado desde md (B3, B4). */
export function DosColumnas({ children }: { children: ReactNode }) {
  return <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, gap: 4 }}>{children}</Box>
}

/** Paginación en cliente con textos en español (la de MUI viene en inglés). */
export function Paginacion({ total, pagina, filas, opciones, onPagina, onFilas, de = '' }: {
  total: number
  pagina: number
  filas: number
  opciones: number[]
  onPagina: (p: number) => void
  onFilas?: (n: number) => void
  /** Sustantivo tras el total: "1–4 de 4 corridas". */
  de?: string
}) {
  return (
    <TablePagination
      component="div"
      count={total}
      page={pagina}
      rowsPerPage={filas}
      rowsPerPageOptions={onFilas ? opciones : []}
      onPageChange={(_, p) => onPagina(p)}
      onRowsPerPageChange={(e) => onFilas?.(Number(e.target.value))}
      labelRowsPerPage="Filas por página"
      labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}${de ? ` ${de}` : ''}`}
      getItemAriaLabel={(tipo) => ({ first: 'Primera página', last: 'Última página', next: 'Página siguiente', previous: 'Página anterior' })[tipo]}
      sx={{ '& .MuiTablePagination-toolbar': { flexWrap: 'wrap', px: 0 } }}
    />
  )
}

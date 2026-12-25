import MoreVertIcon from '@mui/icons-material/MoreVert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import { useState, type ReactNode } from 'react'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

// UX-D7, "Tablas: tarjetas en móvil": la misma información y el mismo orden que la tabla, con otra forma.
// Es un `ul` con el nombre de la tabla; cada tarjeta es un `li`. Nunca se renderiza junto a la tabla.
export function ListaDeTarjetas({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <Box component="ul" aria-label={etiqueta} sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2 }}>
      {children}
    </Box>
  )
}

export interface AccionDeTarjeta {
  etiqueta: string
  /** Nombre accesible completo ("Reponer el TAG 10000001"). */
  nombre: string
  onClick: () => void
  peligro?: boolean
}

/** Hasta 2 acciones como botones de texto de 44 px; con más, las demás van en "Más acciones". */
function Acciones({ acciones, de }: { acciones: AccionDeTarjeta[]; de: string }) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  const visibles = acciones.length > 2 ? acciones.slice(0, 2) : acciones
  const resto = acciones.length > 2 ? acciones.slice(2) : []
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 2 }}>
      {visibles.map((a) => (
        <Button key={a.etiqueta} variant="text" aria-label={a.nombre} color={a.peligro ? 'error' : 'primary'} onClick={a.onClick} sx={{ minHeight: 44 }}>{a.etiqueta}</Button>
      ))}
      {resto.length > 0 && (
        <>
          <IconButton aria-label={`Más acciones para ${de}`} aria-haspopup="menu" aria-expanded={!!ancla} onClick={(e) => setAncla(e.currentTarget)} sx={{ ml: 'auto' }}>
            <MoreVertIcon aria-hidden="true" />
          </IconButton>
          <Menu anchorEl={ancla} open={!!ancla} onClose={() => setAncla(null)}>
            {resto.map((a) => (
              <MenuItem key={a.etiqueta} aria-label={a.nombre} onClick={() => { setAncla(null); a.onClick() }} sx={a.peligro ? { color: 'error.main' } : undefined}>{a.etiqueta}</MenuItem>
            ))}
          </Menu>
        </>
      )}
    </Box>
  )
}

export function TarjetaDeLista({ titulo, tituloEnTexto, indicadores, nota, extra, pares, acciones, pie }: {
  /** El identificador (TAG, folio): va en monoespaciada. */
  titulo: string
  /** El título es una frase ("Saldo del corte"), no un identificador: va en la letra de la interfaz y en negritas. */
  tituloEnTexto?: boolean
  indicadores?: ReactNode
  /** Línea secundaria bajo el encabezado ("Reemplaza a 10000002"). */
  nota?: string
  /** Entre el encabezado y los pares (la tira de meses con su texto). */
  extra?: ReactNode
  pares: [etiqueta: string, valor: ReactNode, monto?: boolean][]
  acciones?: AccionDeTarjeta[]
  /** Una acción con otra forma que los botones de texto (Reactivar a ancho completo, spec 017), debajo de los pares. */
  pie?: ReactNode
}) {
  return (
    <Box component="li" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Box component="span" sx={tituloEnTexto ? { fontWeight: 700 } : MONO}>{titulo}</Box>
        {indicadores && <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>{indicadores}</Box>}
      </Box>
      {nota && <Box sx={{ mt: 1, fontSize: 12, lineHeight: '16px', color: 'text.secondary' }}>{nota}</Box>}
      {extra && <Box sx={{ mt: 2 }}>{extra}</Box>}
      <Box component="dl" sx={{ m: 0, mt: 2, display: 'grid', gap: 1 }}>
        {pares.map(([etiqueta, valor, monto]) => (
          <Box key={etiqueta} sx={{ display: 'flex', justifyContent: 'space-between', gap: 3 }}>
            <Box component="dt" sx={{ color: 'text.secondary', flexShrink: 0 }}>{etiqueta}</Box>
            <Box component="dd" sx={{ m: 0, textAlign: 'right', ...(monto ? MONO : {}) }}>{valor}</Box>
          </Box>
        ))}
      </Box>
      {acciones && acciones.length > 0 && <Acciones acciones={acciones} de={titulo} />}
      {pie && <Box sx={{ mt: 2 }}>{pie}</Box>}
    </Box>
  )
}

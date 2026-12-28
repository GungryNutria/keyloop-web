import ErrorIcon from '@mui/icons-material/Error'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useId, useState, type ReactNode } from 'react'
import { formatoNumero } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
import { colores } from '../../tema/tokens'

/** Icono y texto: nunca solo el color. */
export const Marca = ({ color, children }: { color: { bg: string; ink: string }; children: ReactNode }) => (
  <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: 1.5, borderRadius: 0.5, bgcolor: color.bg, color: color.ink, fontWeight: 700, fontSize: 13 }}><ErrorIcon aria-hidden="true" sx={{ fontSize: 14 }} />{children}</Box>
)

export interface Columna<T> { titulo: string; /** Por ciento. */ ancho: number; celda: (x: T) => ReactNode }
export const TANDA = { tabla: 100, tarjetas: 20 }

/**
 * Una lista larga de la vista previa: tabla que se desplaza en su región o, por debajo de 600 px, tarjetas. Se pinta por tandas para que no se trabe. La
 * primera columna dice de qué fila es. `total` puede ser mayor que la lista: la API manda hasta 500, y se dice cuántos faltan.
 */
export function ListaPorTandas<T extends { fila: number; numero: string }>({ titulo, columnas, lista, total, ylosOtros }: { titulo: string; columnas: Columna<T>[]; lista: T[]; total: number; /** Qué pasa con los que no se muestran. */ ylosOtros: string }) {
  const id = useId()
  const tarjetas = useBajoSm()
  const tanda = tarjetas ? TANDA.tarjetas : TANDA.tabla
  const [vistas, setVistas] = useState(tanda)
  const visibles = lista.slice(0, vistas)
  const faltan = lista.length - visibles.length
  const ocultos = total - lista.length
  const verMas = () => {
    setVistas(visibles.length + tanda)
    // El botón se va o cambia: el foco sigue en el primero de los nuevos.
    setTimeout(() => document.getElementById(`${id}-${visibles.length}`)?.focus(), 0)
  }
  const clave = (x: T) => `${x.fila}-${x.numero}`
  const [primera, ...otras] = columnas
  return (
    <>
      {tarjetas ? (
        <Box component="ul" aria-label={titulo} sx={{ listStyle: 'none', m: 0, mt: 2, p: 0 }}>
          {visibles.map((x, i) => (
            <Box component="li" key={clave(x)} id={`${id}-${i}`} tabIndex={-1} sx={{ borderTop: 1, borderColor: 'hairline', py: 3, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2, overflowWrap: 'anywhere', outlineOffset: -2 }}>
              <div>{primera!.celda(x)}</div>
              {otras.map((c) => <div key={c.titulo}><Box sx={{ color: 'text.secondary', fontSize: 14 }}>{c.titulo}</Box>{c.celda(x)}</div>)}
            </Box>
          ))}
        </Box>
      ) : (
        <Box role="region" aria-label={`${titulo}, desplazable`} tabIndex={0} sx={{ mt: 2, maxHeight: 'max(18rem, calc(100vh - 24rem))', overflow: 'auto', overscrollBehavior: 'contain', '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 } }}>
          <Box component="table" aria-label={titulo} sx={{
            width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', '& th, & td': { textAlign: 'left', verticalAlign: 'top', py: 3, pr: 3, overflowWrap: 'anywhere' },
            '& thead th': { position: 'sticky', top: 0, zIndex: 1, py: 2, bgcolor: 'background.paper', boxShadow: `inset 0 -1px ${colores.hairline}` }, '& tbody tr': { borderBottom: 1, borderColor: 'hairline', outlineOffset: -2 }, '& tbody th': { fontWeight: 400 },
          }}>
            <colgroup>{columnas.map((c) => <col key={c.titulo} style={{ width: `${c.ancho}%` }} />)}</colgroup>
            <thead><tr>{columnas.map((c) => <th key={c.titulo} scope="col">{c.titulo}</th>)}</tr></thead>
            <tbody>
              {visibles.map((x, i) => <tr key={clave(x)} id={`${id}-${i}`} tabIndex={-1}><th scope="row">{primera!.celda(x)}</th>{otras.map((c) => <td key={c.titulo}>{c.celda(x)}</td>)}</tr>)}
            </tbody>
          </Box>
        </Box>
      )}
      {(faltan > 0 || ocultos > 0) && (
        <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 3 }}>
          {faltan > 0 && <Button variant="outlined" onClick={verMas} sx={{ minHeight: { xs: 44, md: 36 } }}>Ver {Math.min(tanda, faltan)} más</Button>}
          <Typography role="status" sx={{ color: 'text.secondary', minWidth: 0 }}>Se ven {formatoNumero(visibles.length)} de {formatoNumero(total)}.{faltan === 0 && ` ${ocultos === 1 ? 'El otro no se muestra' : `Los otros ${formatoNumero(ocultos)} no se muestran`}, ${ylosOtros}.`}</Typography>
        </Box>
      )}
    </>
  )
}

import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Campo } from '../../../componentes/Campo'
import { Panel } from '../../../componentes/Panel'
import { buscar } from '../../../lib/domicilio'
import { formatoNumero } from '../../../lib/formato'
import { useBajoSm } from '../../../lib/medidas'
import { useTandas, VerMas } from '../Tandas'
import type { Fila, Nivel } from './datos'
import { enPalabrasDentro, MONO } from './piezas'
import { contar, residentes } from './textos'

export interface Renglon {
  fila: Fila
  /** Lo de adentro. Un departamento no tiene. */
  a?: string
  /** «Sin colonia» y «Casas sin edificio»: ni se editan ni se dan de baja. */
  fija?: boolean
}

export const ENLACE = { display: 'inline-flex', alignItems: 'center', color: 'primary.main', textDecoration: 'underline', textDecorationColor: 'currentColor', textUnderlineOffset: 3, overflowWrap: 'anywhere' } as const
/** En qué nivel se está: cada tramo regresa a su lista. */
export function Migas({ tramos }: { tramos: { etiqueta: string; a: string }[] }) {
  return (
    <Box component="nav" aria-label="Nivel">
      <Box component="ol" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 2, m: 0, p: 0, listStyle: 'none' }}>
        {tramos.map((t, i) => {
          const ultimo = i === tramos.length - 1
          return (
            <Box component="li" key={`${i} ${t.etiqueta}`} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, minWidth: 0, minHeight: { xs: 44, md: 28 } }}>
              {ultimo ? <Box component="span" aria-current="page" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{t.etiqueta}</Box> : <Box component={Link} to={t.a} sx={{ ...ENLACE, minHeight: { xs: 44, md: 28 } }}>{t.etiqueta}</Box>}
              {!ultimo && <ChevronRightIcon aria-hidden="true" sx={{ fontSize: 20 }} />}
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}

const BUSCAR: Record<Nivel, string> = { colonia: 'Buscar colonia', calle: 'Buscar calle', edificio: 'Buscar edificio', interior: 'Buscar' }
const SIN_NADA: Record<Nivel, string> = { colonia: 'Todavía no hay colonias.', calle: 'Todavía no hay calles.', edificio: 'Todavía no hay edificios.', interior: 'Todavía no hay ninguno.' }

/** Un nivel del catálogo: tabla desde 600 y renglones en el celular (frames 4a a 4e). */
export function Lista({ nivel, titulo, resumen, casa, conEdificios, renglones, marcado, onEditar, onBaja, agregar }: {
  nivel: Nivel
  titulo: string
  resumen: string
  casa: 'departamento' | 'casa'
  /** La privada los usa: si no, su columna sobra. */
  conEdificios: boolean
  renglones: readonly Renglon[]
  marcado: string | null
  onEditar: (f: Fila) => void
  onBaja: (f: Fila) => void
  /** Los botones de agregar, donde no cabe el panel. */
  agregar: ReactNode
}) {
  const bajoSm = useBajoSm()
  const [q, setQ] = useState('')
  const hayBuscar = renglones.length > 10
  const encontrados = hayBuscar && q.trim() ? buscar(nivel, renglones.map((r) => ({ nombre: r.fila.nombre, r })), q).map((x) => x.r) : renglones
  const tandas = useTandas(encontrados.length)
  const visibles = encontrados.slice(0, tandas.vistas)
  const deptos = casa === 'casa' ? 'Casas' : 'Deptos'

  const nombre = ({ fila, a }: Renglon) => (a ? <Box component={Link} to={a} sx={ENLACE}>{fila.nombre}<ChevronRightIcon aria-hidden="true" sx={{ fontSize: 20, ml: 1, flexShrink: 0 }} /></Box> : <Box component="span" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{fila.nombre}</Box>)
  const acciones = ({ fila, fija }: Renglon) => !fija && <>
    <Button id={`editar-${fila.id}`} variant="text" size="small" aria-label={`Editar ${fila.nombre}`} onClick={() => onEditar(fila)} sx={{ minWidth: 0, px: 2, minHeight: { xs: 44, md: 28 } }}>Editar</Button>
    <Button variant="text" size="small" color="error" aria-label={`Dar de baja ${fila.nombre}`} onClick={() => onBaja(fila)} sx={{ minWidth: 0, px: 2, ml: 4, minHeight: { xs: 44, md: 28 } }}>Dar de baja</Button>
  </>
  const conteos = (f: Fila) => [...(f.calles !== undefined ? [contar(f.calles, 'calle')] : []), ...(conEdificios && f.edificios !== undefined ? [contar(f.edificios, 'edificio')] : []), contar(f.domicilios, casa === 'casa' ? 'casa' : 'depto'), residentes(f.residentes)].join(' · ')
  // Las columnas con número de cada nivel.
  const columnas: [string, (f: Fila) => number][] = [
    ...(nivel === 'colonia' ? [['Calles', (f: Fila) => f.calles ?? 0] as [string, (f: Fila) => number]] : []),
    ...((nivel === 'colonia' || nivel === 'calle') && conEdificios ? [['Edificios', (f: Fila) => f.edificios ?? 0] as [string, (f: Fila) => number]] : []),
    ...(nivel !== 'interior' ? [[deptos, (f: Fila) => f.domicilios] as [string, (f: Fila) => number]] : []),
    ['Residentes', (f) => f.residentes],
  ]

  return (
    <Panel aria-label={titulo}>
      <Typography component="h2" sx={{ fontSize: 17, fontWeight: 700, overflowWrap: 'anywhere' }}>{titulo}</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>{resumen}</Typography>
      {agregar && <Box sx={{ mt: 2, display: 'grid', gap: 1 }}>{agregar}</Box>}
      {hayBuscar && <Box sx={{ mt: 2, maxWidth: { sm: 320 } }}><Campo etiqueta={nivel === 'interior' ? `Buscar ${casa}` : BUSCAR[nivel]} type="search" placeholder="Nombre o número" value={q} autoComplete="off" onChange={(e) => setQ(e.target.value)} /></Box>}
      {renglones.length === 0 ? <Typography sx={{ color: 'text.secondary', mt: 3 }}>{SIN_NADA[nivel]}</Typography>
        : encontrados.length === 0 ? <Typography role="status" sx={{ color: 'text.secondary', mt: 3 }}>No hay ninguno con «{q.trim()}».</Typography>
          : bajoSm ? (
            <Box component="ul" aria-label={titulo} sx={{ listStyle: 'none', m: 0, mt: 2, p: 0 }}>
              {visibles.map((r, i) => (
                <Box component="li" key={r.fila.id} id={tandas.idDe(i)} tabIndex={-1} sx={{ borderTop: 1, borderColor: 'hairline', py: 2, outline: 'none' }}>
                  {nivel === 'interior' ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
                      <Box sx={{ minWidth: 0 }}>{nombre(r)}<Box sx={{ color: 'text.secondary' }}>{r.fila.residentes ? residentes(r.fila.residentes) : casa === 'casa' ? 'Vacía' : 'Vacío'}</Box></Box>
                      <Box sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}>{acciones(r)}</Box>
                    </Box>
                  ) : <>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, '& a': { minHeight: 44 } }}>{nombre(r)}{nivel === 'edificio' && !r.fija && <Box sx={{ whiteSpace: 'nowrap' }}>Dentro: {enPalabrasDentro(r.fila.dentro)}</Box>}</Box>
                    <Box sx={{ color: 'text.secondary' }}>{conteos(r.fila)}</Box>
                    {!r.fija && <Box sx={{ mt: 1 }}>{acciones(r)}</Box>}
                  </>}
                </Box>
              ))}
            </Box>
          ) : (
            <Box sx={{ overflowX: 'auto' }}>
              <Table aria-label={titulo} sx={{ mt: 2, position: 'relative' }}>
                <TableHead><TableRow>
                  <TableCell>Nombre</TableCell>
                  {nivel === 'edificio' && <TableCell>Dentro del fraccionamiento</TableCell>}
                  {columnas.map(([k]) => <TableCell key={k} align="right" sx={{ px: 2 }}>{k}</TableCell>)}
                  <TableCell align="right">Acciones</TableCell>
                </TableRow></TableHead>
                <TableBody>
                  {visibles.map((r, i) => (
                    <TableRow key={r.fila.id} id={tandas.idDe(i)} tabIndex={-1} sx={{ outline: 'none', ...(marcado === r.fila.id ? { bgcolor: 'action.selected' } : {}) }}>
                      <TableCell>{nombre(r)}</TableCell>
                      {nivel === 'edificio' && <TableCell>{!r.fija && enPalabrasDentro(r.fila.dentro)}</TableCell>}
                      {columnas.map(([k, de]) => <TableCell key={k} align="right" sx={{ ...MONO, px: 2 }}>{formatoNumero(de(r.fila))}</TableCell>)}
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap', height: 45 }}>{acciones(r)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}
      <VerMas tandas={tandas} />
    </Panel>
  )
}

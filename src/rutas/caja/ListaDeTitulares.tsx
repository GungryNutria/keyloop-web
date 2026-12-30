import CheckIcon from '@mui/icons-material/Check'
import CloseIcon from '@mui/icons-material/Close'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import MenuItem from '@mui/material/MenuItem'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TableSortLabel from '@mui/material/TableSortLabel'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, type MouseEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { EstadoCobranza, MarcaAccesoPadres } from '../../componentes/Indicadores'
import { formatoNumero } from '../../lib/formato'
import { useBajoMd } from '../../lib/medidas'
import { exigir, type SesionVista } from '../../sesion/sesion'
import { colores, fuentes, pagoEnLinea } from '../../tema/tokens'
import { useShell } from '../shell/Shell'
import { TIPO_TITULAR } from '../titular/datos'
import { conPagina, paginaCorregida, paginaDe, paginas } from '../titular/historial'
import { alOrdenar, conFiltros, consultaDe, filtrosDe, parteDe, resumenDe, TAMANO, textoDelPie, textoSinTag, TIPOS, tipoVisible, type Filtros, type Orden, type PaginaDeTitulares, type TitularDeLista } from './lista'

const GRIS = { color: 'text.secondary' } as const
const MONO = { fontFamily: fuentes.mono, fontVariantNumeric: 'tabular-nums' } as const
const MARCO = { bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 } as const
/** Mientras llega otra página se ve la anterior, atenuada y sin poder abrirse: un clic caería en quien ya no toca. */
const VIEJA = { opacity: 0.5 } as const
const COLUMNAS: readonly { orden: Orden; titulo: string }[] = [{ orden: 'nombre', titulo: 'Titular' }, { orden: 'unidad', titulo: 'Unidad' }, { orden: 'estado', titulo: 'Estado de pago' }]

function Estado({ t }: { t: TitularDeLista }) {
  if (t.estado === 'sin_tag') return <Typography component="span" variant="body2" sx={{ ...GRIS, whiteSpace: 'nowrap' }}>{textoSinTag(t)}</Typography>
  const parte = parteDe(t)
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 2, whiteSpace: 'nowrap', flexShrink: 0 }}>
      <EstadoCobranza estado={t.estado === 'moroso' ? 'SUSPENDER' : t.estado === 'sin_pagos' ? 'SIN_PAGO' : 'OK'} suspendido={t.estado === 'suspendido' ? { desde: null } : null} />
      {parte && <Typography component="span" variant="body2" sx={GRIS}>{parte}</Typography>}
    </Box>
  )
}

function Tabla({ d, f, vieja, onOrdenar }: { d: PaginaDeTitulares; f: Filtros; vieja: boolean; onOrdenar: (o: Orden) => void }) {
  const navegar = useNavigate()
  const abrir = (e: MouseEvent, id: string) => {
    // El nombre es el enlace de verdad; arrastrar para copiar un número no abre la ficha.
    if ((e.target as Element).closest('a') || window.getSelection()?.toString()) return
    navegar(`/titular/${id}`)
  }
  return (
    <Table aria-label="Titulares" sx={{ '& tbody tr': { cursor: 'pointer' }, '& tbody tr:hover': { bgcolor: 'background.default' }, '& td, & th': { px: 4, py: 0, height: 40 }, '& tbody tr:last-of-type > td': { borderBottom: 0 } }}>
      <TableHead>
        <TableRow>
          {COLUMNAS.map(({ orden, titulo }) => (
            <TableCell key={orden} sortDirection={f.orden === orden ? f.direccion : false}>
              <TableSortLabel active={f.orden === orden} direction={f.orden === orden ? f.direccion : 'asc'} onClick={() => onOrdenar(orden)}>{titulo}</TableSortLabel>
            </TableCell>
          ))}
          <TableCell>TAGs</TableCell>
        </TableRow>
      </TableHead>
      <TableBody inert={vieja} sx={vieja ? VIEJA : undefined}>
        {d.items.map((t) => (
          <TableRow key={t.id} onClick={(e) => abrir(e, t.id)}>
            <TableCell>
              {/* El alto del pie fijo más el margen de `main`: con Tab, el enlace no queda debajo. */}
              <Box component={Link} to={`/titular/${t.id}`} sx={{ scrollMarginBottom: '76px', color: colores.ink, fontWeight: 600, fontSize: 15, textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>{t.nombre}</Box>
              {tipoVisible(t) && <Box component="span" sx={{ ...GRIS, ml: 2 }}>{tipoVisible(t)}</Box>}
            </TableCell>
            <TableCell sx={MONO}>{t.unidad ?? '—'}</TableCell>
            <TableCell><Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 2, py: 1 }}><Estado t={t} />{t.accesoPadresSuspendido && <MarcaAccesoPadres />}</Box></TableCell>
            <TableCell sx={{ whiteSpace: 'nowrap' }}>
              {t.tags.length === 0 ? '—' : t.tags.map((n) => <Box component="span" key={n} sx={{ ...MONO, mr: 3 }}>{n}</Box>)}
              {t.tagsTotal > t.tags.length && <Box component="span" sx={GRIS}>y {t.tagsTotal - t.tags.length} más</Box>}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function Renglones({ d, vieja }: { d: PaginaDeTitulares; vieja: boolean }) {
  return (
    <Box component="ul" aria-label="Titulares" inert={vieja} sx={{ listStyle: 'none', m: 0, p: 0, ...(vieja ? VIEJA : {}) }}>
      {d.items.map((t) => (
        <Box component="li" key={t.id} sx={{ '& + li': { borderTop: 1, borderColor: 'hairline' } }}>
          <Box component={Link} to={`/titular/${t.id}`} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3, px: 4, py: 2, minHeight: 60, color: 'text.primary', textDecoration: 'none', '&:focus-visible': { outlineOffset: -2 } }}>
            <Box sx={{ minWidth: 0 }}>
              <Box component="span" sx={{ display: 'block', fontWeight: 600 }}>{t.nombre}</Box>
              <Typography component="span" variant="body2" sx={GRIS}>{resumenDe(t)}</Typography>
              {t.accesoPadresSuspendido && <Box sx={{ mt: 1 }}><MarcaAccesoPadres /></Box>}
            </Box>
            <Estado t={t} />
          </Box>
        </Box>
      ))}
    </Box>
  )
}

/** Spec 056 (E1, diseño 05 a 07): todos los titulares activos de la privada. Lo buscado llega de la búsqueda de arriba y vive en el Shell. */
export function ListaDeTitulares({ sesion }: { sesion: SesionVista }) {
  const { enLista: q, listar } = useShell()
  const [params, setParams] = useSearchParams()
  const f = filtrosDe(params)
  const pagina = paginaDe(params)
  const privadaId = sesion.privadaActiva?.id
  const bajoMd = useBajoMd()
  const seccion = useRef<HTMLElement>(null)
  const todos = useRef<HTMLDivElement>(null)

  const lista = useQuery({
    queryKey: ['titulares', privadaId, q, consultaDe(f, q, pagina)],
    queryFn: () => exigir(api.GET('/api/v1/titulares', { params: { query: consultaDe(f, q, pagina) } })),
    refetchOnWindowFocus: true,
    // Entre páginas y filtros se queda la anterior; de otra búsqueda o de otra privada, nunca.
    placeholderData: (anterior, de) => (de?.queryKey[1] === privadaId && de?.queryKey[2] === q ? anterior : undefined),
  })
  const d = lista.isError ? undefined : lista.data
  const vieja = lista.isPlaceholderData
  const ultima = d && !vieja ? paginas(d.total, TAMANO) : null
  useEffect(() => {
    const corregidos = paginaCorregida(params, ultima)
    if (corregidos) setParams(corregidos, { replace: true })
  }, [params, ultima, setParams])

  const filtrar = (c: Partial<Filtros>) => setParams(conFiltros(params, c), { replace: true, flushSync: true })
  const irA = (n: number) => {
    setParams(conPagina(params, n), { flushSync: true })
    seccion.current?.scrollIntoView({ block: 'start' })
  }
  // El botón que se toca desaparece: el foco pasa a «Todos».
  const quitarBusqueda = () => { listar(''); setParams(conPagina(params, 1), { replace: true, flushSync: true }); todos.current?.focus() }
  const quitarFiltros = () => { listar(''); setParams({}, { replace: true, flushSync: true }); todos.current?.focus() }

  const sinFiltros = !q && !f.estado && !f.tipo
  if (d && !vieja && d.total === 0 && sinFiltros) {
    return (
      <Box sx={{ ...MARCO, p: 5 }}>
        <Typography sx={{ fontWeight: 700 }}>Todavía no hay titulares en {sesion.privadaActiva?.nombre}</Typography>
        <Typography sx={GRIS}>Da de alta al primero y saldrá en esta lista.{sesion.usuario.rol === 'administrador' ? ' Si ya los tienes en un archivo, súbelo en Configuración, Importación.' : ''}</Typography>
      </Box>
    )
  }
  const cuantos = (n: number | undefined) => (n === undefined ? '' : ` (${formatoNumero(n)})`)
  const estados: { valor: Filtros['estado']; etiqueta: string }[] = [
    { valor: null, etiqueta: 'Todos' }, { valor: 'moroso', etiqueta: `Morosos${cuantos(d?.morosos)}` }, { valor: 'suspendido', etiqueta: `Suspendidos${cuantos(d?.suspendidos)}` },
  ]
  const total = d?.total ?? 0
  const paginasDeLista = paginas(total, TAMANO)
  const boton = (texto: string, a: number, apagado: boolean) => (
    // Apagado pero enfocable: al llegar a la última página el foco no se pierde.
    <Button variant="outlined" aria-disabled={apagado || undefined} onClick={() => { if (!apagado) irA(a) }} sx={apagado ? { ...GRIS, borderColor: 'hairline', cursor: 'default' } : undefined}>{texto}</Button>
  )
  return (
    <Box component="section" ref={seccion} aria-label="Titulares" aria-busy={lista.isFetching} sx={MARCO}>
      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 2, p: 3, borderBottom: 1, borderColor: 'hairline' }}>
        {q && (
          <Box sx={{ display: 'inline-flex', alignItems: 'center', minWidth: 0, maxWidth: '100%', minHeight: { xs: 44, md: 28 }, pl: 3, borderRadius: 999, fontSize: 14, fontWeight: 600, bgcolor: pagoEnLinea.enProceso.bg, color: 'primary.dark' }}>
            <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Búsqueda: {q}</Box>
            <IconButton aria-label="Quitar la búsqueda" onClick={quitarBusqueda} sx={{ width: { xs: 44, md: 28 }, height: { xs: 44, md: 28 }, p: 0, color: 'inherit' }}><CloseIcon aria-hidden="true" sx={{ fontSize: 18 }} /></IconButton>
          </Box>
        )}
        <Box role="group" aria-label="Estado de pago" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
          {estados.map(({ valor, etiqueta }) => {
            const elegido = f.estado === valor
            return (
              <Chip key={valor ?? 'todos'} ref={valor === null ? todos : undefined} label={etiqueta} clickable aria-pressed={elegido} color={elegido ? 'primary' : 'default'} variant={elegido ? 'filled' : 'outlined'}
                icon={elegido ? <CheckIcon aria-hidden="true" sx={{ fontSize: 16 }} /> : undefined} onClick={() => filtrar({ estado: valor })}
                sx={{ height: { xs: 44, md: 28 }, fontSize: 14, '& .MuiChip-label': { px: { xs: 2, md: 3 } } }} />
            )
          })}
        </Box>
        <TextField select value={f.tipo ?? 'todos'} onChange={(e) => filtrar({ tipo: TIPOS.find((t) => t === e.target.value) ?? null })}
          slotProps={{ select: { SelectDisplayProps: { 'aria-label': `Tipo de titular: ${f.tipo ? TIPO_TITULAR[f.tipo] : 'Todos los tipos'}` } } }} sx={{ width: { xs: '100%', sm: 190 }, ml: { md: 'auto' } }}>
          <MenuItem value="todos">Todos los tipos</MenuItem>
          {TIPOS.map((t) => <MenuItem key={t} value={t}>{TIPO_TITULAR[t]}</MenuItem>)}
        </TextField>
      </Box>
      {lista.isError ? <Box sx={{ p: 4 }}><ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} /></Box>
        : !d || (vieja && total === 0) ? <Cargando filas={8} />
        : total === 0 ? (
          <Box sx={{ p: 4 }}>
            <Typography role="status" sx={{ mb: 2 }}>Ningún titular con estos filtros.</Typography>
            <Button variant="outlined" onClick={quitarFiltros}>Quitar filtros</Button>
          </Box>
        ) : (
          <>
            {bajoMd ? <Renglones d={d} vieja={vieja} /> : <Tabla d={d} f={f} vieja={vieja} onOrdenar={(o) => filtrar(alOrdenar(f, o))} />}
            {/* Siempre a la vista: `main` es el que se desplaza y tiene ese margen interior. */}
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, px: 4, py: 2, minHeight: 52, position: 'sticky', bottom: { xs: -16, sm: -24 }, zIndex: 1, bgcolor: 'background.paper', borderTop: 1, borderColor: 'hairline', borderRadius: '0 0 6px 6px' }}>
              <Typography role="status" variant="body2">{textoDelPie(vieja ? d.pagina : Math.min(pagina, paginasDeLista), total)}</Typography>
              {paginasDeLista > 1 && <Box component="nav" aria-label="Páginas de titulares" sx={{ display: 'flex', gap: 2 }}>{boton('Anterior', pagina - 1, pagina <= 1)}{boton('Siguiente', pagina + 1, pagina >= paginasDeLista)}</Box>}
            </Box>
          </>
        )}
    </Box>
  )
}

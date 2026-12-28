import BoltIcon from '@mui/icons-material/Bolt'
import CheckIcon from '@mui/icons-material/Check'
import CloseIcon from '@mui/icons-material/Close'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import MenuItem from '@mui/material/MenuItem'
import Pagination from '@mui/material/Pagination'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { formatoFechaHora } from '../../lib/formato'
import { useBajoMd } from '../../lib/medidas'
import { exigir } from '../../sesion/sesion'
import { useConfiguracion } from '../configuracion/datos'
import { conPagina, paginaCorregida, paginaDe, paginas as paginasDe } from '../titular/historial'
import { claveSolicitudes, type Solicitud } from './datos'
import {
  conFiltros, consultaDeHistorial, detalleDelResultado, fechasAlReves, filtrosDe, hayFiltros, montoEnHistorial, RESULTADOS, TAMANO_HISTORIAL, textoConteo, textoPagina, TIPOS,
  tituloEnHistorial, type Filtros,
} from './historial'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const
const SECUNDARIO = { fontSize: 14, lineHeight: '20px', color: 'text.secondary', overflowWrap: 'anywhere' } as const

/** Spec 035 (R3): neutra, contorno en tinta con ícono y texto. Sale de `autoaprobada` de la API, nunca de comparar nombres. */
export function MarcaAutomatica() {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, minHeight: 24, py: 0.5, pl: 1.5, pr: 2, border: 1, borderColor: 'text.primary', borderRadius: '2px', fontSize: 13, fontWeight: 600, lineHeight: 1.25, bgcolor: 'background.paper', color: 'text.primary' }}>
      <BoltIcon aria-hidden="true" sx={{ fontSize: 16, flexShrink: 0 }} />Aprobada automáticamente (administrador)
    </Box>
  )
}

function useHistorial(f: Filtros, pagina: number) {
  const consulta = consultaDeHistorial(f, pagina)
  return useQuery({
    queryKey: [...claveSolicitudes, 'historial', consulta],
    queryFn: () => exigir(api.GET('/api/v1/solicitudes/historial', { params: { query: consulta } })),
    placeholderData: keepPreviousData,
    enabled: !fechasAlReves(f),
  })
}

/**
 * Una fecha del filtro. Mientras se teclea el año, el navegador manda "0002-12-01", "0020-12-01"…: lo escrito vive aquí y a la URL solo
 * pasa la fecha completa (o el campo vacío). Si la URL cambia por fuera (Quitar filtros, Atrás), manda la URL.
 */
function CampoFecha({ valor, onCambio, ...resto }: { etiqueta: string; valor: string; error?: boolean; helperText?: string; onCambio: (v: string) => void }) {
  const [escrito, setEscrito] = useState(valor)
  const [visto, setVisto] = useState(valor)
  if (visto !== valor) {
    setVisto(valor)
    setEscrito(valor)
  }
  return (
    <Campo {...resto} type="date" value={escrito} onChange={(e) => {
      const v = e.target.value
      setEscrito(v)
      if (v === '' || v >= '2000') onCambio(v)
    }} />
  )
}

function FiltrosDelHistorial({ f, onCambio, onQuitar }: { f: Filtros; onCambio: (c: Partial<Filtros>) => void; onQuitar: () => void }) {
  const alReves = fechasAlReves(f)
  return (
    <Box role="group" aria-label="Filtrar el historial" sx={{
      display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr) minmax(0, 1fr)', md: 'repeat(4, minmax(0, 170px))', lg: '220px 170px 160px 160px minmax(0, 1fr)' },
      columnGap: 3, rowGap: 2.5, alignItems: 'start', px: { xs: 3, md: 4 }, py: 3, borderBottom: 1, borderColor: 'hairline',
    }}>
      <Campo id="historial-tipo" etiqueta="Tipo" select value={f.tipo} onChange={(e) => onCambio({ tipo: e.target.value as Filtros['tipo'] })} slotProps={{ select: { displayEmpty: true } }}>
        <MenuItem value="">Todos</MenuItem>
        {TIPOS.map((t) => <MenuItem key={t.valor} value={t.valor}>{t.etiqueta}</MenuItem>)}
      </Campo>
      <Campo etiqueta="Resultado" select value={f.resultado} onChange={(e) => onCambio({ resultado: e.target.value as Filtros['resultado'] })} slotProps={{ select: { displayEmpty: true } }}>
        <MenuItem value="">Todos</MenuItem>
        {RESULTADOS.map((r) => <MenuItem key={r.valor} value={r.valor}>{r.etiqueta}</MenuItem>)}
      </Campo>
      <CampoFecha etiqueta="Resueltas desde" valor={f.desde} onCambio={(desde) => onCambio({ desde })} error={alReves} helperText={alReves ? 'La fecha inicial es posterior a la final.' : undefined} />
      <CampoFecha etiqueta="Hasta" valor={f.hasta} onCambio={(hasta) => onCambio({ hasta })} />
      <FormControlLabel control={<Checkbox checked={f.auto} onChange={(_, auto) => onCambio({ auto })} />} label="Solo aprobadas automáticamente"
        sx={{ m: 0, ml: -2.5, gridColumn: { xs: '1 / -1', lg: 'auto' }, mt: { lg: 5 } }} />
      {hayFiltros(f) && <Button variant="text" onClick={onQuitar} sx={{ gridColumn: '1 / -1', justifySelf: 'start', px: 0 }}>Quitar filtros</Button>}
    </Box>
  )
}

function Resultado({ s, zona }: { s: Solicitud; zona: string | undefined }) {
  const aprobada = s.estado === 'aprobada'
  const Icono = aprobada ? CheckIcon : CloseIcon
  return (
    <>
      <Typography sx={{ overflowWrap: 'anywhere' }}>
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, fontWeight: 700, verticalAlign: 'bottom', ...(aprobada ? {} : { color: 'error.main' }) }}>
          <Icono aria-hidden="true" sx={{ fontSize: 18 }} />{aprobada ? 'Aprobada' : 'Rechazada'}
        </Box>
        {s.resueltaPor && <> · {s.resueltaPor.nombre}</>}
      </Typography>
      <Typography sx={SECUNDARIO}>{[s.resueltaEn && formatoFechaHora(s.resueltaEn, zona), detalleDelResultado(s)].filter(Boolean).join(' · ')}</Typography>
      {s.autoaprobada && <Box sx={{ mt: 1 }}><MarcaAutomatica /></Box>}
    </>
  )
}

const Motivo = ({ s }: { s: Solicitud }) => (s.motivo ? <Typography sx={SECUNDARIO}>Motivo: {s.motivo}</Typography> : null)

interface PropsFilas { items: Solicitud[]; zona: string | undefined; ocupada: boolean }

function EnTabla({ items, zona, ocupada }: PropsFilas) {
  return (
    <Table aria-label="Solicitudes resueltas" aria-busy={ocupada} sx={{ '& .MuiTableCell-root': { px: 2, fontSize: 15 }, '& .MuiTableCell-head': { fontSize: 14 }, '& .MuiTableCell-body': { py: 2.25, verticalAlign: 'top' }, '& .MuiTableCell-root:first-of-type': { pl: 4 } }}>
      <TableHead>
        <TableRow>
          <TableCell>Solicitud</TableCell>
          <TableCell align="right">Monto</TableCell>
          <TableCell>Pidió</TableCell>
          <TableCell>Resultado</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {items.map((s) => (
          <TableRow key={s.id}>
            <TableCell>
              <Typography sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{tituloEnHistorial(s)}</Typography>
              <Motivo s={s} />
            </TableCell>
            <TableCell align="right" sx={MONO}>{montoEnHistorial(s)}</TableCell>
            <TableCell>
              <Typography sx={{ overflowWrap: 'anywhere' }}>{s.solicitadaPor.nombre}</Typography>
              <Typography sx={{ ...SECUNDARIO, whiteSpace: 'nowrap' }}>{formatoFechaHora(s.creadaEn, zona)}</Typography>
            </TableCell>
            <TableCell><Resultado s={s} zona={zona} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function EnLista({ items, zona, ocupada }: PropsFilas) {
  return (
    <Box component="ul" aria-label="Solicitudes resueltas" aria-busy={ocupada} sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {items.map((s) => (
        <Box component="li" key={s.id} sx={{ p: 3, borderBottom: 1, borderColor: 'hairline' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 3 }}>
            <Typography sx={{ fontWeight: 700, minWidth: 0, overflowWrap: 'anywhere' }}>{tituloEnHistorial(s)}</Typography>
            <Box component="span" sx={MONO}>{montoEnHistorial(s)}</Box>
          </Box>
          <Motivo s={s} />
          <Typography sx={{ ...SECUNDARIO, mb: 1 }}>Pidió {s.solicitadaPor.nombre} · {formatoFechaHora(s.creadaEn, zona)}</Typography>
          <Resultado s={s} zona={zona} />
        </Box>
      ))}
    </Box>
  )
}

export function Pie({ nombre = 'Páginas del historial', pagina, total, movil, onPagina }: { nombre?: string; pagina: number; total: number; movil: boolean; onPagina: (n: number) => void }) {
  const paginas = paginasDe(total, TAMANO_HISTORIAL)
  if (movil) {
    return (
      <Box sx={{ p: 3, display: 'grid', gap: 2 }}>
        <Typography sx={{ ...SECUNDARIO, textAlign: 'center' }}>{textoPagina(pagina, paginas, total)}</Typography>
        {paginas > 1 && (
          <Box component="nav" aria-label={nombre} sx={{ display: 'flex', gap: 2 }}>
            <Button variant="outlined" disabled={pagina <= 1} onClick={() => onPagina(pagina - 1)} sx={{ flex: 1 }}><span aria-hidden="true">‹&nbsp;</span>Anterior</Button>
            <Button variant="outlined" disabled={pagina >= paginas} onClick={() => onPagina(pagina + 1)} sx={{ flex: 1 }}>Siguiente<span aria-hidden="true">&nbsp;›</span></Button>
          </Box>
        )}
      </Box>
    )
  }
  return (
    <Box sx={{ px: 4, py: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, flexWrap: 'wrap' }}>
      <Typography sx={SECUNDARIO}>{textoConteo(pagina, total)}</Typography>
      {paginas > 1 && (
        <Pagination aria-label={nombre} count={paginas} page={pagina} color="primary" onChange={(_, n) => onPagina(n)}
          getItemAriaLabel={(tipo, n, actual) => tipo === 'previous' ? 'Página anterior' : tipo === 'next' ? 'Página siguiente' : actual ? `Página ${n}` : `Ir a la página ${n}`} />
      )}
    </Box>
  )
}

function Vacio({ conFiltro }: { conFiltro: boolean }) {
  return (
    <Box role="status" sx={{ textAlign: 'center', px: 4, py: 10, display: 'grid', gap: 1.5 }}>
      <Typography sx={{ fontWeight: 700 }}>{conFiltro ? 'Sin resultados' : 'Sin solicitudes resueltas'}</Typography>
      <Typography>{conFiltro ? 'Ninguna solicitud coincide con estos filtros.' : 'Aquí aparecen al aprobarse o rechazarse.'}</Typography>
    </Box>
  )
}

/** Spec 035 (R6, frames 17 a 19): todas las resueltas de la privada, la última primero. Filtros y página van en la URL. Solo supervisor y administrador. */
export function HistorialDeSolicitudes() {
  const [params, setParams] = useSearchParams()
  const f = filtrosDe(params)
  const pagina = paginaDe(params)
  const historial = useHistorial(f, pagina)
  const zona = useConfiguracion().data?.zonaHoraria
  const movil = useBajoMd()
  const region = useRef<HTMLElement>(null)
  const alReves = fechasAlReves(f)

  // El total es de estos filtros solo si la respuesta es la suya (no la anterior, que se conserva mientras llega).
  const ultima = historial.data && !historial.isPlaceholderData && !alReves ? paginasDe(historial.data.total, TAMANO_HISTORIAL) : null
  useEffect(() => {
    const corregidos = paginaCorregida(params, ultima)
    if (corregidos) setParams(corregidos, { replace: true })
  }, [params, ultima, setParams])

  const irAPagina = (n: number) => {
    setParams(conPagina(params, n), { flushSync: true })
    region.current?.focus()
  }
  const quitar = () => {
    setParams({ vista: 'historial' }, { flushSync: true })
    // «Quitar filtros» desaparece: el foco va al primer filtro.
    document.getElementById('historial-tipo')?.focus()
  }

  let cuerpo
  if (alReves) cuerpo = null // El campo dice por qué; ni se pregunta ni se deja lo de otros filtros.
  else if (historial.isError) cuerpo = <Box sx={{ p: 4 }}><ErrorConReintento error={historial.error} onReintentar={() => void historial.refetch()} /></Box>
  else if (!historial.data || (ultima !== null && pagina > ultima) || (historial.isPlaceholderData && historial.data.items.length === 0)) cuerpo = <Cargando filas={5} />
  else if (historial.data.total === 0) cuerpo = <Vacio conFiltro={hayFiltros(f)} />
  else {
    const { items, total } = historial.data
    const Filas = movil ? EnLista : EnTabla
    cuerpo = (
      <>
        <Filas items={items} zona={zona} ocupada={historial.isPlaceholderData} />
        <Pie pagina={Math.min(pagina, paginasDe(total, TAMANO_HISTORIAL))} total={total} movil={movil} onPagina={irAPagina} />
      </>
    )
  }
  return (
    <Box ref={region} component="section" tabIndex={-1} aria-label="Historial de solicitudes" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, outline: 'none' }}>
      {/* Se reemplaza la entrada del historial del navegador: Atrás sale de los filtros, no pasa por cada uno. `flushSync`: con el
          repintado en segundo plano, dos cambios seguidos partirían de la misma URL y el segundo borraría el primero. */}
      <FiltrosDelHistorial f={f} onCambio={(c) => setParams(conFiltros(params, c), { replace: true, flushSync: true })} onQuitar={quitar} />
      {cuerpo}
    </Box>
  )
}

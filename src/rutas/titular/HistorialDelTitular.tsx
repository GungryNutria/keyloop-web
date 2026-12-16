import CheckIcon from '@mui/icons-material/Check'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import Pagination from '@mui/material/Pagination'
import Typography from '@mui/material/Typography'
import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { formatoFechaHora } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
import { useHistorial } from './datos'
import {
  autorizoTexto, conFiltro, conPagina, etiquetaTipo, FILTROS, filtroDe, motivoTexto, notaDeRegistro, paginaCorregida, paginaDe, paginas, quienLoHizo,
  textoConteo, textoPaginaMovil, textoVacio, type Movimiento,
} from './historial'
import { Seccion } from './Seccion'

// Spec 016 (docs/diseno/016/spec/01-historial.md): pestaña Historial de la ficha. Solo se monta con `bitacora.ver` (Ficha.tsx).

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
const ID_TITULO = 'sec-historial'
const SECUNDARIO = { color: 'text.secondary', fontSize: 14, lineHeight: '20px' } as const

function Fila({ m, zona }: { m: Movimiento; zona: string }) {
  const motivo = motivoTexto(m)
  const autorizo = autorizoTexto(m)
  return (
    <Box component="li" sx={{
      borderTop: 1, borderColor: 'hairline', py: 3, display: 'grid', gap: { xs: 1, md: 4 },
      gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '148px minmax(0, 1fr) 220px' }, alignItems: 'start',
    }}>
      <Typography sx={{ ...MONO, ...SECUNDARIO, fontSize: 13, whiteSpace: 'nowrap', pt: { md: 0.5 } }}>{formatoFechaHora(m.en, zona)}</Typography>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 600, lineHeight: '24px', overflowWrap: 'anywhere' }}>
          <Box component="span" sx={{ display: 'inline-block', border: 1, borderColor: 'inputBorder', borderRadius: '2px', px: 1, mr: 2, fontSize: 12, fontWeight: 400, lineHeight: '18px', verticalAlign: 'text-bottom' }}>
            {etiquetaTipo(m.tipo)}
          </Box>
          {m.frase}
        </Typography>
        {motivo && <Typography sx={{ ...SECUNDARIO, overflowWrap: 'anywhere' }}>{motivo}</Typography>}
      </Box>
      <Box sx={{ minWidth: 0, overflowWrap: 'anywhere', pt: { md: 0.5 } }}>
        <Typography sx={{ fontSize: 14, lineHeight: '20px' }}>{quienLoHizo(m)}</Typography>
        {autorizo && <Typography sx={SECUNDARIO}>{autorizo}</Typography>}
      </Box>
    </Box>
  )
}

export function HistorialDelTitular({ id, zona }: { id: string; zona: string }) {
  const [params, setParams] = useSearchParams()
  const filtro = filtroDe(params)
  const pagina = paginaDe(params)
  const historial = useHistorial(id, filtro, pagina)
  const movil = useBajoSm()
  // Total real de páginas solo con la respuesta de esta consulta (no con la del filtro o la página anterior).
  const ultima = historial.data && !historial.isPlaceholderData ? paginas(historial.data.cantidad) : null
  useEffect(() => {
    const corregidos = paginaCorregida(params, ultima)
    if (corregidos) setParams(corregidos, { replace: true })
  }, [params, ultima, setParams])

  const irAPagina = (n: number) => {
    setParams(conPagina(params, n))
    document.getElementById(ID_TITULO)?.focus()
  }
  const nota = historial.data && (
    <Typography sx={{ fontSize: 13, lineHeight: '18px', color: 'text.secondary' }}>{notaDeRegistro(historial.data.primerRegistro, zona)}</Typography>
  )

  let cuerpo
  if (historial.isError) {
    cuerpo = <Box sx={{ pb: 4 }}><ErrorConReintento error={historial.error} onReintentar={() => void historial.refetch()} /></Box>
  } else if (!historial.data || (ultima !== null && pagina > ultima)
    || (historial.isPlaceholderData && historial.data.items.length === 0 && historial.data.cantidad > 0)) {
    // Fuera de rango no se pinta la página vacía: el efecto de arriba ya lleva a la última. Mientras llega esa página, la
    // respuesta conservada (UX-D9) es la vacía del rango inválido: tampoco se pinta.
    cuerpo = <Cargando filas={5} />
  } else if (historial.data.cantidad === 0) {
    cuerpo = (
      <Box role="status" sx={{ borderTop: 1, borderColor: 'hairline', textAlign: 'center', py: 8 }}>
        <Typography sx={{ fontWeight: 700 }}>Sin movimientos</Typography>
        <Typography>{textoVacio(filtro)}</Typography>
      </Box>
    )
  } else {
    const { items, cantidad } = historial.data
    const total = paginas(cantidad)
    cuerpo = (
      <>
        <Box component="ul" aria-label="Movimientos del titular" aria-busy={historial.isPlaceholderData} sx={{ m: 0, p: 0, listStyle: 'none' }}>
          {items.map((m) => <Fila key={m.id} m={m} zona={zona} />)}
        </Box>
        <Box sx={{ borderTop: 1, borderColor: 'hairline', py: 3 }}>
          {total === 1 ? (
            <Typography sx={{ ...SECUNDARIO, textAlign: movil ? 'center' : 'left' }}>{textoConteo(pagina, cantidad)}</Typography>
          ) : movil ? (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Typography sx={{ ...SECUNDARIO, textAlign: 'center' }}>{textoPaginaMovil(pagina, cantidad)}</Typography>
              <Box component="nav" aria-label="Páginas del historial" sx={{ display: 'flex', gap: 2 }}>
                <Button variant="outlined" disabled={pagina <= 1} onClick={() => irAPagina(pagina - 1)} sx={{ flex: 1, minHeight: 44 }}>
                  <span aria-hidden="true">‹&nbsp;</span>Anterior
                </Button>
                <Button variant="outlined" disabled={pagina >= total} onClick={() => irAPagina(pagina + 1)} sx={{ flex: 1, minHeight: 44 }}>
                  Siguiente<span aria-hidden="true">&nbsp;›</span>
                </Button>
              </Box>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, flexWrap: 'wrap' }}>
              <Typography sx={SECUNDARIO}>{textoConteo(pagina, cantidad)}</Typography>
              <Pagination aria-label="Páginas del historial" count={total} page={Math.min(pagina, total)} color="primary" onChange={(_, n) => irAPagina(n)}
                getItemAriaLabel={(tipo, n, actual) => tipo === 'previous' ? 'Página anterior' : tipo === 'next' ? 'Página siguiente' : tipo === 'first' ? 'Primera página' : tipo === 'last' ? 'Última página' : actual ? `Página ${n}` : `Ir a la página ${n}`} />
            </Box>
          )}
        </Box>
      </>
    )
  }

  return (
    <Seccion id={ID_TITULO} titulo="Historial" enfocable accion={!movil && nota}>
      <Box sx={{ px: 4 }}>
        {movil && nota && <Box sx={{ mb: 2 }}>{nota}</Box>}
        <Box role="group" aria-label="Filtrar movimientos" sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, pb: 3, pt: { xs: 0, md: 1 } }}>
          {FILTROS.map((f) => {
            const elegido = f.valor === filtro
            return (
              <Chip key={f.valor} label={f.etiqueta} clickable aria-pressed={elegido} color={elegido ? 'primary' : 'default'} variant={elegido ? 'filled' : 'outlined'}
                icon={elegido ? <CheckIcon aria-hidden="true" sx={{ fontSize: 18 }} /> : undefined} onClick={() => setParams(conFiltro(params, f.valor))}
                sx={{ height: { xs: 44, md: 32 }, fontSize: 14, px: 1 }} />
            )
          })}
        </Box>
        {cuerpo}
      </Box>
    </Seccion>
  )
}

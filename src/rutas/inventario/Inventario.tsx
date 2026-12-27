import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useEffect, useState } from 'react'
import { Link as EnlaceRuta, useLocation, useNavigationType, useSearchParams } from 'react-router-dom'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { useBajoSm } from '../../lib/medidas'
import { useInventario } from './datos'
import { Enlace, MarcaDeInventario, MONO, TarjetaDatos } from './piezas'
import { consultaDe, diaDe, FILTROS, miles, MINIMO_DE_BUSQUEDA, MOTIVO, textoDePagina, urlDe, type Consulta, type TagInventario } from './textos'

const Agregar = () => <Button component={EnlaceRuta} to="/inventario/agregar" variant="contained" sx={{ minHeight: { xs: 48, md: 36 } }}>Agregar TAGs</Button>

/** Spec 041 (frames 01 a 04): los totales son el filtro; filtro, búsqueda y página van en la URL. */
export function Inventario() {
  const [params, setParams] = useSearchParams()
  const movil = useBajoSm()
  const consulta = consultaDe(params)
  const lista = useInventario(consulta)
  // Lo que se teclea va aparte: la URL cambia un poco después, y tecleando rápido se perdían dígitos.
  const [escrito, setEscrito] = useState(consulta.q)
  const { key, state } = useLocation() as { key: string; state: { propio?: boolean } | null }
  const deAfuera = useNavigationType() === 'POP' || !state?.propio
  const [visto, setVisto] = useState(key)
  // Otra cosa movió la URL («Atrás», el menú): el campo la sigue. Por navegación y no por `q`: el menú puede llegar con la misma búsqueda.
  if (key !== visto) { setVisto(key); if (deAfuera) setEscrito(consulta.q) }
  const ir = (x: Consulta, replace = false) => { setEscrito(x.q); setParams(urlDe(x), { replace, state: { propio: true } }) }

  // Una página que ya no existe (se quitaron TAGs, o la URL es vieja): a la última.
  const d = lista.data
  const ultima = d && !lista.isPlaceholderData ? Math.max(1, Math.ceil(d.cantidad / d.tamano)) : null
  const fuera = ultima !== null && consulta.pagina > ultima
  useEffect(() => { if (fuera) setParams(urlDe({ ...consultaDe(params), pagina: ultima }), { replace: true, state: { propio: true } }) }, [fuera, ultima, params, setParams])

  const vacio = d?.totales.todos === 0
  const cabecera = (
    <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' }, gap: 2, mb: 3 }}>
      <Typography variant="h1" component="h1">Inventario de TAGs</Typography>
      {d && !vacio && <Agregar />}
    </Box>
  )
  if (!d) return <>{cabecera}{lista.isError ? <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} /> : <Cargando />}</>
  if (vacio) {
    return (
      <>
        {cabecera}
        <Panel aria-label="Sin TAGs">
          <Box sx={{ display: 'grid', justifyItems: 'center', gap: 2, textAlign: 'center', py: 4 }}>
            <Typography variant="h2" component="h2" sx={{ fontSize: 17, fontWeight: 700 }}>Todavía no hay TAGs registrados</Typography>
            <Typography>La caja solo vende los TAGs que estén aquí. Agrega los que tienes.</Typography>
            <Agregar />
          </Box>
        </Panel>
      </>
    )
  }
  const corta = consulta.q.length > 0 && consulta.q.length < MINIMO_DE_BUSQUEDA
  return (
    <>
      {cabecera}
      <Box role="group" aria-label="Filtrar por estado" sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(5, minmax(0, 1fr))' }, gap: 2, mb: 3 }}>
        {FILTROS.map((f) => {
          const elegido = consulta.estado === f.estado
          return (
            // Elegir un estado deja la búsqueda: se busca en todos.
            <ButtonBase key={f.etiqueta} aria-pressed={elegido} onClick={() => ir({ estado: f.estado, q: '', pagina: 1 })}
              sx={{
                display: 'block', textAlign: 'left', px: 3, py: 2, minHeight: 64, borderRadius: 1.5, bgcolor: elegido ? '#EEF2FA' : 'background.paper', gridColumn: f.estado ? undefined : { xs: '1 / -1', md: 'auto' },
                boxShadow: (t) => `inset 0 0 0 ${elegido ? 2 : 1}px ${elegido ? t.palette.primary.main : t.palette.hairline}`, '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 },
              }}>
              <Box component="span" sx={{ display: 'block', color: elegido ? 'primary.dark' : 'text.secondary', fontWeight: elegido ? 700 : 400 }}>{f.etiqueta}</Box>
              <Box component="span" sx={{ ...MONO, display: 'block', fontSize: 22, lineHeight: '28px', fontWeight: 700, color: 'text.primary' }}>{miles(d.totales[f.total])}</Box>
            </ButtonBase>
          )
        })}
      </Box>
      <Box sx={{ width: { xs: '100%', sm: 280 }, mb: 3, '& input': MONO, '& input::placeholder': { fontFamily: 'fontFamily' } }}>
        <Campo etiqueta="Buscar por número" id="inventario-buscar" value={escrito} placeholder="Completo o los últimos 4" autoComplete="off" slotProps={{ htmlInput: { inputMode: 'numeric' } }}
          helperText={corta ? 'Escribe al menos 4 dígitos.' : undefined}
          onChange={(e) => ir({ estado: null, q: e.target.value.replace(/\D/g, '').slice(0, 8), pagina: 1 }, true)} />
      </Box>
      <Box aria-busy={lista.isPlaceholderData} sx={lista.isPlaceholderData ? { opacity: 0.6 } : undefined}>
        {d.items.length === 0 ? <Panel><Typography role="status">{consulta.q && !corta ? 'Ningún TAG con ese número.' : 'No hay TAGs en este estado.'}</Typography></Panel>
          : movil ? <Tarjetas items={d.items} busqueda={params.toString()} /> : <Tabla items={d.items} busqueda={params.toString()} />}
      </Box>
      {d.items.length > 0 && (
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 2, mt: 3 }}>
          <Typography role="status" color="text.secondary">{textoDePagina(d)}</Typography>
          {d.cantidad > d.tamano && (
            <Box component="nav" aria-label="Páginas" sx={{ display: 'flex', gap: 2, '& .MuiButton-root': { flex: { xs: 1, sm: 'none' }, minHeight: { xs: 44, md: 36 } } }}>
              <Button variant="outlined" disabled={d.pagina <= 1} onClick={() => ir({ ...consulta, pagina: d.pagina - 1 })}>‹ Anterior</Button>
              <Button variant="outlined" disabled={d.pagina * d.tamano >= d.cantidad} onClick={() => ir({ ...consulta, pagina: d.pagina + 1 })}>Siguiente ›</Button>
            </Box>
          )}
        </Box>
      )}
      {lista.isError && <Box sx={{ mt: 3 }}><ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} /></Box>}
    </>
  )
}

interface PropsDeLista { items: TagInventario[]; /** Para volver a la lista como estaba. */ busqueda: string }
const Numero = ({ t, busqueda }: { t: TagInventario; busqueda: string }) => <Enlace a={`/inventario/${t.numero}`} estado={{ busqueda }} mono>{t.numero}</Enlace>

function Tabla({ items, busqueda }: PropsDeLista) {
  return (
    <Panel>
      <Table aria-label="TAGs del inventario">
        <TableHead><TableRow>{['Número', 'Estado', 'Persona', 'Desde'].map((k) => <TableCell key={k}>{k}</TableCell>)}</TableRow></TableHead>
        <TableBody>
          {items.map((t) => (
            <TableRow key={t.numero}>
              <TableCell><Numero t={t} busqueda={busqueda} /></TableCell>
              <TableCell><MarcaDeInventario estado={t.estado} />{t.motivoBloqueo && <Box component="span" sx={{ ml: 1, color: 'text.secondary' }}>{MOTIVO[t.motivoBloqueo]}</Box>}</TableCell>
              <TableCell>{t.persona?.nombre ?? '—'}</TableCell>
              <TableCell>{diaDe(t.desde)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Panel>
  )
}

function Tarjetas({ items, busqueda }: PropsDeLista) {
  return (
    <Box component="ul" aria-label="TAGs del inventario" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
      {items.map((t) => (
        <TarjetaDatos key={t.numero} titulo={<Numero t={t} busqueda={busqueda} />} marca={<MarcaDeInventario estado={t.estado} />}
          pares={[...(t.persona ? [['Persona', t.persona.nombre] as const] : []), ...(t.motivoBloqueo ? [['Motivo', MOTIVO[t.motivoBloqueo]] as const] : []), ['Desde', diaDe(t.desde)]]} />
      ))}
    </Box>
  )
}

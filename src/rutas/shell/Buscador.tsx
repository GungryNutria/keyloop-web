import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CheckIcon from '@mui/icons-material/Check'
import Checkbox from '@mui/material/Checkbox'
import Chip from '@mui/material/Chip'
import FormControlLabel from '@mui/material/FormControlLabel'
import InputBase from '@mui/material/InputBase'
import Typography from '@mui/material/Typography'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useState, type RefObject } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/cliente'
import type { components, operations } from '../../api/tipos'
import { EstadoCobranza, MarcaAccesoPadres } from '../../componentes/Indicadores'
import { Tecla } from '../../componentes/Tecla'
import { exigir } from '../../sesion/sesion'
import { colores } from '../../tema/tokens'
import { sePuedeListar } from '../caja/lista'

type Resultado = components['schemas']['ResultadoBusquedaDto']

const TIPO: Record<Resultado['tipo'], string> = {
  titular: 'Titular', tag: 'TAG', vehiculo: 'Vehículo', unidad: 'Unidad', ticket: 'Ticket', marbete: 'Marbete',
}

type FiltroEstado = NonNullable<NonNullable<operations['BusquedaController_buscar_v1']['parameters']['query']>['estado']>

// Spec 017 (UX-W2-4, P-A): el filtro viaja como `estado` y se aplica en el servidor, antes del tope de 10 resultados.
// `moroso` trae cualquier TAG en SUSPENDER (keyloop-api #69). Spec 019 (UX-1): `suspendido` vuelve con otro sentido, los TAGs con
// suspensión vigente (los suspendió un supervisor), y es el tercer filtro.
const FILTROS: { valor: FiltroEstado | null; etiqueta: string }[] = [
  { valor: null, etiqueta: 'Todos' },
  { valor: 'moroso', etiqueta: 'Moroso' },
  { valor: 'suspendido', etiqueta: 'Suspendido' },
]
const CON_TAGS: Record<FiltroEstado, string> = { moroso: 'con TAGs morosos', suspendido: 'con TAGs suspendidos' }

/**
 * "Moroso" si el resultado tiene algún TAG en SUSPENDER (`tagsEnSuspender`; `tagsMorosos` son solo los de 2 cortes o más) y
 * "Suspendido" si tiene alguno con suspensión vigente (spec 019, `tagsSuspendidos`). Spec 028: el acceso de padres lleva su etiqueta.
 */
function Pildoras({ r }: { r: Resultado }) {
  const suspendidos = r.tagsSuspendidos ?? 0
  const sinAcceso = r.accesoPadresSuspendido === true
  if (r.tagsEnSuspender <= 0 && suspendidos <= 0 && !sinAcceso) return null
  return (
    <Box sx={{ display: 'flex', gap: 1, flexShrink: 0, flexWrap: 'wrap' }}>
      {r.tagsEnSuspender > 0 && <EstadoCobranza estado="SUSPENDER" />}
      {suspendidos > 0 && <EstadoCobranza estado="OK" suspendido={{ desde: null }} />}
      {sinAcceso && <MarcaAccesoPadres />}
    </Box>
  )
}

const destino = (r: Resultado) => (r.tipo === 'unidad' ? `/unidad/${r.id}` : `/titular/${r.titularId ?? r.id}`)

// FX-8 y capturas 09 y 10: la búsqueda siempre visible. Mientras se escribe, lo escrito nunca se
// bloquea y los resultados de una consulta vieja no se mezclan con los de la nueva.
// `movil` (UX-D7): los resultados ocupan la pantalla debajo de la barra, de 56 px o más cada uno, y Esc la cierra.
export function Buscador({ campo, movil = false, onCerrar, topResultados = 56, onVerEnLaLista }: { /** Spec 056: lo escrito, en la lista de Caja. */ onVerEnLaLista?: (q: string) => void; campo: RefObject<HTMLInputElement | null>; movil?: boolean; onCerrar?: () => void; topResultados?: number }) {
  const navegar = useNavigate()
  const [texto, setTexto] = useState('')
  const [consulta, setConsulta] = useState('')
  const [bajas, setBajas] = useState(false)
  const [estado, setEstado] = useState<FiltroEstado | null>(null)
  const [indice, setIndice] = useState(0)
  const [enfocado, setEnfocado] = useState(false)
  const idLista = useId()

  useEffect(() => {
    const t = setTimeout(() => setConsulta(texto.trim()), 150)
    return () => clearTimeout(t)
  }, [texto])

  const busqueda = useQuery({
    queryKey: ['busqueda', consulta, bajas, estado],
    queryFn: () => exigir(api.GET('/api/v1/busqueda', { params: { query: { q: consulta, incluirBajas: bajas, ...(estado ? { estado } : {}) } } })),
    enabled: consulta !== '',
  })

  const esperando = texto.trim() !== '' && (texto.trim() !== consulta || busqueda.isFetching)
  const resultados = !esperando && busqueda.data ? busqueda.data.resultados : []
  const abierto = enfocado && texto.trim() !== ''

  // El filtro se conserva mientras el desplegable esté abierto; vuelve a "Todos" al abrir un resultado o con Esc.
  function limpiar() {
    setTexto('')
    setConsulta('')
    setEstado(null)
  }

  function abrir(r: Resultado | undefined) {
    if (!r) return
    limpiar()
    navegar(destino(r))
  }

  return (
    // El foco puede estar en el campo o en los chips del filtro: el desplegable se cierra solo si sale de la búsqueda.
    <Box sx={{ position: 'relative', flex: 1, maxWidth: 640, color: 'text.primary' }} role="search"
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setEnfocado(false) }}>
      <Box
        sx={{
          height: { xs: 44, md: 36 }, display: 'flex', alignItems: 'center', gap: 2, px: 3, border: 1, borderColor: 'inputBorder', borderRadius: 1.5, bgcolor: 'background.paper',
          '&:focus-within': { outline: `2px solid ${colores.focus}`, borderColor: colores.focus },
        }}
      >
        <InputBase
          inputRef={campo}
          value={texto}
          onChange={(e) => { setTexto(e.target.value); setIndice(0) }}
          onFocus={() => setEnfocado(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIndice((i) => Math.min(i + 1, resultados.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setIndice((i) => Math.max(i - 1, 0)) }
            else if (e.key === 'Enter') { e.preventDefault(); abrir(resultados[indice]) }
            else if (e.key === 'Escape') { limpiar(); onCerrar?.() }
          }}
          placeholder="Buscar por nombre, TAG, placas, teléfono, unidad o folio"
          inputProps={{
            'aria-label': 'Buscar', spellCheck: false, autoComplete: 'off', role: 'combobox', 'aria-expanded': abierto, 'aria-controls': idLista,
            'aria-activedescendant': resultados[indice] ? `${idLista}-${indice}` : undefined, 'aria-autocomplete': 'list',
            enterKeyHint: 'search',
          }}
          sx={{ flex: 1, alignSelf: 'stretch', fontSize: { xs: 16, md: 15 } }}
        />
        <Tecla>Ctrl K</Tecla>
      </Box>

      {abierto && (
        <Box
          sx={movil
            ? { position: 'fixed', top: `calc(${topResultados}px + env(safe-area-inset-top))`, left: 0, right: 0, bottom: 0, zIndex: 10, bgcolor: 'background.default', overflow: 'auto', p: 0 }
            : { position: 'absolute', top: 40, left: 0, right: 0, zIndex: 10, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, boxShadow: 8, p: 1.5 }}
        >
          {/* Las flechas no recorren los chips (↑↓ y Enter siguen en los resultados): se llega con Tab. */}
          <Box role="group" aria-label="Filtrar por estado"
            onKeyDown={(e) => { if (e.key === 'Escape') { limpiar(); campo.current?.focus(); onCerrar?.() } }}
            sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, px: 2, pt: { xs: movil ? 3 : 1, md: 0.5 }, pb: { xs: 2, md: 1.5 }, mb: 1, borderBottom: 1, borderColor: 'hairline', ...(movil ? { bgcolor: 'background.paper' } : {}) }}>
            <Typography variant="body2" aria-hidden="true" sx={{ color: 'text.secondary', display: { xs: 'none', md: 'block' }, mr: 0.5 }}>Estado</Typography>
            {FILTROS.map((f) => {
              const elegido = f.valor === estado
              return (
                <Chip key={f.etiqueta} label={f.etiqueta} clickable aria-pressed={elegido} color={elegido ? 'primary' : 'default'} variant={elegido ? 'filled' : 'outlined'}
                  icon={elegido ? <CheckIcon aria-hidden="true" sx={{ fontSize: 16 }} /> : undefined}
                  // Con el ratón el foco se queda en el campo: ↑↓ y Enter siguen funcionando después de elegir.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { setEstado(f.valor); setIndice(0) }}
                  sx={{ height: { xs: 44, md: 28 }, fontSize: 14, fontWeight: 600, px: 0.5 }} />
              )
            })}
          </Box>
          <Typography variant="body2" role="status" sx={{ color: 'text.secondary', px: 2, py: 1 }}>
            {esperando || busqueda.isPending
              ? 'Buscando…'
              : busqueda.isError
                ? 'No se pudo buscar. Revisa la conexión y vuelve a escribir.'
                : resultados.length === 0
                  ? `Sin resultados${estado ? ` ${CON_TAGS[estado]}` : ''} para ${consulta}`
                  : `${resultados.length} ${resultados.length === 1 ? 'resultado' : 'resultados'}${estado ? ` ${CON_TAGS[estado]}` : ''} · la coincidencia exacta va primero`}
          </Typography>
          <Box id={idLista} role="listbox" aria-label="Resultados" sx={{ m: 0, p: 0 }}>
            {resultados.map((r, i) => (
              <Box
                key={`${r.tipo}-${r.id}`}
                id={`${idLista}-${i}`}
                role="option"
                aria-selected={i === indice}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => abrir(r)}
                sx={{
                  // En móvil las píldoras bajan a una tercera línea (UX-W2-4).
                  display: 'flex', justifyContent: 'space-between', gap: movil ? 1 : 3, alignItems: movil ? 'stretch' : 'center', flexDirection: movil ? 'column' : 'row', px: 2.5, py: 2, cursor: 'pointer', borderRadius: 1, minHeight: { xs: movil ? 56 : 44, md: 'auto' },
                  ...(movil ? { bgcolor: 'background.paper', borderRadius: 0, borderBottom: 1, borderBottomColor: 'hairline' } : {}),
                  borderLeft: 3, borderLeftColor: i === indice ? 'primary.main' : 'transparent', bgcolor: i === indice ? 'rgba(56, 88, 144, 0.10)' : movil ? 'background.paper' : 'transparent',
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: 15 }}>
                    <Box component="span" sx={{ color: 'text.secondary' }}>{TIPO[r.tipo]} </Box>
                    {r.titulo}
                    {r.exacta && <Box component="span" sx={{ ml: 1.5, fontSize: 13, color: 'primary.main' }}>exacta</Box>}
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary' }} noWrap>
                    {[r.titularNombre && r.titularNombre !== r.titulo ? r.titularNombre : null, r.tipoTitular, r.domicilio, `coincide: ${r.coincide}`, `${r.numeroDeTags} ${r.numeroDeTags === 1 ? 'TAG' : 'TAGs'}`].filter(Boolean).join(' · ')}
                  </Typography>
                </Box>
                <Pildoras r={r} />
              </Box>
            ))}
          </Box>
          {!esperando && busqueda.data && resultados.length === 0 && (
            <FormControlLabel sx={{ px: 1 }} label="Incluir bajas" control={<Checkbox checked={bajas} onChange={(e) => setBajas(e.target.checked)} />} />
          )}
          {onVerEnLaLista && !esperando && sePuedeListar(consulta) && (
            // `/busqueda` trae 10 a lo más; la lista, todos. Las flechas y Enter siguen en los resultados: aquí se llega con Tab.
            <Button variant="text" fullWidth onMouseDown={(e) => e.preventDefault()} onClick={() => { const q = consulta; limpiar(); onVerEnLaLista(q) }}
              onKeyDown={(e) => { if (e.key === 'Escape') { limpiar(); campo.current?.focus(); onCerrar?.() } }}
              sx={{ justifyContent: 'flex-start', textAlign: 'left', px: 2.5, mt: 1, minHeight: { xs: 48, md: 36 }, borderTop: 1, borderColor: 'hairline', borderRadius: 0, ...(movil ? { bgcolor: 'background.paper' } : {}) }}>
              Ver en la lista todos los titulares con «{consulta}»
            </Button>
          )}
          <Typography variant="body2" sx={{ color: 'text.secondary', px: 2, pt: 1, display: { xs: movil ? 'block' : 'none', md: 'block' } }}>
            {movil ? 'Toca un resultado para abrir su ficha.' : '↑ ↓ mueven la selección · Enter abre la ficha · Esc limpia'}
          </Typography>
        </Box>
      )}
    </Box>
  )
}

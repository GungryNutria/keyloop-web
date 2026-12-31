import AddIcon from '@mui/icons-material/Add'
import Autocomplete from '@mui/material/Autocomplete'
import Box from '@mui/material/Box'
import { useState } from 'react'
import { Campo } from '../../componentes/Campo'
import { buscar, normalizar, type Nivel } from '../../lib/domicilio'

export interface Opcion {
  id: string
  nombre: string
  /** A la derecha: cuántos hay abajo, o si está vacío. */
  derecha?: string
  /** «Sin edificio» y «Sin colonia»: fuera del orden, al principio o al final. */
  aparte?: 'antes' | 'despues'
}

export const ETIQUETA: Record<Nivel, string> = { colonia: 'Colonia', calle: 'Calle', edificio: 'Edificio o torre', interior: 'Departamento o casa' }

const AGREGAR = '+agregar'
const REINTENTAR = '+reintentar'
const OPACO = (color: string) => ({ bgcolor: 'background.paper', backgroundImage: `linear-gradient(${color}, ${color})` })

/** Un nivel del domicilio: una lista en la que se escribe. */
export function CampoDeNivel({ nivel, etiqueta = ETIQUETA[nivel], id, opciones, valor, onElegir, onAgregar, cargando, fallo, onReintentar, bloqueado, detras = false, error, ayuda, autoFocus }: {
  nivel: Nivel
  etiqueta?: string
  id: string
  opciones: readonly Opcion[]
  valor: Opcion | null
  onElegir: (id: string) => void
  /** Con lo que se había escrito. Sin él, solo se elige de la lista. */
  onAgregar?: (texto: string) => void
  cargando: boolean
  fallo: boolean
  onReintentar: () => void
  /** Por qué todavía no se puede elegir. */
  bloqueado: string | null
  /** Con el diálogo de agregar encima: el foco que pase por aquí no abre la lista. */
  detras?: boolean
  error?: string
  ayuda?: string
  /** En un diálogo: el foco llega aquí al abrirlo, sin abrir la lista. */
  autoFocus?: boolean
}) {
  // Lo escrito vive aquí hasta elegir: salir del campo no elige nada y regresa lo que había.
  const [texto, setTexto] = useState<string | null>(null)
  const [abierta, setAbierta] = useState(false)
  const escrito = texto?.trim() ?? ''

  const filtrar = (q: string): Opcion[] => {
    if (fallo) return [{ id: REINTENTAR, nombre: 'No se pudo cargar. Reintentar' }]
    if (cargando) return []
    const n = normalizar(q)
    const aparte = (donde: Opcion['aparte']) => opciones.filter((o) => o.aparte === donde && (n.length < 2 ? !n : normalizar(o.nombre).includes(n)))
    return [...aparte('antes'), ...buscar(nivel, opciones.filter((o) => !o.aparte), q), ...aparte('despues'), ...(onAgregar ? [{ id: AGREGAR, nombre: `No está en la lista: agregar${q.trim() ? ` «${q.trim()}»` : ''}` }] : [])]
  }
  const elegir = (o: Opcion) => {
    // Si se escribió el nombre exacto, MUI no llama `onInputChange` al elegirlo: lo escrito se suelta aquí, al cerrar la lista y al salir del campo.
    setTexto(null)
    if (o.id === REINTENTAR) onReintentar()
    else if (o.id === AGREGAR) onAgregar?.(escrito)
    else onElegir(o.id)
  }

  return (
    <Box sx={{ minWidth: 0, ...(bloqueado ? { '& label': { color: 'text.secondary' } } : {}) }}>
      <Autocomplete<Opcion, false, true>
        id={id}
        open={abierta && !detras}
        onOpen={() => { if (!detras) setAbierta(true) }}
        onClose={(_, motivo) => { setAbierta(false); if (motivo === 'selectOption') setTexto(null) }}
        // Cierra siempre: si el foco entra y sale antes de pintarse (al cerrar el diálogo pasa por aquí y salta al nivel que sigue), MUI abre la lista,
        // cree que sigue cerrada y no la cierra; ya sin foco, ni Esc ni un clic fuera la quitan.
        onBlur={() => { setTexto(null); setAbierta(false) }}
        options={opciones}
        // Sin botón de borrar: para cambiarlo se elige otro.
        disableClearable
        value={valor as Opcion}
        inputValue={bloqueado ? '' : texto ?? valor?.nombre ?? ''}
        // «reset» llega con cualquier repintado (compara el valor por identidad): si se le hiciera caso, una lista que termina de cargar borraría lo que se escribe.
        onInputChange={(_, v, motivo) => { if (motivo !== 'reset') setTexto(motivo === 'input' ? v : null) }}
        onChange={(_, o) => elegir(o)}
        filterOptions={(_, { inputValue }) => filtrar(inputValue)}
        getOptionLabel={(o) => o.nombre}
        getOptionKey={(o) => o.id}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        disabled={!!bloqueado}
        loading={cargando}
        loadingText="Cargando…"
        noOptionsText="No hay ninguno con ese nombre."
        openText="Ver la lista"
        closeText="Ocultar la lista"
        openOnFocus={!autoFocus}
        selectOnFocus
        // Sin nada escrito no se resalta nada: el segundo Enter de quien acaba de elegir no escoge por su cuenta en la lista que sigue.
        autoHighlight={escrito !== '' || fallo}
        disableCloseOnSelect={fallo}
        slotProps={{
          listbox: { 'aria-label': etiqueta, 'aria-labelledby': undefined, sx: { p: 0, maxHeight: 264 } },
        }}
        renderOption={({ key, ...props }, o) => (o.id === AGREGAR ? (
          <Box component="li" key={key} {...props} sx={{
            '&&': { position: 'sticky', bottom: 0, zIndex: 1, bgcolor: 'background.paper', borderTop: 1, borderColor: 'hairline', gap: 2, py: 2, color: 'primary.main', fontWeight: 600, minHeight: { xs: 48, md: 36 }, lineHeight: 1.4 },
            '&&.Mui-focused': OPACO('rgba(56, 88, 144, 0.12)'),
          }}>
            <AddIcon aria-hidden="true" sx={{ fontSize: 22, flexShrink: 0 }} /><Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{o.nombre}</Box>
          </Box>
        ) : (
          <Box component="li" key={key} {...props} sx={{ '&&': { justifyContent: 'space-between', gap: 2, minHeight: { xs: 48, md: 34 } } }}>
            <Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{o.nombre}</Box>
            {o.derecha && <Box component="span" sx={{ color: 'text.secondary', fontSize: 13, whiteSpace: 'nowrap', flexShrink: 0 }}>{o.derecha}</Box>}
          </Box>
        ))}
        renderInput={(params) => (
          <Campo {...params} etiqueta={etiqueta} placeholder={bloqueado ?? 'Escribe o elige…'} error={!!error} helperText={error ?? ayuda} autoFocus={autoFocus} />
        )}
      />
    </Box>
  )
}

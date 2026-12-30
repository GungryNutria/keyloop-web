import SearchIcon from '@mui/icons-material/Search'
import Autocomplete from '@mui/material/Autocomplete'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ErrorDeApi } from '../../api/errores'
import { Campo } from '../../componentes/Campo'
import { leerLibres } from './libres'

// Lupa de la caja (spec 041): el número del TAG nuevo se escribe como siempre o se elige de los libres del inventario. Lo que se elige
// solo llena el campo; la revisión «Libre» de siempre (`useDisponibilidad`) sigue mandando.

export const CLAVE_LIBRES = 'tags-libres'
export const SIN_LIBRES = 'No hay TAGs libres. Pide a un supervisor que registre un bloque en Inventario.'
export const AFINAR = 'Escribe más dígitos para afinar.'
const MAS = '__mas__'

/** Con una API anterior (404) o sin permiso (403) no hay lupa: se escribe el número como antes. */
const sinLupa = (e: unknown) => e instanceof ErrorDeApi && (e.estado === 404 || e.estado === 403)

interface Props {
  etiqueta: string
  id: string
  valor: string
  onNumero: (n: string) => void
  /** Los números ya escritos en otros renglones del mismo cobro o alta: no se sugieren. */
  excluir: string[]
  error?: boolean
  helperText?: ReactNode
  autoFocus?: boolean
  /** Enter con la lista cerrada (o sin nada resaltado) sigue siendo de la pantalla. */
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void
}

export function CampoNumeroDeTag({ etiqueta, id, valor, onNumero, excluir, error, helperText, autoFocus, onKeyDown }: Props) {
  const [abierta, setAbierta] = useState(false)
  // En un ref y no en estado: volver a pintar al resaltar hace que MUI pierda la opción resaltada con las flechas.
  const resaltado = useRef<string | null>(null)
  // Lo que se busca: lo escrito a medias; con el campo vacío o completo, todos (la lupa ofrece otro).
  const prefijo = valor.length > 0 && valor.length < 8 ? valor : ''
  const [consulta, setConsulta] = useState(prefijo)
  useEffect(() => {
    const t = setTimeout(() => setConsulta(prefijo), 150)
    return () => clearTimeout(t)
  }, [prefijo])
  const excluidos = [...new Set(excluir.filter((n) => n && n !== valor))].sort()
  const libres = useQuery({
    queryKey: [CLAVE_LIBRES, consulta, excluidos],
    queryFn: () => leerLibres(consulta, excluidos),
    retry: false,
    // Sin parpadeo: mientras llega lo nuevo se queda la lista anterior.
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  })

  const alEscribir = (texto: string) => onNumero(texto.replace(/\D/g, '').slice(0, 8))
  // Sin lupa se queda el mismo campo (no se vuelve a montar: no pierde el foco ni lo escrito), solo que la lista ya no abre.
  const conLupa = !sinLupa(libres.error)
  const abierto = abierta && conLupa

  const visibles = libres.data?.numeros ?? []
  const opciones = libres.data?.hayMas ? [...visibles, MAS] : visibles
  const sinNada = libres.isError ? 'No se pudieron leer los TAGs libres. Escribe el número.' : consulta ? 'Ningún TAG libre empieza con esos dígitos.' : SIN_LIBRES

  return (
    <Autocomplete<string>
      id={id}
      options={opciones}
      // La API ya filtra por los dígitos escritos. El adorno del final es solo la lupa: sin cruz para borrar ni flecha.
      filterOptions={(x) => x}
      getOptionDisabled={(o) => o === MAS}
      value={null}
      inputValue={valor}
      onInputChange={(_, texto, motivo) => {
        // Elegir una opción la escribe por `onChange`; los «reset» de MUI no deben borrar lo que se tecleó.
        if (motivo !== 'input') return
        alEscribir(texto)
        const n = texto.replace(/\D/g, '').slice(0, 8)
        setAbierta(n.length > 0 && n.length < 8)
      }}
      onChange={(_, elegido) => { if (elegido && elegido !== MAS) { onNumero(elegido); setAbierta(false) } }}
      open={abierto}
      onOpen={() => {}}
      onClose={() => setAbierta(false)}
      onHighlightChange={(_, o) => { resaltado.current = o }}
      onKeyDown={(e) => { if (!(abierto && resaltado.current && resaltado.current !== MAS)) onKeyDown?.(e) }}
      loading={libres.isPending}
      loadingText="Buscando TAGs libres…"
      noOptionsText={sinNada}
      clearOnBlur={false}
      autoHighlight={false}
      forcePopupIcon={false}
      // El Autocomplete agrega su propio relleno: el campo medía 42 px y no 36, y su texto no quedaba a la altura de los demás.
      sx={{ '& .MuiOutlinedInput-root.MuiInputBase-sizeSmall': { py: 0, pl: 0, '& .MuiAutocomplete-input': { p: '6px 12px' } } }}
      // El tema deja los Paper planos: la lista necesita fondo, borde y sombra para no mezclarse con lo de abajo.
      slotProps={{ paper: { elevation: 8, sx: { bgcolor: 'background.paper', border: 1, borderColor: 'hairline' } } }}
      renderOption={({ key, ...props }, o) => (
        <li key={key} {...props} style={o === MAS ? { opacity: 1, fontStyle: 'italic' } : { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' }}>
          {o === MAS ? AFINAR : o}
        </li>
      )}
      renderInput={(params) => (
        <Campo
          etiqueta={etiqueta} error={error} helperText={helperText} autoFocus={autoFocus}
          id={params.id}
          disabled={params.disabled}
          slotProps={{
            ...params.slotProps,
            htmlInput: { ...params.slotProps.htmlInput, inputMode: 'numeric' },
            input: {
              ...params.slotProps.input,
              endAdornment: conLupa && (
                <InputAdornment position="end">
                  <IconButton edge="end" aria-label="Ver TAGs libres" aria-controls={abierto ? `${id}-listbox` : undefined} aria-expanded={abierto}
                    // 44 px para el dedo también en el iPad horizontal (el tema solo los agranda bajo md); el margen negativo no agranda el campo.
                    sx={{ minWidth: 44, minHeight: 44, my: -1 }}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { document.getElementById(id)?.focus(); setAbierta((a) => !a) }}>
                    <SearchIcon aria-hidden="true" />
                  </IconButton>
                </InputAdornment>
              ),
            },
          }}
        />
      )}
    />
  )
}

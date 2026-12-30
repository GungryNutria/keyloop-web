import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { Campo } from '../../componentes/Campo'
import { Panel } from '../../componentes/Panel'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'

export interface UnidadElegida {
  id: string
  clave: string
}

// Campo "Unidad (obligatoria)" de la captura B1: se busca por clave o texto ("torre b 204") entre las unidades existentes.
// También lo usa "Cambiar tipo" (SPEC 005), que no crea unidades: de ahí el `id` y el texto sin resultados propios.
export function SelectorUnidad({ elegida, onElegir, error, id = 'alta-unidad', sinResultados = 'Ninguna unidad coincide. Créala a la derecha.' }: {
  elegida: UnidadElegida | null
  onElegir: (u: UnidadElegida | null) => void
  error?: string
  id?: string
  sinResultados?: string
}) {
  const [texto, setTexto] = useState('')
  const [consulta, setConsulta] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setConsulta(texto.trim()), 150)
    return () => clearTimeout(t)
  }, [texto])
  const buscar = useQuery({
    queryKey: ['unidades-buscar', consulta],
    queryFn: () => exigir(api.GET('/api/v1/busqueda', { params: { query: { q: consulta } } })),
    enabled: consulta.length >= 2 && !elegida,
  })
  const unidades = (buscar.data?.resultados ?? []).filter((r) => r.tipo === 'unidad')

  if (elegida) {
    return (
      <Box>
        <Typography variant="subtitle2">Unidad</Typography>
        <Typography role="status">
          {elegida.clave}{' '}
          <Button variant="text" size="small" onClick={() => onElegir(null)}>Cambiar</Button>
        </Typography>
      </Box>
    )
  }
  const abierta = consulta.length >= 2
  return (
    // Esc con la lista abierta solo la cierra (dentro de un diálogo, no lo cierra a él).
    <Box onKeyDown={(e) => { if (e.key === 'Escape' && abierta) { e.stopPropagation(); setConsulta('') } }}>
      <Campo etiqueta="Unidad (obligatoria)" id={id} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Clave o texto: UNO-B-204, torre b 204"
        error={!!error} helperText={error} inputMode="search" />
      {abierta && (
        <Box role="listbox" aria-label="Unidades" sx={{ border: 1, borderColor: 'hairline', borderRadius: 1.5, mt: 1, bgcolor: 'background.paper' }}>
          {buscar.isFetching && <Typography variant="body2" sx={{ color: 'text.secondary', p: 2 }}>Buscando…</Typography>}
          {unidades.map((u) => (
            <Box key={u.id} role="option" aria-selected={false} tabIndex={0} sx={{ p: 2, cursor: 'pointer', '&:hover, &:focus-visible': { bgcolor: 'rgba(56, 88, 144, 0.10)' } }}
              onClick={() => onElegir({ id: u.id, clave: u.titulo })}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onElegir({ id: u.id, clave: u.titulo }) } }}>
              {u.titulo}{u.domicilio ? ` · ${u.domicilio}` : ''}
            </Box>
          ))}
          {!buscar.isFetching && unidades.length === 0 && <Typography variant="body2" sx={{ color: 'text.secondary', p: 2 }}>{sinResultados}</Typography>}
        </Box>
      )}
    </Box>
  )
}

// Panel "Crear unidad": solo si no existe. Si la clave ya existe, la API avisa y se ofrece usarla (UNIDAD_DUPLICADA).
export function CrearUnidad({ onCreada }: { onCreada: (u: UnidadElegida) => void }) {
  const calles = useQuery({ queryKey: ['calles'], queryFn: () => exigir(api.GET('/api/v1/calles')) })
  const [calleId, setCalleId] = useState('')
  const [edificio, setEdificio] = useState('')
  const [interior, setInterior] = useState('')
  const [errorEdificio, setErrorEdificio] = useState<string | null>(null)
  const calle = calleId || calles.data?.[0]?.id || ''
  const crear = useMutation({
    mutationFn: () => exigir(api.POST('/api/v1/unidades', { body: { calleId: calle, interior: interior.trim(), edificio: edificio.trim() } })),
    onSuccess: (u) => onCreada({ id: u.id, clave: u.clave }),
  })
  const existente = crear.error instanceof ErrorDeApi && crear.error.error.codigo === 'UNIDAD_DUPLICADA' ? (crear.error.error.detalles?.existente as UnidadElegida | undefined) : undefined

  return (
    <Panel titulo="Crear unidad">
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>Solo si no existe. Si la clave que resulta ya existe, se avisa y se ofrece usarla.</Typography>
      <Box sx={{ display: 'grid', gap: 3 }}>
        <Campo etiqueta="Calle (catálogo)" select value={calle} onChange={(e) => setCalleId(e.target.value)}>
          {(calles.data ?? []).map((c) => <MenuItem key={c.id} value={c.id}>{c.nombre}</MenuItem>)}
        </Campo>
        <Campo etiqueta="Edificio o torre" id="crear-edificio" value={edificio} onChange={(e) => { setEdificio(e.target.value); setErrorEdificio(null) }} error={!!errorEdificio} helperText={errorEdificio} />
        <Campo etiqueta="Depto o casa" value={interior} onChange={(e) => setInterior(e.target.value)} />
        {existente ? (
          <Box role="alert" sx={{ border: 1, borderColor: 'primary.main', borderRadius: 1.5, p: 3 }}>
            <Typography sx={{ fontWeight: 700 }}>La unidad {existente.clave} ya existe.</Typography>
            <Button variant="text" onClick={() => onCreada(existente)}>Usar esa unidad</Button>
          </Box>
        ) : (
          mensajeDe(crear.error) && <Typography role="alert" color="error">{mensajeDe(crear.error)}</Typography>
        )}
        <Button variant="outlined" disabled={!interior.trim() || crear.isPending || !calle} onClick={() => {
          // Q-43: el edificio es obligatorio en el alta manual.
          if (!edificio.trim()) { setErrorEdificio('Escribe el edificio o torre.'); document.getElementById('crear-edificio')?.focus(); return }
          crear.mutate()
        }}>
          Crear unidad
        </Button>
      </Box>
    </Panel>
  )
}

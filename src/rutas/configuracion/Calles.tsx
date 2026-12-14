import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel, PanelConfirmar } from '../../componentes/Panel'
import { Tecla } from '../../componentes/Tecla'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from './datos'

type Calle = components['schemas']['CalleDto']

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
const normalizarClave = (c: string) => c.trim().toUpperCase()
const unidadesTexto = (n: number) => `${n} ${n === 1 ? 'unidad' : 'unidades'}`
const esConUnidades = (error: unknown) => error instanceof ErrorDeApi && error.error.codigo === 'CALLE_CON_UNIDADES'

/** `detalles.unidades` del 409 CALLE_CON_UNIDADES; `undefined` si el error es otro o no trae el número. */
function unidadesDe(error: unknown): number | undefined {
  if (!esConUnidades(error)) return undefined
  const n = (error as ErrorDeApi).error.detalles?.unidades
  return typeof n === 'number' ? n : undefined
}

const enfocar = (selector: string) => setTimeout(() => document.querySelector<HTMLElement>(selector)?.focus(), 0)
const botonEditar = (c: Calle) => `[data-editar-calle="${c.id}"]`

// Catálogo de calles (SPEC 004, mockups 01 a 03): la unidad (UNO-B-204) se arma con la clave corta de la calle.
// Solo se elimina una calle sin unidades y su clave no cambia si ya tiene unidades (la API responde 409).
export function Calles() {
  const lista = useQuery({ queryKey: ['calles'], queryFn: () => exigir(api.GET('/api/v1/calles')) })
  const clientes = useQueryClient()
  const avisar = useAviso()
  const [nombre, setNombre] = useState('')
  const [clave, setClave] = useState('')
  const [editando, setEditando] = useState<Calle | null>(null)
  const [eliminando, setEliminando] = useState<Calle | null>(null)
  const refrescar = () => clientes.invalidateQueries({ queryKey: ['calles'] })

  const crear = useMutation({
    mutationFn: () => exigir(api.POST('/api/v1/calles', { body: { nombre: nombre.trim(), claveCorta: normalizarClave(clave) } })),
    onSuccess: () => { void refrescar(); setNombre(''); setClave('') },
  })
  const eliminar = useMutation({
    mutationFn: (c: Calle) => exigir(api.POST('/api/v1/calles/{id}/baja', { params: { path: { id: c.id } } })),
    onSuccess: async () => {
      await refrescar()
      setEliminando(null)
      avisar('Calle eliminada')
      // La fila ya no existe: el foco va al primer campo de Nueva calle.
      enfocar('#calle-nueva-nombre')
    },
  })

  // El foco inicial de la confirmación va a Volver (el primer botón), no a la acción que elimina.
  const idEliminando = eliminando?.id
  useEffect(() => {
    if (idEliminando) enfocar('[data-confirmar-calle] button')
  }, [idEliminando])

  if (lista.isPending) return <Cargando />
  if (lista.isError) return <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} />

  const abrirEdicion = (c: Calle) => { setEliminando(null); eliminar.reset(); setEditando(c) }
  const abrirEliminar = (c: Calle) => { setEditando(null); eliminar.reset(); setEliminando(c) }
  const cerrarEdicion = (c: Calle) => { setEditando(null); enfocar(botonEditar(c)) }
  const n = unidadesDe(eliminar.error)
  const errorEliminar = eliminando && n !== undefined
    ? `La calle ${eliminando.nombre} tiene ${unidadesTexto(n)}; no se puede eliminar. Solo se elimina una calle sin unidades.`
    : mensajeDe(eliminar.error)

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.5fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
      <Box sx={{ display: 'grid', gap: 4, minWidth: 0 }}>
        <Panel titulo="Calles">
          {lista.data.length === 0 ? (
            <Typography color="text.secondary">Todavía no hay calles. Agrega la primera para poder crear unidades.</Typography>
          ) : (
            <Table aria-label="Calles">
              <TableHead>
                <TableRow>
                  <TableCell>Nombre</TableCell>
                  <TableCell>Clave corta</TableCell>
                  <TableCell align="right">Acciones</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {lista.data.map((c) => {
                  const enEdicion = editando?.id === c.id
                  return (
                    <TableRow key={c.id} sx={enEdicion ? { bgcolor: 'action.selected' } : undefined}>
                      <TableCell sx={enEdicion ? { fontWeight: 700 } : undefined}>{c.nombre}</TableCell>
                      <TableCell sx={MONO}>{c.claveCorta}</TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        {enEdicion ? (
                          <Typography component="span" variant="body2" color="text.secondary">Editando</Typography>
                        ) : (
                          <>
                            <Button variant="text" size="small" data-editar-calle={c.id} aria-label={`Editar la calle ${c.nombre}`} onClick={() => abrirEdicion(c)}>Editar</Button>
                            <Button variant="text" size="small" color="error" aria-label={`Eliminar la calle ${c.nombre}`} onClick={() => abrirEliminar(c)} sx={{ ml: 1 }}>Eliminar</Button>
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            Solo se elimina una calle sin unidades. La clave corta no cambia si la calle ya tiene unidades.
          </Typography>
        </Panel>
        {eliminando && (
          <Box data-confirmar-calle>
            <PanelConfirmar
              titulo={`Eliminar la calle ${eliminando.nombre}`}
              nota="Deja de aparecer aquí y al crear unidades. Se puede crear otra calle con el mismo nombre."
              textoConfirmar="Eliminar"
              cargando={eliminar.isPending}
              error={errorEliminar}
              onConfirmar={() => eliminar.mutate(eliminando)}
              onVolver={() => { const c = eliminando; setEliminando(null); eliminar.reset(); enfocar(botonEditar(c)) }}
            />
          </Box>
        )}
      </Box>

      {editando ? (
        <EditarCalle
          key={editando.id}
          calle={editando}
          onCancelar={() => cerrarEdicion(editando)}
          onGuardada={async () => { await refrescar(); avisar('Calle guardada'); cerrarEdicion(editando) }}
        />
      ) : (
        <Panel titulo="Nueva calle">
          <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (nombre.trim() && clave.trim()) crear.mutate() }} sx={{ display: 'grid', gap: 3 }}>
            <Campo etiqueta="Nombre" id="calle-nueva-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <Campo etiqueta="Clave corta (para la clave de la unidad)" value={clave} onChange={(e) => setClave(e.target.value)} />
            {mensajeDe(crear.error) && <Typography role="alert" color="error">{mensajeDe(crear.error)}</Typography>}
            <Button type="submit" variant="contained" disabled={!nombre.trim() || !clave.trim() || crear.isPending}>Agregar calle</Button>
          </Box>
        </Panel>
      )}
    </Box>
  )
}

/** Panel "Editar la calle X": el PATCH lleva solo lo que cambió; el 409 de la clave se dice junto al campo. */
function EditarCalle({ calle, onCancelar, onGuardada }: { calle: Calle; onCancelar: () => void; onGuardada: () => Promise<void> }) {
  const [nombre, setNombre] = useState(calle.nombre)
  const [clave, setClave] = useState(calle.claveCorta)
  const cambios: components['schemas']['EditarCalleDto'] = {
    ...(nombre.trim() !== calle.nombre ? { nombre: nombre.trim() } : {}),
    ...(normalizarClave(clave) !== calle.claveCorta ? { claveCorta: normalizarClave(clave) } : {}),
  }
  const hayCambios = Object.keys(cambios).length > 0
  const guardar = useMutation({
    mutationFn: () => exigir(api.PATCH('/api/v1/calles/{id}', { params: { path: { id: calle.id } }, body: cambios })),
    onSuccess: onGuardada,
    onError: (e) => { if (esConUnidades(e)) enfocar('#calle-editar-clave') },
  })
  const conUnidades = esConUnidades(guardar.error)
  const n = unidadesDe(guardar.error)
  const errorClave = !conUnidades ? null : n !== undefined
    ? `La calle ${calle.nombre} tiene ${unidadesTexto(n)}; no se puede cambiar su clave corta. El nombre sí se puede cambiar.`
    : mensajeDe(guardar.error)
  const errorGeneral = conUnidades ? null : mensajeDe(guardar.error)
  const puedeGuardar = hayCambios && !!nombre.trim() && !!clave.trim() && !guardar.isPending
  const titulo = `Editar la calle ${calle.nombre}`

  return (
    <Panel titulo={titulo} destacado aria-label={titulo}>
      <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (puedeGuardar) guardar.mutate() }}
        onKeyDown={(e) => { if (e.key === 'Escape') onCancelar() }} sx={{ display: 'grid', gap: 3 }}>
        <Campo etiqueta="Nombre" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Campo etiqueta="Clave corta (para la clave de la unidad)" id="calle-editar-clave" value={clave}
          onChange={(e) => { setClave(e.target.value); if (conUnidades) guardar.reset() }}
          error={!!errorClave} helperText={errorClave ?? undefined} />
        {errorGeneral && <Typography role="alert" color="error">{errorGeneral}</Typography>}
        <Box sx={{ display: 'flex', gap: 3, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <Button variant="outlined" onClick={onCancelar} sx={{ gap: 2 }}>Cancelar <Tecla>Esc</Tecla></Button>
          <Button type="submit" variant="contained" disabled={!puedeGuardar} sx={{ gap: 2 }}>
            Guardar cambios <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
          </Button>
        </Box>
      </Box>
    </Panel>
  )
}

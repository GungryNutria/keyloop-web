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
import { MoverUnidades, type Transferencia } from './MoverUnidades'
import { avisoMovidas, unidadesTexto } from './textosCalles'

type Calle = components['schemas']['CalleDto']

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
const normalizarClave = (c: string) => c.trim().toUpperCase()
const esConUnidades = (error: unknown) => error instanceof ErrorDeApi && error.error.codigo === 'CALLE_CON_UNIDADES'

/** `detalles.unidades` del 409 CALLE_CON_UNIDADES; `undefined` si el error es otro o no trae el número. */
function unidadesDe(error: unknown): number | undefined {
  if (!esConUnidades(error)) return undefined
  const n = (error as ErrorDeApi).error.detalles?.unidades
  return typeof n === 'number' ? n : undefined
}

const enfocar = (selector: string) => setTimeout(() => document.querySelector<HTMLElement>(selector)?.focus(), 0)
const botonEditar = (c: Calle) => `[data-editar-calle="${c.id}"]`
const botonMover = (c: Calle) => `[data-mover-calle="${c.id}"]`
const botonEliminar = (c: Calle) => `[data-eliminar-calle="${c.id}"]`
// Consultas que muestran la clave o el domicilio de una unidad: cambian al mover las unidades de calle (SPEC 009).
const CONSULTAS_CON_CLAVE = [['calles'], ['busqueda'], ['unidades-buscar'], ['unidad'], ['titular'], ['sin-telefono'], ['ticket']]

// Catálogo de calles (SPEC 004, mockups 01 a 03): la unidad (UNO-B-204) se arma con la clave corta de la calle.
// Solo se elimina una calle sin unidades y su clave no cambia si ya tiene unidades (la API responde 409).
// SPEC 009: "Mover unidades" pasa todas las unidades a otra calle (y opcionalmente la elimina), mockups 01 a 07.
export function Calles() {
  const lista = useQuery({ queryKey: ['calles'], queryFn: () => exigir(api.GET('/api/v1/calles')) })
  const clientes = useQueryClient()
  const avisar = useAviso()
  const [nombre, setNombre] = useState('')
  const [clave, setClave] = useState('')
  const [editando, setEditando] = useState<Calle | null>(null)
  const [eliminando, setEliminando] = useState<Calle | null>(null)
  const [moviendo, setMoviendo] = useState<{ calle: Calle; desdeEliminar: boolean } | null>(null)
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
    // Lista vieja: la calle ya tenía unidades; se refresca para que la fila muestre el número real.
    onError: (e) => { if (esConUnidades(e)) void refrescar() },
  })

  // El foco inicial de la confirmación va a Volver (el primer botón), no a la acción que elimina.
  const idEliminando = eliminando?.id
  useEffect(() => {
    if (idEliminando) enfocar('[data-confirmar-calle] button')
  }, [idEliminando])

  if (lista.isPending) return <Cargando />
  if (lista.isError) return <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} />

  const abrirEdicion = (c: Calle) => { setEliminando(null); setMoviendo(null); eliminar.reset(); setEditando(c) }
  const abrirEliminar = (c: Calle) => { setEditando(null); setMoviendo(null); eliminar.reset(); setEliminando(c) }
  const abrirMover = (c: Calle, desdeEliminar: boolean) => { setEditando(null); setEliminando(null); eliminar.reset(); setMoviendo({ calle: c, desdeEliminar }) }
  const cerrarEdicion = (c: Calle) => { setEditando(null); enfocar(botonEditar(c)) }
  const cerrarMover = () => {
    if (!moviendo) return
    setMoviendo(null)
    enfocar(moviendo.desdeEliminar ? botonEliminar(moviendo.calle) : botonMover(moviendo.calle))
  }
  const movidas = async (r: Transferencia) => {
    await Promise.all(CONSULTAS_CON_CLAVE.map((queryKey) => clientes.invalidateQueries({ queryKey })))
    setMoviendo(null)
    avisar(avisoMovidas(r.unidades.length, r.origen.nombre, r.destino, r.origenEnBaja))
    // Con baja la fila ya no existe (como Eliminar); sin baja, la fila ya no tiene "Mover unidades".
    enfocar(r.origenEnBaja ? '#calle-nueva-nombre' : botonEditar(r.origen))
  }
  const n = unidadesDe(eliminar.error)
  const errorEliminar = eliminando && n !== undefined
    ? `La calle ${eliminando.nombre} tiene ${unidadesTexto(n)}; no se puede eliminar. Solo se elimina una calle sin unidades.`
    : mensajeDe(eliminar.error)
  // Con unidades, Eliminar no intenta la baja: ofrece moverlas y eliminar después (P2). N viene de la lista o del 409.
  const nAtajo = n ?? eliminando?.unidades ?? 0
  // La fila en movimiento toma el conteo fresco de la lista (tras un 409 de lista vieja, el del 409).
  const origen = moviendo && { ...moviendo.calle, ...lista.data.find((c) => c.id === moviendo.calle.id) }

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.5fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
      <Box sx={{ display: 'grid', gap: 4, minWidth: 0 }}>
        <Panel titulo="Calles">
          {lista.data.length === 0 ? (
            <Typography sx={{ color: 'text.secondary' }}>Todavía no hay calles. Agrega la primera para poder crear unidades.</Typography>
          ) : (
            <Table aria-label="Calles">
              <TableHead>
                <TableRow>
                  <TableCell>Nombre</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap', px: 2 }}>Clave corta</TableCell>
                  <TableCell align="right" sx={{ px: 2 }}>Unidades</TableCell>
                  <TableCell align="right" sx={{ pl: 2 }}>Acciones</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {lista.data.map((c) => {
                  const enEdicion = editando?.id === c.id
                  const enMovimiento = moviendo?.calle.id === c.id
                  const marcada = enEdicion || enMovimiento
                  return (
                    <TableRow key={c.id} sx={marcada ? { bgcolor: 'action.selected' } : undefined}>
                      {/* El nombre es la única columna que se parte: los botones de Acciones sin ancho mínimo y las demás columnas con menos
                          aire, para que quepa en una línea a 1366 px (frame 01). */}
                      <TableCell sx={marcada ? { fontWeight: 700 } : undefined}>{c.nombre}</TableCell>
                      <TableCell sx={{ ...MONO, px: 2 }}>{c.claveCorta}</TableCell>
                      <TableCell align="right" sx={{ ...MONO, px: 2 }}>{c.unidades}</TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap', pl: 2 }}>
                        {marcada ? (
                          <Typography component="span" variant="body2" sx={{ color: 'text.secondary' }}>{enEdicion ? 'Editando' : 'Moviendo unidades'}</Typography>
                        ) : (
                          <>
                            {c.unidades > 0 && (
                              <Button variant="text" size="small" data-mover-calle={c.id} aria-label={`Mover unidades de la calle ${c.nombre}`} onClick={() => abrirMover(c, false)} sx={{ minWidth: 0, px: 2 }}>Mover unidades</Button>
                            )}
                            <Button variant="text" size="small" data-editar-calle={c.id} aria-label={`Editar la calle ${c.nombre}`} onClick={() => abrirEdicion(c)} sx={{ minWidth: 0, px: 2, ml: 1 }}>Editar</Button>
                            <Button variant="text" size="small" color="error" data-eliminar-calle={c.id} aria-label={`Eliminar la calle ${c.nombre}`} onClick={() => abrirEliminar(c)} sx={{ minWidth: 0, px: 2, ml: 1 }}>Eliminar</Button>
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>
            Solo se elimina una calle sin unidades; si tiene, primero muévelas a otra calle. La clave corta no cambia si la calle ya tiene unidades.
          </Typography>
        </Panel>
        {eliminando && (
          <Box data-confirmar-calle>
            <PanelConfirmar
              titulo={`Eliminar la calle ${eliminando.nombre}`}
              nota={eliminando.unidades > 0
                ? `La calle ${eliminando.nombre} tiene ${unidadesTexto(eliminando.unidades)}: no se puede eliminar así. Muévelas a otra calle y se elimina después.`
                : 'Deja de aparecer aquí y al crear unidades. Se puede crear otra calle con el mismo nombre.'}
              textoConfirmar={nAtajo > 0 ? `Mover sus ${unidadesTexto(nAtajo)} y eliminar` : 'Eliminar'}
              teclaEnter={nAtajo === 0}
              cargando={eliminar.isPending}
              error={errorEliminar}
              onConfirmar={() => (nAtajo > 0 ? abrirMover({ ...eliminando, unidades: nAtajo }, true) : eliminar.mutate(eliminando))}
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
      ) : origen ? (
        <MoverUnidades
          key={origen.id}
          calle={origen}
          calles={lista.data}
          desdeEliminar={moviendo.desdeEliminar}
          onCancelar={cerrarMover}
          onMovidas={movidas}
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

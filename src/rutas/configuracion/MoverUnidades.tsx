import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import CircularProgress from '@mui/material/CircularProgress'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { Campo } from '../../componentes/Campo'
import { Panel } from '../../componentes/Panel'
import { Tecla } from '../../componentes/Tecla'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from './datos'
import { conflictosDe, introMover, lineasConflicto, resumenMover, textoBotonMover, tituloConflicto } from './textosCalles'

type Calle = components['schemas']['CalleDto']
export type Transferencia = components['schemas']['TransferenciaCalleDto']

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
const Clave = ({ children }: { children: string }) => <Box component="span" sx={MONO}>{children}</Box>

/**
 * Panel "Mover las unidades de la calle X" (SPEC 009, R-5, frames 03 a 06): todo o nada; el 409 lista las claves que
 * chocan y no se movió nada. Siempre manda `darDeBaja` (true/false).
 */
export function MoverUnidades({ calle, calles, desdeEliminar, onCancelar, onMovidas }: {
  calle: Calle
  calles: Calle[]
  desdeEliminar: boolean
  onCancelar: () => void
  onMovidas: (r: Transferencia) => Promise<void>
}) {
  const clientes = useQueryClient()
  const [destinoId, setDestinoId] = useState('')
  const [darDeBaja, setDarDeBaja] = useState(desdeEliminar)
  const alerta = useRef<HTMLDivElement>(null)
  const idResumen = useId()
  const idAviso = useId()
  const idCasilla = useId()
  const opciones = calles.filter((c) => c.id !== calle.id)
  const destino = opciones.find((c) => c.id === destinoId) ?? null
  const n = calle.unidades

  const mover = useMutation({
    mutationFn: (cuerpo: components['schemas']['TransferirCalleDto']) =>
      exigir(api.POST('/api/v1/calles/{id}/transferir', { params: { path: { id: calle.id } }, body: cuerpo })),
    onSuccess: onMovidas,
    onError: (e) => {
      if (conflictosDe(e)) return
      // 400/404: la lista de calles cambió por fuera; el destino vuelve a "Elige la calle" si ya no está activo.
      void clientes.invalidateQueries({ queryKey: ['calles'] })
      if (e instanceof ErrorDeApi && e.estado === 404) setDestinoId('')
    },
  })
  const conflictos = conflictosDe(mover.error)
  // El 409 recibe el foco (tabIndex=-1) para que se lea la lista completa.
  useEffect(() => { if (conflictosDe(mover.error)) alerta.current?.focus() }, [mover.error])

  const puedeMover = !!destino && !mover.isPending
  const limpiar = () => { if (mover.error) mover.reset() }
  const titulo = `Mover las unidades de la calle ${calle.nombre}`

  return (
    <Panel titulo={titulo} destacado aria-label={titulo}>
      <Box component="form" noValidate
        onSubmit={(e) => { e.preventDefault(); if (puedeMover) mover.mutate({ calleDestinoId: destino.id, darDeBaja }) }}
        // Enter envía desde el select ya elegido (spec de UX, Teclado); sin destino, Enter abre la lista como siempre.
        onKeyDownCapture={(e) => {
          if (e.key === 'Enter' && destino && (e.target as HTMLElement).getAttribute('role') === 'combobox') { e.preventDefault(); e.stopPropagation(); e.currentTarget.requestSubmit() }
        }}
        onKeyDown={(e) => { if (e.key === 'Escape') onCancelar() }} sx={{ display: 'grid', gap: 3 }}>
        <Typography>{introMover(n, calle.nombre)}</Typography>
        {/* La región viva de la vista previa queda siempre montada (el lector anuncia al elegir); vacía no ocupa lugar. */}
        <Box>
          <Campo etiqueta="Mover a" id="mover-destino" select autoFocus value={destinoId} disabled={opciones.length === 0}
            onChange={(e) => { setDestinoId(e.target.value); limpiar() }}
            helperText={opciones.length === 0 ? 'No hay otra calle. Agrega una en Nueva calle y vuelve aquí.' : !destino ? `Calles activas de esta privada, sin ${calle.nombre}.` : undefined}
            slotProps={{ select: { displayEmpty: true } }}>
            <MenuItem value="" disabled>Elige la calle</MenuItem>
            {opciones.map((c) => <MenuItem key={c.id} value={c.id}>{`${c.nombre} (${c.claveCorta})`}</MenuItem>)}
          </Campo>
          <Box aria-live="polite" sx={destino ? { mt: 3, px: 3, py: 2, bgcolor: 'background.default', border: 1, borderColor: 'hairline', borderRadius: 1 } : undefined}>
            {destino && (
              <Typography sx={{ fontWeight: 700 }}>
                Las claves cambian de <Clave>{`${calle.claveCorta}-…`}</Clave> a <Clave>{`${destino.claveCorta}-…`}</Clave>
              </Typography>
            )}
          </Box>
        </Box>
        {/* La ayuda queda bajo la etiqueta, alineada con el texto y no con la casilla. */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', alignItems: 'center', ml: '-11px' }}>
          <Checkbox id={`${idCasilla}-casilla`} checked={darDeBaja} onChange={(e) => { setDarDeBaja(e.target.checked); limpiar() }}
            slotProps={{ input: { 'aria-describedby': idCasilla } }} />
          <Typography component="label" htmlFor={`${idCasilla}-casilla`} sx={{ cursor: 'pointer' }}>{`Eliminar la calle ${calle.nombre} después`}</Typography>
          <Typography id={idCasilla} variant="body2" sx={{ color: 'text.secondary', gridColumn: 2, mt: -1 }}>Deja de aparecer aquí y al crear unidades.</Typography>
        </Box>
        {/* P6: sin colores de cobranza; es la consecuencia del cambio, como la advertencia de PanelConfirmar. */}
        <Box role="note" id={idAviso} sx={{ px: 3, py: 2, border: 1, borderColor: 'text.primary', borderRadius: 1 }}>
          <Typography sx={{ fontWeight: 700 }}>Si vuelves a importar el Excel viejo, se deshace la mudanza.</Typography>
          <Typography>
            {`La importación ubica cada unidad por el nombre de su calle: las filas que todavía digan ${calle.nombre} regresarían a esa calle. Antes de importar de nuevo, cambia ${calle.nombre} por la calle nueva en el Excel.`}
          </Typography>
        </Box>
        {conflictos ? (
          <Box ref={alerta} role="alert" tabIndex={-1} sx={{ px: 3, py: 2, border: 1, borderColor: 'error.main', borderRadius: 1, outlineOffset: 2 }}>
            {conflictos.length === 0 ? (
              // D-1: un choque de última hora (23505) llega sin lista; solo se dice que no se movió nada.
              <Typography color="error" sx={{ fontWeight: 700 }}>{mensajeDe(mover.error)}</Typography>
            ) : (
              <Conflictos conflictos={conflictos} destino={destino?.nombre ?? ''} />
            )}
          </Box>
        ) : mover.error ? (
          <Typography role="alert" color="error">{mensajeDe(mover.error)}</Typography>
        ) : null}
        <Typography id={idResumen}>{resumenMover(n, calle.nombre, destino?.nombre ?? null, darDeBaja)}</Typography>
        <Box sx={{ display: 'flex', gap: 3, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <Button variant="outlined" onClick={onCancelar} sx={{ gap: 2 }}>Cancelar <Tecla>Esc</Tecla></Button>
          <Button type="submit" variant="contained" disabled={!puedeMover} aria-describedby={`${idResumen} ${idAviso}`} sx={{ gap: 2 }}>
            {mover.isPending ? <CircularProgress size={18} color="inherit" aria-label="Moviendo" /> : textoBotonMover(n)}
            <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
          </Button>
        </Box>
      </Box>
    </Panel>
  )
}

function Conflictos({ conflictos, destino }: { conflictos: NonNullable<ReturnType<typeof conflictosDe>>; destino: string }) {
  const { visibles, mas } = lineasConflicto(conflictos)
  return (
    <>
      <Typography color="error" sx={{ fontWeight: 700 }}>{tituloConflicto(conflictos.length, destino)}</Typography>
      <Box component="ul" sx={{ my: 1, pl: 3 }}>
        {visibles.map((c) => (
          <li key={c.unidadId}><Typography><Clave>{c.clave}</Clave> pasaría a <Clave>{c.claveDestino}</Clave>, que ya existe.</Typography></li>
        ))}
        {mas && <li><Typography>{mas}</Typography></li>}
      </Box>
      <Typography>Elige otra calle, o corrige esas unidades y vuelve a intentarlo.</Typography>
    </>
  )
}

import DirectionsCarIcon from '@mui/icons-material/DirectionsCar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ErrorDeApi } from '../api/errores'
import type { components } from '../api/tipos'
import { useAviso } from '../componentes/Avisos'
import { Campo } from '../componentes/Campo'
import { CampoPlacas } from '../componentes/CampoPlacas'
import { FaltaDato } from '../componentes/FaltaDato'
import { claves, consultas } from './api'
import { RUTA_BASE } from './Shell'
import { Dato, Datos, Encabezado, ErrorDeBloque, Esqueleto, Hueso, Mono, Tarjeta, Vacio } from './piezas'
import { numeroDeTag } from './textos'

// Mis vehículos (maqueta 16): tarjetas apiladas; md en 3 columnas. Solo se completa lo que falta (placas, marca y modelo);
// lo ya capturado se cambia en la caja.

type Vehiculo = components['schemas']['VehiculoResidenteDto']
type CampoVehiculo = 'placas' | 'marcaModelo'
const NOMBRE: Record<CampoVehiculo, string> = { placas: 'Placas', marcaModelo: 'Marca y modelo' }
const GUARDADO: Record<CampoVehiculo, string> = { placas: 'Placas guardadas', marcaModelo: 'Marca y modelo guardados' }

function Faltante({ onCompletar }: { onCompletar: () => void }) {
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      <FaltaDato />
      <Button variant="outlined" onClick={onCompletar} sx={{ minHeight: 36 }}>Completar</Button>
    </Box>
  )
}

function TarjetaVehiculo({ v, onCompletar }: { v: Vehiculo; onCompletar: (campo: CampoVehiculo) => void }) {
  return (
    <Tarjeta titulo={v.marcaModelo ?? 'Vehículo'}>
      <Datos>
        {!v.marcaModelo && <Dato etiqueta="Marca y modelo"><Faltante onCompletar={() => onCompletar('marcaModelo')} /></Dato>}
        <Dato etiqueta="Placas">{v.placas ? <Mono>{v.placas}</Mono> : <Faltante onCompletar={() => onCompletar('placas')} />}</Dato>
        <Dato etiqueta="Marbete">{v.marbete ? <Mono>{v.marbete.folio}</Mono> : 'Sin marbete'}</Dato>
        <Dato etiqueta={v.tags.length > 1 ? 'TAGs ligados' : 'TAG ligado'}>
          {v.tags.length === 0 ? 'Sin TAG' : v.tags.map((t) => (
            <Box key={t.id} component={Link} to={`${RUTA_BASE}/tags/${t.id}`} sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, ml: 2 }}>
              <Mono>{numeroDeTag(t.numero)}</Mono>&nbsp;›
            </Box>
          ))}
        </Dato>
      </Datos>
    </Tarjeta>
  )
}

function DialogoCompletar({ v, campo, onCerrar }: { v: Vehiculo; campo: CampoVehiculo; onCerrar: () => void }) {
  const id = useId()
  const clientes = useQueryClient()
  const avisar = useAviso()
  const [valor, setValor] = useState('')
  const guardar = useMutation({
    mutationFn: () => consultas.completarVehiculo(v.id, { [campo]: valor.trim() }),
    onSuccess: () => {
      void clientes.invalidateQueries({ queryKey: claves.vehiculos })
      void clientes.invalidateQueries({ queryKey: claves.inicio })
      avisar(GUARDADO[campo])
      onCerrar()
    },
  })
  // Según la ruta, la API lo llama `placas`, `vehiculo.0.placas` o `vehiculos.N.placas`.
  const error = guardar.error instanceof ErrorDeApi ? guardar.error.error.campos?.find((c) => c.campo.split('.').at(-1) === campo)?.mensaje ?? guardar.error.message : undefined
  return (
    <Dialog open onClose={onCerrar} aria-labelledby={id} slotProps={{ paper: { sx: { maxWidth: { sm: 444 } } } }}>
      <Box component="form" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); if (valor.trim()) guardar.mutate() }}>
        <DialogTitle id={id}>{NOMBRE[campo]}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 3 }}>
          <Box sx={{ color: 'text.secondary' }}>Ya guardado, solo se cambia en la caja.</Box>
          {campo === 'placas'
            ? <CampoPlacas etiqueta={NOMBRE.placas} autoFocus valor={valor} onCambio={setValor} error={error} />
            : <Campo etiqueta={NOMBRE.marcaModelo} autoFocus value={valor} onChange={(e) => setValor(e.target.value)} error={Boolean(error)} helperText={error} slotProps={{ htmlInput: { maxLength: 80 } }} />}
        </DialogContent>
        <DialogActions sx={{ px: 6, pb: 4 }}>
          <Button variant="outlined" onClick={onCerrar}>Cancelar</Button>
          <Button type="submit" variant="contained" loading={guardar.isPending} disabled={!valor.trim()}>Guardar</Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}

export function Vehiculos() {
  const q = useQuery({ queryKey: claves.vehiculos, queryFn: consultas.vehiculos })
  const [completando, setCompletando] = useState<{ v: Vehiculo; campo: CampoVehiculo } | null>(null)
  return (
    <>
      <Encabezado titulo="Mis vehículos" apoyo="Para registrar o cambiar uno, acércate a la caja." />
      {q.isPending ? (
        <Esqueleto><Tarjeta><Box sx={{ p: 4, display: 'grid', gap: 3 }}><Hueso ancho="50%" alto={20} /><Hueso ancho="80%" /><Hueso ancho="70%" /></Box></Tarjeta></Esqueleto>
      ) : q.isError ? (
        <ErrorDeBloque error={q.error} texto="No pudimos cargar tus vehículos. Reintenta." onReintentar={() => void q.refetch()} />
      ) : q.data.length === 0 ? (
        <Vacio icono={<DirectionsCarIcon aria-hidden="true" />} titulo="Aún no tienes vehículos" texto="Para registrar uno, acércate a la caja." />
      ) : (
        <Box sx={{ display: 'grid', gap: { xs: 3, md: 4 }, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0,1fr))' }, alignItems: 'start' }}>
          {q.data.map((v) => <TarjetaVehiculo key={v.id} v={v} onCompletar={(campo) => setCompletando({ v, campo })} />)}
        </Box>
      )}
      {completando && <DialogoCompletar v={completando.v} campo={completando.campo} onCerrar={() => setCompletando(null)} />}
    </>
  )
}

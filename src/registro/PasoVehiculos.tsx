import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { useState } from 'react'
import { Campo } from '../componentes/Campo'
import { CampoPlacas } from '../componentes/CampoPlacas'
import { TOCA } from '../rutas/documentos/piezas'
import { guardarVehiculos, type Vista } from './api'
import { HOJA, MarcoDePaso, UNA_COLUMNA, type Fallo } from './Marcos'
import { enfocar, type Registro } from './registro'
import { estaVacio, FALTA_VEHICULO, MAX_MARCA_MODELO, MAX_VEHICULOS, TOPE_VEHICULOS, vehiculosPorGuardar, type VehiculoEscrito } from './textos'

const AGREGAR = 'agregar-vehiculo'
const idDe = (v: VehiculoEscrito) => `vehiculo-${v.id}`

/** Frame 25: de 0 a 10. */
export function PasoVehiculos({ registro, vs, onCambio, sinGuardar, enviar, onAtras }: {
  registro: Registro; vs: VehiculoEscrito[]; onCambio: (vs: VehiculoEscrito[]) => void; sinGuardar: boolean
  enviar: (guardar: () => Promise<Vista>, onFallo: (e: unknown) => Promise<void>) => Promise<void>; onAtras: () => void
}) {
  const [revisado, setRevisado] = useState(false)
  const [fallo, setFallo] = useState<Fallo | null>(null)
  const [guardando, setGuardando] = useState(false)
  const cambiar = (id: number, x: Partial<VehiculoEscrito>) => onCambio(vs.map((v) => (v.id === id ? { ...v, ...x } : v)))
  const agregar = () => {
    const nuevo = { id: Math.max(-1, ...vs.map((v) => v.id)) + 1, marcaModelo: '', placas: '' }
    setRevisado(false)
    onCambio([...vs, nuevo])
    enfocar(idDe(nuevo))
  }
  const seguir = async () => {
    setFallo(null)
    setRevisado(true)
    const malo = vs.find(estaVacio)
    if (malo) { enfocar(idDe(malo)); return }
    setGuardando(true)
    await enviar(() => guardarVehiculos(registro.token, vehiculosPorGuardar(vs)), async (e) => {
      const texto = await registro.falla(e, 'Siguiente')
      if (texto) setFallo({ titulo: 'No se guardó.', texto })
    })
    setGuardando(false)
  }
  const lleno = vs.length >= MAX_VEHICULOS
  return (
    <MarcoDePaso registro={registro} paso="vehiculos" fallo={fallo} guardando={guardando} sinGuardar={sinGuardar} onSiguiente={() => void seguir()} onAtras={onAtras}>
      <div>Opcional. Si no tienes, toca Siguiente.</div>
      {vs.map((v, i) => {
        const mal = revisado && estaVacio(v)
        return (
          <Box key={v.id} role="group" aria-label={`Vehículo ${i + 1}`} sx={{ ...HOJA, ...UNA_COLUMNA, p: 3, gap: 3, '& .MuiInputBase-root': { minHeight: 44 } }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Vehículo {i + 1}</strong>
              <Button variant="text" aria-label={`Quitar vehículo ${i + 1}`} onClick={() => { onCambio(vs.filter((x) => x.id !== v.id)); enfocar(AGREGAR) }} sx={TOCA}>Quitar</Button>
            </Box>
            <Campo etiqueta="Marca y modelo" id={idDe(v)} value={v.marcaModelo} onChange={(e) => cambiar(v.id, { marcaModelo: e.target.value })} error={mal} helperText={mal ? FALTA_VEHICULO : undefined} slotProps={{ htmlInput: { maxLength: MAX_MARCA_MODELO } }} />
            <CampoPlacas valor={v.placas} onCambio={(placas) => cambiar(v.id, { placas })} invalido={mal} />
          </Box>
        )
      })}
      <Box sx={{ ...UNA_COLUMNA, gap: 2 }}>
        <Button id={AGREGAR} variant="outlined" disabled={lleno} aria-describedby={lleno ? 'tope-vehiculos' : undefined} onClick={agregar} sx={{ minHeight: 48, height: 'auto', lineHeight: 1.3, py: 2 }}>{vs.length > 0 ? 'Agregar otro vehículo' : 'Agregar vehículo'}</Button>
        <Box id="tope-vehiculos" role="status" sx={{ color: 'text.secondary' }}>{lleno ? TOPE_VEHICULOS : ''}</Box>
      </Box>
    </MarcoDePaso>
  )
}

import Box from '@mui/material/Box'
import MenuItem from '@mui/material/MenuItem'
import { Campo } from '../../componentes/Campo'
import { CampoPlacas } from '../../componentes/CampoPlacas'
import type { Ficha } from '../titular/datos'
import { VEHICULO_NUEVO } from './datos'

// SPEC 004 (mockups 09 a 11): el vehículo de un TAG nuevo de un titular existente. Lo usan "Agregar TAG" y la tarjeta
// "TAG nuevo" del cobro: Sin vehículo, uno del titular o un vehículo nuevo con su marca o sus placas.

export function SelectorVehiculo({ etiqueta, valor, vehiculos, onCambio }: {
  etiqueta: string; valor: string; vehiculos: Ficha['vehiculos']; onCambio: (valor: string) => void
}) {
  return (
    <Campo etiqueta={etiqueta} select value={valor} slotProps={{ select: { displayEmpty: true } }} onChange={(e) => onCambio(e.target.value)}>
      {/* El filete antes de "Nuevo vehículo" va como borde del renglón anterior: un separador dentro del Select sería una opción más. */}
      <MenuItem value="" divider={vehiculos.length === 0}>Sin vehículo</MenuItem>
      {vehiculos.map((v, k) => (
        <MenuItem key={v.id} value={v.id} divider={k === vehiculos.length - 1}>{[v.marcaModelo, v.placas].filter(Boolean).join(' · ') || 'Vehículo sin datos'}</MenuItem>
      ))}
      <MenuItem value={VEHICULO_NUEVO}>Nuevo vehículo (marca o placas)</MenuItem>
    </Campo>
  )
}

/** Tope de `VehiculoNuevoDto` en keyloop-api: con él el cajero nunca ve el error técnico de longitud. */
export const MAX_MARCA_MODELO = 80

/**
 * Marca y modelo + Placas del vehículo nuevo. El error va en los dos campos; el texto y el foco, en Marca y modelo (`id`).
 * `enRejillaDelPadre`: los dos campos son celdas de la rejilla de quien lo usa (la tarjeta del cobro) y se alinean con ella.
 */
export function CamposVehiculoNuevo({ id, marcaModelo, placas, error, onCambio, enRejillaDelPadre = false }: {
  id: string; marcaModelo: string; placas: string; error?: string; onCambio: (cambio: { marcaModelo?: string; placas?: string }) => void
  enRejillaDelPadre?: boolean
}) {
  return (
    <Box sx={enRejillaDelPadre ? { display: 'contents' } : { display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 3, alignItems: 'start' }}>
      <Campo etiqueta="Marca y modelo" id={id} value={marcaModelo} onChange={(e) => onCambio({ marcaModelo: e.target.value })} error={!!error} helperText={error}
        slotProps={{ htmlInput: { maxLength: MAX_MARCA_MODELO } }} />
      <CampoPlacas valor={placas} onCambio={(v) => onCambio({ placas: v })} invalido={!!error} />
    </Box>
  )
}

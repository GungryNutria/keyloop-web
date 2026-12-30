import { Campo } from '../../componentes/Campo'
import { LARGO_MOTIVO_AJUSTE } from './cierre'
import { ConContador } from './ConContador'

export const ID_MOTIVO = 'ajuste-motivo'

export function MotivoDelAjuste({ motivo, onCambio, error }: { motivo: string; onCambio: (v: string) => void; error?: string }) {
  return (
    <Campo
      id={ID_MOTIVO} etiqueta="Motivo (obligatorio)" multiline minRows={2} value={motivo}
      onChange={(e) => onCambio(e.target.value.slice(0, LARGO_MOTIVO_AJUSTE))}
      slotProps={{ htmlInput: { maxLength: LARGO_MOTIVO_AJUSTE } }}
      error={!!error}
      helperText={<ConContador largo={motivo.length} maximo={LARGO_MOTIVO_AJUSTE}>{error}</ConContador>}
    />
  )
}

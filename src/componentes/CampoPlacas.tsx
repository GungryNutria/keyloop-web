import { AYUDA_PLACAS, capturarPlacas, MSG_PLACAS_PEGADAS } from '../lib/captura'
import { useCaptura } from '../lib/useCaptura'
import { Campo } from './Campo'

/** Spec 040 (A1): las placas de un vehículo. 8 letras o números; los guiones y espacios no cuentan. */
export function CampoPlacas({ etiqueta = 'Placas', valor, onCambio, invalido = false, error, autoFocus }: {
  etiqueta?: string; valor: string; onCambio: (valor: string) => void
  /** Marca el campo sin mensaje propio: el error lo dice otro campo. */
  invalido?: boolean
  error?: string; autoFocus?: boolean
}) {
  const { noCabe, alEscribir } = useCaptura(capturarPlacas, valor, onCambio)
  const mensaje = noCabe ? MSG_PLACAS_PEGADAS : error
  return (
    <Campo etiqueta={etiqueta} autoFocus={autoFocus} value={valor} onChange={(e) => alEscribir(e.target.value)} error={!!mensaje || invalido} helperText={mensaje ?? AYUDA_PLACAS}
      slotProps={mensaje ? undefined : { formHelperText: { error: false, role: undefined } }} />
  )
}

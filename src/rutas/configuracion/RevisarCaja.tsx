import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import { useEffect, useRef } from 'react'
import { BotonDirecto, ErrorDeAccion } from '../../componentes/AccionDirecta'
import { Tecla } from '../../componentes/Tecla'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { formatoMoneda } from '../../lib/formato'
import { sumaDe, type Piezas } from '../corte/denominaciones'
import { MONO } from '../corte/Etiquetas'
import type { VistoAlContar } from './cajaInicial'
import { CuentaDeLaCaja, TablaDelConteo } from './ConteoDeLaCaja'
import { mensajeDe } from './datos'

/** Frames 02b a 02e: lo que se va a guardar. Con la caja en $0 pregunta si de verdad está vacía. */
export function RevisarCaja({ piezas, visto, hoy, enviando, enDuda, error, onVolver, onGuardar }: {
  piezas: Piezas
  visto: VistoAlContar
  hoy: string
  enviando: boolean
  enDuda: boolean
  error: unknown
  onVolver: () => void
  onGuardar: () => void
}) {
  const completo = useDialogoCompleto()
  const aviso = useRef<HTMLDivElement>(null)
  useEffect(() => { if (error) aviso.current?.scrollIntoView({ block: 'nearest' }) }, [error])
  const contado = sumaDe(piezas)
  const vacia = contado === 0
  const cerrar = () => { if (!enviando) onVolver() }
  return (
    // Un doble clic en «Revisar» cae afuera: por eso no cierra.
    <Dialog open onClose={(_, por) => { if (por !== 'backdropClick') cerrar() }} fullWidth fullScreen={completo} aria-labelledby="revisar-caja-titulo" slotProps={{ paper: { sx: completo ? undefined : { maxWidth: 520 } } }}>
      <TituloDeDialogo id="revisar-caja-titulo" onCerrar={cerrar}>{vacia ? '¿La caja está vacía?' : 'Revisa lo que contaste'}</TituloDeDialogo>
      <DialogContent tabIndex={0} role="region" aria-label="Lo que se va a guardar">
        {vacia && (
          <Typography sx={{ mb: 2 }}>Pusiste 0 en todos los billetes y monedas. La caja se guarda con <Box component="b" sx={MONO}>{formatoMoneda(0)}</Box>.</Typography>
        )}
        {(!vacia || visto.netoCentavos !== 0) && <CuentaDeLaCaja contado={contado} neto={visto.netoCentavos} fecha={visto.fecha} hoy={hoy} />}
        {!vacia && <TablaDelConteo piezas={piezas} />}
        <Typography sx={{ mt: 2 }}>Puedes volver a contar hasta que se haga el primer corte.</Typography>
        {!!error && (
          <Box ref={aviso} sx={{ mt: 3 }}>
            <ErrorDeAccion error={error} titulo="No se guardó la caja." detalle={`${mensajeDe(error) ?? ''} Lo que contaste sigue aquí.`} noSeRepite="Lo que contaste sigue aquí y no se guardará dos veces." />
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, pt: 3 }}>
        <Button variant="outlined" autoFocus onClick={cerrar} sx={{ gap: 2, minHeight: 44 }}>Volver <Tecla>Esc</Tecla></Button>
        <BotonDirecto enviando={enviando} textoEnviando="Guardando…" enDuda={enDuda} onClick={onGuardar} sx={{ minHeight: 44 }}>{vacia ? 'Sí, está vacía' : 'Guardar'}</BotonDirecto>
      </DialogActions>
    </Dialog>
  )
}

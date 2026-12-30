import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import { useEffect, useRef } from 'react'
import { BotonDirecto, ErrorDeAccion } from '../../componentes/AccionDirecta'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { Tecla } from '../../componentes/Tecla'
import { formatoFechaConDia, formatoMoneda } from '../../lib/formato'
import { cuentaDe, esAtrasado, textoDeEfectivoPosterior, type CierreDia, type Conteo } from './cierre'
import { piezasEscritas } from './denominaciones'
import { AVISO, MONO, TEXTO_EN_CIFRA } from './Etiquetas'
import { Diferencia, Renglon } from './Renglon'
import { TablaDePiezas } from './TablaDePiezas'

/**
 * Frame 07 (UX-D5): el cierre es irreversible, así que pasa por este resumen de lo que se congela. El foco inicial va en Volver
 * (patrón de confirmaciones destructivas). `d` es el día como estaba al pulsar «Revisar cierre», no el que siga llegando.
 */
export function ConfirmarCierre({ d, esperado, conteo, enviando, enDuda, error, onVolver, onConfirmar }: {
  d: CierreDia
  esperado: number
  conteo: Conteo
  enviando: boolean
  /** No se sabe si se cerró: el botón dice «Reintentar». */
  enDuda: boolean
  error: { causa: unknown; mensaje: string } | null
  onVolver: () => void
  onConfirmar: () => void
}) {
  const completo = useDialogoCompleto()
  const aviso = useRef<HTMLDivElement>(null)
  const { contado, retiro, saldo } = cuentaDe(conteo)
  const observaciones = conteo.observaciones.trim()
  const posterior = textoDeEfectivoPosterior(d)
  const cerrar = () => { if (!enviando) onVolver() }
  useEffect(() => { if (error) aviso.current?.scrollIntoView({ block: 'nearest' }) }, [error])
  return (
    <Dialog open onClose={cerrar} fullWidth fullScreen={completo} aria-labelledby="confirmar-cierre-titulo" slotProps={{ paper: { sx: completo ? undefined : { maxWidth: 860 } } }}>
      <TituloDeDialogo id="confirmar-cierre-titulo" onCerrar={cerrar}>Cerrar el día {formatoFechaConDia(d.fecha)}</TituloDeDialogo>
      {/* En celular se desplaza y no tiene nada enfocable adentro (axe `scrollable-region-focusable`). */}
      <DialogContent tabIndex={0} role="region" aria-label="Resumen del cierre">
        <Typography sx={{ mb: 2 }}>
          Las cifras se congelan al cerrar. Lo que pase después (anulaciones, cancelaciones) se muestra aparte y se corrige con un ajuste.
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: 8, rowGap: 4, alignItems: 'start' }}>
          <Box>
            <Box component="dl" sx={{ m: 0 }}>
              <Renglon etiqueta="Saldo inicial">{formatoMoneda(d.requiereSaldoInicial ? conteo.inicial ?? 0 : d.saldoInicial?.centavos ?? 0)}</Renglon>
              <Renglon op="+" etiqueta="Efectivo cobrado">{formatoMoneda(d.efectivoCobradoCentavos)}</Renglon>
              <Renglon op="−" etiqueta="Gastos en efectivo">{formatoMoneda(d.gastosEfectivoCentavos)}</Renglon>
              <Renglon op="−" etiqueta="Devoluciones en efectivo">{formatoMoneda(d.reembolsosEfectivoCentavos)}</Renglon>
              <Renglon etiqueta={<b>Esperado en caja</b>}><b>{formatoMoneda(esperado)}</b></Renglon>
              <Renglon etiqueta="Contado">{formatoMoneda(contado)}</Renglon>
              <Renglon etiqueta="Diferencia"><Diferencia contado={contado} esperado={esperado} /></Renglon>
              {retiro > 0
                ? <Renglon op="−" etiqueta="Retiro para corte" sub={`Lo recibe ${conteo.retiro!.nombre.trim()}`}>{formatoMoneda(retiro)}</Renglon>
                : <Renglon etiqueta="Retiro para corte"><Box component="span" sx={TEXTO_EN_CIFRA}>Sin retiro</Box></Renglon>}
              <Renglon etiqueta="Saldo a continuar" fuerte>{formatoMoneda(saldo)}</Renglon>
            </Box>
            {observaciones && <Typography sx={{ mt: 2, overflowWrap: 'anywhere' }}><b>Observaciones:</b> {observaciones}</Typography>}
          </Box>
          <TablaDePiezas nombre="Billetes y monedas" contado={piezasEscritas(conteo.piezas)} retiro={retiro > 0 ? piezasEscritas(conteo.retiro!.piezas) : null} ajuste={null} />
        </Box>
        {posterior && <Box role="note" sx={{ ...AVISO, mt: 3 }}><Typography sx={{ fontWeight: 700 }}>{posterior}</Typography></Box>}
        <Box sx={{ ...AVISO, mt: 3 }}>
          <Typography>{esAtrasado(d) ? 'El día siguiente' : 'Mañana'} arranca con <Box component="b" sx={MONO}>{formatoMoneda(saldo)}</Box> de saldo inicial.</Typography>
        </Box>
        {error && (
          <Box ref={aviso} sx={{ mt: 3 }}>
            <ErrorDeAccion error={error.causa} titulo="No se cerró el día." detalle={`${error.mensaje} Tu conteo sigue aquí.`} noSeRepite="Tu conteo sigue aquí y el día no se cerrará dos veces." />
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, pt: 3 }}>
        <Button variant="outlined" autoFocus onClick={cerrar} sx={{ gap: 2, minHeight: 44 }}>
          Volver <Tecla>Esc</Tecla>
        </Button>
        {/* Sin pista de Enter: Enter solo activa el botón con foco (el inicial es Volver), no hay atajo. */}
        <BotonDirecto enviando={enviando} textoEnviando="Cerrando…" enDuda={enDuda} onClick={onConfirmar} sx={{ minHeight: 44 }}>Cerrar el día</BotonDirecto>
      </DialogActions>
    </Dialog>
  )
}

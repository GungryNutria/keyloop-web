import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { CampoMonto } from '../../componentes/CampoMonto'
import { Tecla } from '../../componentes/Tecla'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { formatoFechaConDia, formatoMoneda, formatoMonedaConSigno } from '../../lib/formato'
import { ajusteDe, type CierreDia } from './cierre'
import { pesosORaya } from './correccion'
import { useAjustarCierre } from './datos'
import { MONO } from './Etiquetas'
import { CifrasNuevas, errorAlAjustar, MotivoDelAjuste, MSG_MOTIVO, QuePasaConElAjuste, type ErroresDelAjuste } from './MotivoDelAjuste'

const MSG_SIN_CAMBIO = 'Es igual al saldo a continuar actual: no hay nada que cambiar.'

/**
 * Ajuste en pesos, de los cierres sin desglose (los de antes de la spec 053). Frame 09 (UX-D6, D-6): se captura el saldo a continuar correcto y la web muestra el ajuste total con signo. El supervisor lo
 * pide (queda una solicitud `cierre_ajuste` que autoriza un administrador); el administrador lo aplica de inmediato.
 */
export function DialogoAjuste({ d: vivo, privadaId, admin, onCerrar }: { d: CierreDia; privadaId: string | undefined; admin: boolean; onCerrar: () => void }) {
  // Lo capturado es contra el corte que se vio al abrir. Si alguien lo mueve, la versión de antes hace que la API lo rechace, y se captura de nuevo.
  const [visto, setVisto] = useState({ d: vivo, vez: 0 })
  const d = visto.d
  const c = d.cierre!
  const avisar = useAviso()
  const completo = useDialogoCompleto()
  const ajustar = useAjustarCierre(privadaId)
  const [correcto, setCorrecto] = useState<number | null>(null)
  // Cambia con "Usar esta cifra": vuelve a montar el campo con el monto nuevo (CampoMonto guarda su texto).
  const [vuelta, setVuelta] = useState(0)
  const [motivo, setMotivo] = useState('')
  const [errores, setErrores] = useState<ErroresDelAjuste>({})
  const ajuste = ajusteDe(correcto, c)
  const conMovimientos = d.movimientosPosteriores.length > 0 && d.saldoConMovimientosCentavos !== null
  const fecha = formatoFechaConDia(c.fecha)

  const cerrar = () => { if (!ajustar.enviando) onCerrar() }
  const usarCifra = () => {
    setCorrecto(d.saldoConMovimientosCentavos)
    setVuelta((v) => v + 1)
    setErrores((e) => ({ ...e, cifra: undefined }))
  }

  const enviar = async () => {
    const e: ErroresDelAjuste = {}
    if (correcto === null) e.cifra = 'Escribe el saldo a continuar correcto.'
    if (!motivo.trim()) e.motivo = MSG_MOTIVO
    if (e.cifra || e.motivo) {
      setErrores(e)
      document.getElementById(e.cifra ? 'ajuste-correcto' : 'ajuste-motivo')?.focus()
      return
    }
    if (!ajuste || ajuste.sinCambio) return
    setErrores({})
    try {
      const r = await ajustar.enviar({ id: c.id, fecha: c.fecha, cuerpo: { ajusteCentavos: ajuste.ajusteCentavos, motivo: motivo.trim(), versionVista: c.version } })
      if (!r) return
      if ('cambio' in r) {
        setVisto((v) => ({ d: r.cambio, vez: v.vez + 1 }))
        setCorrecto(null)
        setVuelta((v) => v + 1)
        return
      }
      avisar(admin ? `Saldo ajustado: ${formatoMoneda(r.hecho.cierre?.saldoAContinuarCentavos ?? correcto!)}.` : 'Ajuste enviado a Solicitudes.')
      onCerrar()
    } catch (err) {
      setErrores(errorAlAjustar(err))
    }
  }

  const fila = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, py: 1, borderBottom: 1, borderColor: 'hairline' } as const
  return (
    // Un clic afuera no cierra: ahí cae el segundo de un doble clic en el botón que lo abre, y se perdería lo escrito.
    <Dialog open onClose={(_, razon) => { if (razon !== 'backdropClick') cerrar() }} maxWidth="sm" fullWidth fullScreen={completo} aria-labelledby="ajuste-titulo">
      <TituloDeDialogo id="ajuste-titulo" onCerrar={cerrar}>
        {admin ? 'Meter o quitar dinero hoy' : 'Pedir ajuste de saldo'} · cierre del {fecha}
      </TituloDeDialogo>
      <DialogContent>
        {visto.vez > 0 && <CifrasNuevas key={visto.vez} />}
        <QuePasaConElAjuste admin={admin} />
        <Box sx={{ mb: 3 }}>
          <Box sx={fila}>
            <Typography>Saldo calculado del cierre</Typography>
            <Typography sx={MONO}>{formatoMoneda(c.saldoCalculadoCentavos)}</Typography>
          </Box>
          {!!c.ajusteSaldoCentavos && (
            <Box sx={fila}>
              <Typography>Saldo a continuar actual (con ajuste de {formatoMonedaConSigno(c.ajusteSaldoCentavos)})</Typography>
              <Typography sx={MONO}>{pesosORaya(c.saldoAContinuarCentavos)}</Typography>
            </Box>
          )}
          {conMovimientos && (
            <Box sx={fila}>
              <Typography>Con los movimientos posteriores</Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography sx={MONO}>{formatoMoneda(d.saldoConMovimientosCentavos!)}</Typography>
                <Button variant="text" onClick={usarCifra} sx={{ minHeight: 44 }}>Usar esta cifra</Button>
              </Box>
            </Box>
          )}
        </Box>
        <CampoMonto
          key={vuelta} id="ajuste-correcto" etiqueta="Saldo a continuar correcto" placeholder="$0.00" autoFocus={!visto.vez} valor={correcto}
          onCambio={(v) => { setCorrecto(v); setErrores((e) => ({ ...e, cifra: undefined })) }}
          error={!!errores.cifra} helperText={errores.cifra ?? 'El efectivo con el que debe arrancar el día siguiente.'}
        />
        <Typography aria-live="polite" sx={{ my: 2 }}>
          {ajuste && <>Ajuste total: <Box component="b" sx={MONO}>{formatoMonedaConSigno(ajuste.ajusteCentavos)}</Box> sobre el saldo calculado.</>}
          {ajuste?.sinCambio && <Box component="span" sx={{ display: 'block' }}>{MSG_SIN_CAMBIO}</Box>}
        </Typography>
        <MotivoDelAjuste motivo={motivo} errores={errores} onCambio={(v) => { setMotivo(v); setErrores((e) => ({ ...e, motivo: undefined })) }} />
      </DialogContent>
      <DialogActions sx={pieDeFormulario}>
        <Button variant="outlined" onClick={cerrar} sx={{ gap: 2, minHeight: 44 }}>Volver <Tecla>Esc</Tecla></Button>
        <Button variant="contained" onClick={() => void enviar()} disabled={ajustar.enviando || !!ajuste?.sinCambio} sx={{ minHeight: 44 }}>
          {ajustar.enviando ? <CircularProgress size={18} color="inherit" aria-label="Enviando" /> : admin ? 'Aplicar ajuste' : 'Pedir ajuste'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

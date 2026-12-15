import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { ErrorDeApi } from '../../api/errores'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { CampoMonto } from '../../componentes/CampoMonto'
import { Tecla } from '../../componentes/Tecla'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { formatoFechaConDia, formatoMoneda, formatoMonedaConSigno } from '../../lib/formato'
import { mensajeDe } from '../configuracion/datos'
import { ajusteDe, LARGO_MOTIVO_AJUSTE, type CierreDia } from './cierre'
import { useAjustarCierre } from './datos'
import { MONO } from './Etiquetas'

const MSG_MOTIVO = 'Escribe el motivo del ajuste de saldo.'
const MSG_SIN_CAMBIO = 'Es igual al saldo a continuar actual: no hay nada que cambiar.'

/**
 * Frame 09 (UX-D6, D-6): se captura el saldo a continuar correcto y la web muestra el ajuste total con signo. El supervisor lo
 * pide (queda una solicitud `cierre_ajuste` que autoriza un administrador); el administrador lo aplica de inmediato.
 */
export function DialogoAjuste({ d, privadaId, admin, onCerrar }: { d: CierreDia; privadaId: string | undefined; admin: boolean; onCerrar: () => void }) {
  const c = d.cierre!
  const avisar = useAviso()
  const completo = useDialogoCompleto()
  const ajustar = useAjustarCierre(privadaId)
  const [correcto, setCorrecto] = useState<number | null>(null)
  // Cambia con "Usar esta cifra": vuelve a montar el campo con el monto nuevo (CampoMonto guarda su texto).
  const [vuelta, setVuelta] = useState(0)
  const [motivo, setMotivo] = useState('')
  const [errores, setErrores] = useState<{ correcto?: string; motivo?: string; general?: string }>({})
  const ajuste = ajusteDe(correcto, c)
  const conMovimientos = d.movimientosPosteriores.length > 0 && d.saldoConMovimientosCentavos !== null
  const fecha = formatoFechaConDia(c.fecha)

  const cerrar = () => { if (!ajustar.isPending) onCerrar() }
  const usarCifra = () => {
    setCorrecto(d.saldoConMovimientosCentavos)
    setVuelta((v) => v + 1)
    setErrores((e) => ({ ...e, correcto: undefined }))
  }

  const enviar = async () => {
    const e: typeof errores = {}
    if (correcto === null) e.correcto = 'Escribe el saldo a continuar correcto.'
    if (!motivo.trim()) e.motivo = MSG_MOTIVO
    if (e.correcto || e.motivo) {
      setErrores(e)
      document.getElementById(e.correcto ? 'ajuste-correcto' : 'ajuste-motivo')?.focus()
      return
    }
    if (!ajuste || ajuste.sinCambio) return
    setErrores({})
    try {
      const r = await ajustar.mutateAsync({ id: c.id, cuerpo: { ajusteCentavos: ajuste.ajusteCentavos, motivo: motivo.trim() } })
      avisar(admin ? `Saldo ajustado: ${formatoMoneda(r.cierre?.saldoAContinuarCentavos ?? correcto!)}.` : 'Ajuste enviado a Solicitudes.')
      onCerrar()
    } catch (err) {
      const codigo = err instanceof ErrorDeApi ? err.error.codigo : null
      if (codigo === 'MOTIVO_REQUERIDO') setErrores({ motivo: mensajeDe(err)! })
      else if (codigo === 'AJUSTE_SIN_CAMBIO') setErrores({ correcto: mensajeDe(err)! })
      else setErrores({ general: mensajeDe(err)! })
    }
  }

  const fila = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, py: 1, borderBottom: 1, borderColor: 'hairline' } as const
  return (
    <Dialog open onClose={cerrar} maxWidth="sm" fullWidth fullScreen={completo} aria-labelledby="ajuste-titulo">
      <TituloDeDialogo id="ajuste-titulo" onCerrar={cerrar}>
        {admin ? 'Ajustar saldo' : 'Pedir ajuste de saldo'} · cierre del {fecha}
      </TituloDeDialogo>
      <DialogContent>
        <Typography sx={{ mb: 2 }}>
          {admin
            ? 'El ajuste se aplica de inmediato y cambia el saldo inicial del día siguiente.'
            : 'Un administrador autoriza el ajuste en Solicitudes. Mientras esté pendiente no se puede cerrar el día siguiente.'}
        </Typography>
        <Box sx={{ mb: 3 }}>
          <Box sx={fila}>
            <Typography>Saldo calculado del cierre</Typography>
            <Typography sx={MONO}>{formatoMoneda(c.saldoCalculadoCentavos)}</Typography>
          </Box>
          {c.ajusteSaldoCentavos !== 0 && (
            <Box sx={fila}>
              <Typography>Saldo a continuar actual (con ajuste de {formatoMonedaConSigno(c.ajusteSaldoCentavos)})</Typography>
              <Typography sx={MONO}>{formatoMoneda(c.saldoAContinuarCentavos)}</Typography>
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
          key={vuelta} id="ajuste-correcto" etiqueta="Saldo a continuar correcto" placeholder="$0.00" autoFocus valor={correcto}
          onCambio={(v) => { setCorrecto(v); setErrores((e) => ({ ...e, correcto: undefined })) }}
          error={!!errores.correcto} helperText={errores.correcto ?? 'El efectivo con el que debe arrancar el día siguiente.'}
        />
        <Typography aria-live="polite" sx={{ my: 2 }}>
          {ajuste && <>Ajuste total: <Box component="b" sx={MONO}>{formatoMonedaConSigno(ajuste.ajusteCentavos)}</Box> sobre el saldo calculado.</>}
          {ajuste?.sinCambio && <Box component="span" sx={{ display: 'block' }}>{MSG_SIN_CAMBIO}</Box>}
        </Typography>
        <Campo
          id="ajuste-motivo" etiqueta="Motivo (obligatorio)" multiline minRows={2} value={motivo}
          onChange={(e) => { setMotivo(e.target.value.slice(0, LARGO_MOTIVO_AJUSTE)); setErrores((x) => ({ ...x, motivo: undefined })) }}
          slotProps={{ htmlInput: { maxLength: LARGO_MOTIVO_AJUSTE } }}
          error={!!errores.motivo}
          helperText={
            <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <span>{errores.motivo}</span>
              <span>{motivo.length}/{LARGO_MOTIVO_AJUSTE}</span>
            </Box>
          }
        />
        {errores.general && <Typography role="alert" sx={{ mt: 2, color: 'error.main' }}>{errores.general}</Typography>}
      </DialogContent>
      <DialogActions sx={pieDeFormulario}>
        <Button variant="outlined" onClick={cerrar} sx={{ gap: 2, minHeight: 44 }}>Volver <Tecla>Esc</Tecla></Button>
        <Button variant="contained" onClick={() => void enviar()} disabled={ajustar.isPending || !!ajuste?.sinCambio} sx={{ minHeight: 44 }}>
          {ajustar.isPending ? <CircularProgress size={18} color="inherit" aria-label="Enviando" /> : admin ? 'Aplicar ajuste' : 'Pedir ajuste'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

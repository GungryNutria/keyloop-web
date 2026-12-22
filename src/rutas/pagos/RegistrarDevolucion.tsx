import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { formatoMoneda } from '../../lib/formato'
import { mensajeDe } from '../configuracion/datos'
import { useDevolucionManual } from './datos'
import { aDevolverDe, celularEnGrupos, CLAVE_RASTREO, devolucionDeAlerta, referenciaEnGrupos, type AlertaPago, type PagoPanel } from './textos'

// Spec 025 (T-3; diseño 025, frame 19): «Registrar devolución» de una alerta `DEVOLUCION_MANUAL`. Da lo necesario para llamar (titular y
// celular completo: solo supervisor y admin lo reciben) y el monto de la API; el único campo es la clave de rastreo (Q-4).

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

export function RegistrarDevolucion({ alerta, pago, onCerrar }: { alerta: AlertaPago; pago: PagoPanel; onCerrar: () => void }) {
  const [clave, setClave] = useState('')
  const [tocado, setTocado] = useState(false)
  const registrar = useDevolucionManual()
  const avisar = useAviso()
  const dev = devolucionDeAlerta(alerta, pago)
  const monto = aDevolverDe(alerta, pago)
  const cuanto = monto !== null ? formatoMoneda(monto) : 'lo que llegó'
  const limpia = clave.trim()
  const valida = CLAVE_RASTREO.test(limpia)
  const errorCampo = tocado && !valida
  const fila = (etiqueta: string, valor: React.ReactNode) => (
    <Box sx={{ display: 'contents' }}>
      <Box component="dt" sx={{ color: 'text.secondary' }}>{etiqueta}</Box>
      <Box component="dd" sx={{ m: 0 }}>{valor}</Box>
    </Box>
  )
  const enviar = () => {
    setTocado(true)
    if (!valida) return
    registrar.mutate(
      { id: pago.id, claveRastreo: limpia, ...(dev ? { devolucionId: dev.id } : {}) },
      { onSuccess: () => { avisar('Devolución registrada'); onCerrar() } },
    )
  }
  return (
    <Dialog open onClose={onCerrar} maxWidth="sm" fullWidth aria-labelledby="devolucion-titulo">
      <DialogTitle id="devolucion-titulo" sx={{ fontWeight: 700 }}>Registrar devolución manual</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 3 }}>
        <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 4, rowGap: 1, fontSize: 15 }}>
          {fila('Titular', <strong>{pago.titularNombre}</strong>)}
          {fila('Celular', pago.titularCelular ? <Box component="span" sx={MONO}>{celularEnGrupos(pago.titularCelular)}</Box> : 'Sin celular registrado')}
          {pago.referencia && fila('Referencia', <Box component="span" sx={MONO}>{referenciaEnGrupos(pago.referencia)}</Box>)}
          {!dev && pago.recibidoCentavos !== null && fila('Llegaron', <Box component="span" sx={MONO}>{formatoMoneda(pago.recibidoCentavos)}</Box>)}
          {fila('A devolver', <Box component="strong" sx={MONO}>{cuanto}</Box>)}
        </Box>
        <Box component="ol" sx={{ m: 0, pl: 5, display: 'grid', gap: 1 }}>
          <li>Llama al titular y pídele la CLABE de su cuenta. <strong>No la anotes en el sistema.</strong></li>
          <li>Transfiere {cuanto} desde la cuenta de InnovAccess.</li>
          <li>Escribe aquí la clave de rastreo que te da tu banco.</li>
        </Box>
        <Campo
          etiqueta="Clave de rastreo (obligatoria)"
          autoFocus
          value={clave}
          placeholder="MBAN01002612230012345678"
          onChange={(e) => setClave(e.target.value.slice(0, 30))}
          onBlur={() => setTocado(true)}
          error={errorCampo}
          helperText={errorCampo ? 'La clave de rastreo es de 1 a 30 letras o números, sin espacios ni signos.' : 'Hasta 30 letras y números, como viene en el comprobante del SPEI.'}
          slotProps={{ htmlInput: { maxLength: 30, autoComplete: 'off', spellCheck: false, style: MONO } }}
        />
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
          Al registrarla, el pago pasa a «Reembolsado» y el titular ve en el portal que ya le transferimos. No se puede deshacer.
        </Typography>
        {registrar.isError && <Typography role="alert" color="error">{mensajeDe(registrar.error)}</Typography>}
      </DialogContent>
      <DialogActions sx={{ p: 4, pt: 0 }}>
        <Button variant="outlined" onClick={onCerrar}>Cancelar</Button>
        <Button variant="contained" loading={registrar.isPending} disabled={!valida} onClick={enviar}>Registrar devolución</Button>
      </DialogActions>
    </Dialog>
  )
}

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState, type FormEvent } from 'react'
import { ErrorDeApi } from '../../api/errores'
import { Campo } from '../../componentes/Campo'
import { crearCandado } from '../../lib/candado'
import { formatoHora } from '../../lib/formato'
import { MSG_CORREO, normalizarCorreo } from '../../lib/validar'
import { cobranza } from '../../tema/tokens'
import { AvisoDeError, IconoDeEstado, TOCA } from '../documentos/piezas'
import { enviarPorCorreo } from './datos'
import { porQueNoSeEnvio, type TipoPre } from './textos'

const ETIQUETA: Record<TipoPre, string> = { residente: 'Correo del residente', proveedor: 'Correo del proveedor', escolar: 'Correo del escolar' }

/**
 * Spec 051 E4 (frames 44 a 46): el mismo enlace del QR, por correo. El correo y el token viven solo aquí, en memoria. `onNoVigente`: la API dice que el QR
 * de la pantalla ya no sirve; `onRechazo`: pudo cambiar cómo va el pre-registro. Un envío a la vez: mientras tanto, `onEnviando` apaga «QR nuevo».
 */
export function PorCorreo({ id, token, tipo, zona, enviando, onEnviando, onRechazo, onNoVigente }: {
  id: string; token: string; tipo: TipoPre; zona: string | undefined; enviando: boolean; onEnviando: (x: boolean) => void; onRechazo: () => void; onNoVigente: () => void
}) {
  const [correo, setCorreo] = useState('')
  const [mal, setMal] = useState(false)
  const [error, setError] = useState<unknown>(null)
  // Con el token con el que salió: el de un QR anterior ya no sirve y no se dice.
  const [enviado, setEnviado] = useState<{ a: string; en: string; token: string } | null>(null)
  // Los que quedan son del pre-registro: un QR nuevo no los reinicia.
  const [agotados, setAgotados] = useState(false)
  const [candado] = useState(crearCandado)
  const vigente = enviado?.token === token ? enviado : null
  const fallo = error === null ? null : porQueNoSeEnvio(error)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (agotados) return
    const a = normalizarCorreo(correo)
    if (!a) { setMal(true); document.getElementById('pre-correo')?.focus(); return }
    if (!candado.tomar()) return
    setError(null)
    onEnviando(true)
    try {
      const r = await enviarPorCorreo(id, { correo: a, token })
      setEnviado({ a, en: r.enviadoEn, token })
      setAgotados(r.restantes <= 0)
    } catch (x) {
      const codigo = x instanceof ErrorDeApi ? x.error.codigo : ''
      if (codigo === 'ENLACE_NO_VIGENTE') onNoVigente()
      else if (codigo === 'VALIDACION') setMal(true)
      else { setError(x); setAgotados(codigo === 'CORREOS_AGOTADOS'); onRechazo() }
    } finally { onEnviando(false); candado.soltar() }
  }

  return (
    <Box component="form" noValidate autoComplete="off" aria-labelledby="pre-correo-titulo" onSubmit={(e) => void enviar(e)}
      sx={{ borderTop: 1, borderBottom: 1, borderColor: 'hairline', mx: -4, px: 4, py: 3, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
      <Typography id="pre-correo-titulo" component="h3" sx={{ fontSize: 15, fontWeight: 700 }}>O envíalo por correo</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) auto' }, gap: 2, alignItems: 'start' }}>
        <Campo etiqueta={ETIQUETA[tipo]} id="pre-correo" value={correo} disabled={enviando || agotados} error={mal} helperText={mal ? MSG_CORREO : undefined} slotProps={{ htmlInput: { inputMode: 'email', autoComplete: 'off', autoCapitalize: 'none', spellCheck: false, maxLength: 254 } }}
          onChange={(e) => { setCorreo(e.target.value); setMal(false); setError(null) }} />
        <Button type="submit" variant="outlined" loading={enviando} disabled={enviando || agotados} sx={{ ...TOCA, mt: { sm: '18px' } }}>{vigente && vigente.a === normalizarCorreo(correo) ? 'Enviar otra vez' : 'Enviar enlace'}</Button>
      </Box>
      <Box role="status">
        {vigente && !fallo && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 600, color: cobranza.ok.ink }}><IconoDeEstado listo />
            <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>Enviado a {vigente.a}, {formatoHora(vigente.en, zona)}. Si no le llega, que revise su correo no deseado.</Box>
          </Box>
        )}
        {agotados && !fallo && <Box sx={{ color: 'text.secondary' }}>Ya no se puede enviar más veces. También puede usar el QR.</Box>}
      </Box>
      {fallo && <AvisoDeError titulo={fallo.titulo}>{fallo.texto}</AvisoDeError>}
    </Box>
  )
}

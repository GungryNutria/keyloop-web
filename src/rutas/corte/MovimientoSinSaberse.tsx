import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import FormControlLabel from '@mui/material/FormControlLabel'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { useEffect, useRef, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { BotonDirecto } from '../../componentes/AccionDirecta'
import { Tecla } from '../../componentes/Tecla'
import { pieDeFormulario } from '../../componentes/TituloDeDialogo'
import { esSinConexion } from '../../lib/accionDirecta'
import { formatoFecha } from '../../lib/formato'
import { mensajeDe } from '../configuracion/datos'
import { useMovimientoEnDuda } from './datos'
import { AVISO } from './Etiquetas'
import { accionDe } from './movimiento'
import type { Comprobado, MovimientoEnDuda } from './movimientoEnDuda'

const ALTO = { minHeight: 44 }
const QUEDO = { aprobada: 'Ya está en la caja: no lo repitas.', pendiente: 'Falta que un administrador lo autorice: no lo pidas otra vez.', rechazada: 'Un administrador la rechazó: ese dinero no se movió en el sistema.' }

/** El movimiento que se mandó y no se supo si se guardó. Mientras no se sepa, o la persona diga que revisó, no se escribe otro. */
export function MovimientoSinSaberse({ m, reciente, admin, usuarioId, privadaId, onGuardado, onOtro, onCerrar }: {
  m: MovimientoEnDuda
  /** Se acaba de mandar en esta ventana: si se guardó, se termina como si la respuesta hubiera llegado. */
  reciente: boolean
  admin: boolean
  usuarioId: string
  privadaId: string | undefined
  onGuardado: () => void
  onOtro: () => void
  onCerrar: () => void
}) {
  const [r, setR] = useState<Comprobado | null>(null)
  const [revisado, setRevisado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { leido, enviando, reintentar } = useMovimientoEnDuda({
    m, usuarioId, privadaId,
    alSaberse: (x) => { if (reciente && x.estado === 'si') onGuardado(); else setR(x) },
    alFallar: (e) => setError(esSinConexion(e) ? null : mensajeDe(e)),
  })
  const solicitud = r?.estado === 'si' ? r.solicitud ?? (admin ? 'aprobada' : 'pendiente') : null
  // Cambió lo que muestra la ventana: sin esto el foco se pierde y Esc no la cierra.
  const aviso = useRef<HTMLDivElement>(null)
  useEffect(() => { aviso.current?.focus() }, [r])
  const que = admin ? 'movimiento' : 'solicitud'

  return (
    <>
      <DialogContent>
        {/* La llave: al saberse es otro aviso, y se vuelve a leer. */}
        <Box key={r?.estado ?? 'duda'} ref={aviso} tabIndex={-1} role="alert" sx={{ ...AVISO, outline: 'none' }}>
          <Typography sx={{ fontWeight: 700 }}>{!r ? `No sabemos si se guardó tu ${que}.` : r.estado === 'si' ? `Sí se guardó tu ${que}.` : `No se guardó tu ${que}.`}</Typography>
          <Typography sx={{ overflowWrap: 'anywhere' }}><b>{accionDe(m.centavos)}</b> · corte del {formatoFecha(m.corte.fecha)} · Motivo: {m.cuerpo.motivo}</Typography>
          {solicitud && <Typography sx={{ mt: 1 }}>{QUEDO[solicitud]}</Typography>}
          {r?.estado === 'no' && <Typography sx={{ mt: 1 }}>La caja cambió antes de que llegara. Si todavía hace falta, hazlo otra vez.</Typography>}
        </Box>
        {!r && (
          <>
            <Typography role="status" sx={{ mt: 2 }}>
              {leido === null ? 'Comprobando…' : leido === 'sinRed' ? 'No hay conexión. Lo comprobamos solos cuando vuelva.' : 'Todavía no aparece. Toca «Reintentar»: no se guarda dos veces.'}
            </Typography>
            {error && <Typography role="alert" sx={{ mt: 2, color: 'error.main' }}>{error}</Typography>}
            {leido === 'sinRastro' && (
              <>
                <Typography sx={{ mt: 2 }}>
                  Para revisar tú, búscalo en <Link component={RouterLink} to={admin ? '/solicitudes?vista=historial' : '/solicitudes'}>{admin ? 'Solicitudes › Historial' : 'Solicitudes › Mis solicitudes'}</Link>.
                </Typography>
                <FormControlLabel control={<Checkbox checked={revisado} disabled={enviando} onChange={(_, v) => setRevisado(v)} />} sx={{ mt: 1, ...ALTO }} label={`Ya revisé y mi ${que} no se guardó.`} />
              </>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, pt: 3 }}>
        <Button variant="outlined" onClick={onCerrar} sx={{ gap: 2, ...ALTO }}>Cerrar <Tecla>Esc</Tecla></Button>
        {(r ? solicitud !== 'pendiente' : revisado) ? <Button variant="contained" onClick={onOtro} sx={ALTO}>Escribir otro</Button>
          : !r && <BotonDirecto enviando={enviando} textoEnviando="Guardando…" enDuda onClick={() => { setError(null); reintentar() }} sx={ALTO}>Reintentar</BotonDirecto>}
      </DialogActions>
    </>
  )
}

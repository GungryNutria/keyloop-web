import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useId, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { pieDeFormulario, TituloDeDialogo } from '../../componentes/TituloDeDialogo'
import { formatoFechaHora } from '../../lib/formato'
import { claveSesion, type SesionVista } from '../../sesion/sesion'
import { colores } from '../../tema/tokens'
import { TOCA } from '../documentos/piezas'
import { soltar } from './datos'
import { textoDePerdida, type Perdida } from './textos'

/** Arriba del panel, en todos los pasos menos el Resumen (frame 15). */
export const DelPreRegistro = ({ unidad }: { unidad: string | null }) => (
  <Box role="note" sx={{ borderLeft: 4, borderColor: colores.primary, bgcolor: 'background.paper', borderRadius: 1, px: 3, py: 2, mb: 3 }}>
    <strong>Pre-registro{unidad ? ` de ${unidad}` : ''}, llenado en su celular.</strong> Revisa sus datos en Titular y Vehículos. Ahí también van la nota y la factura.
  </Box>
)

/** Se detiene todo: aquí ya no se guarda ni se cobra. Lo capturado se queda por si esta caja lo vuelve a tomar. */
export function PerdioElPreRegistro({ perdida, onSalir }: { perdida: Perdida; onSalir: () => void }) {
  const id = useId()
  const { titulo, texto } = textoDePerdida(perdida)
  return (
    <Dialog open aria-labelledby={id}>
      <TituloDeDialogo id={id} onCerrar={onSalir}>{titulo}</TituloDeDialogo>
      <DialogContent>{texto}</DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}><Button variant="contained" autoFocus onClick={onSalir}>Volver a Caja</Button></DialogActions>
    </Dialog>
  )
}

/** `liberar` antes de navegar a propósito: ya se guardó, o ya no la tiene, y no se pregunta ni se suelta. */
export function useSalida() {
  const libre = useRef(false)
  const liberar = useCallback(() => { libre.current = true }, [])
  return { libre, liberar }
}

/** Entre el alta y su cobro no se sale; con la sesión vencida o al elegir privada, no se pregunta. */
const SIN_PREGUNTAR = ['/alta', '/alta/cobrar', '/entrar', '/privada']

/**
 * Salir del alta retomada, por donde sea (Cancelar, Esc, el menú, la búsqueda o la flecha del navegador), pregunta y la suelta: sigue vigente con el mismo
 * código. Si no se pudo soltar, se sale igual: el mismo usuario
 * la retoma directo y otra caja puede tomarla.
 */
export function AlSalirSuelta({ id, venceEn, zona, libre, onSalir }: { id: string; venceEn: string; zona: string | undefined; libre: { readonly current: boolean }; onSalir: () => void }) {
  const titulo = useId()
  const [soltando, setSoltando] = useState(false)
  const clientes = useQueryClient()
  const privada = () => clientes.getQueryData<SesionVista>(claveSesion)?.privadaActiva?.id
  const [enPrivada] = useState(privada)
  // Al cambiar de privada ya se preguntó, y desde la otra no se puede soltar.
  const salida = useBlocker(({ nextLocation }) => !libre.current && !SIN_PREGUNTAR.includes(nextLocation.pathname) && privada() === enPrivada)
  if (salida.state !== 'blocked') return null
  const seguir = () => { if (!soltando) salida.reset() }
  const salir = () => {
    setSoltando(true)
    void soltar(id).catch(() => {}).then(() => { onSalir(); salida.proceed() })
  }
  return (
    <Dialog open aria-labelledby={titulo} onClose={seguir}>
      <TituloDeDialogo id={titulo} onCerrar={seguir}>¿Salir del alta?</TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        <div>El pre-registro se queda guardado hasta el {formatoFechaHora(venceEn, zona)}. Se retoma con el mismo código.</div>
        <div>Los TAGs, la nota y la factura se capturan otra vez.</div>
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}>
        <Button variant="outlined" disabled={soltando} onClick={seguir}>Seguir aquí</Button>
        <Button variant="contained" loading={soltando} disabled={soltando} onClick={salir}>Salir</Button>
      </DialogActions>
    </Dialog>
  )
}

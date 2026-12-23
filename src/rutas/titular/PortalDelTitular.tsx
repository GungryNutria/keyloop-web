import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { useAviso } from '../../componentes/Avisos'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { formatoFechaHora } from '../../lib/formato'
import { formatoCelular } from '../../residente/textos'
import { exigir } from '../../sesion/sesion'
import { fuentes } from '../../tema/tokens'
import { mensajeDe } from '../configuracion/datos'

type Ficha = components['schemas']['TitularFichaDto']

/** Spec 031 (frames 17 y 18): si el residente ya creó su contraseña del portal. La ven los 3 roles (`titular.portal`). */
export function PortalDelTitular({ portal, zona, onRestablecer }: { portal: NonNullable<Ficha['portal']>; zona: string; onRestablecer: () => void }) {
  return (
    <Box sx={{ py: 2.5 }}>
      <Typography sx={{ fontWeight: 700 }}>{portal.activadoEn ? `Activado el ${formatoFechaHora(portal.activadoEn, zona)}` : 'Sin activar'}</Typography>
      {portal.activadoEn
        ? <Button variant="outlined" onClick={onRestablecer} sx={{ minHeight: 44, mt: 2, px: { xs: 2.5, sm: 4 }, whiteSpace: 'nowrap' }}>Restablecer contraseña</Button>
        : <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: 13, mt: 0.5 }}>Se activa cuando entra con su celular y crea su contraseña.</Typography>}
    </Box>
  )
}

/**
 * Restablecer la contraseña del portal (spec 031, frames 19 a 21). Va en la ficha y no en la fila «Portal», que desaparece si al releer
 * el titular ya está en baja o sin celular: así el diálogo conserva el mensaje. La casilla de identificación vive solo aquí: la API no la recibe.
 */
export function DialogoRestablecerPortal({ ficha, onCerrar }: { ficha: Ficha; onCerrar: () => void }) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const completo = useDialogoCompleto()
  const id = useId()
  const idAyuda = useId()
  // Lo que se identificó al abrir, aunque la ficha se relea debajo.
  const [{ nombre, celular }] = useState({ nombre: ficha.nombre, celular: ficha.celular })
  const [identificado, setIdentificado] = useState(false)
  const cerrar = () => {
    onCerrar()
    // El botón que abrió el diálogo ya no existe si la fila cambió: el foco va al título «Datos».
    setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) document.getElementById('sec-datos')?.focus() }, 0)
  }
  const restablecer = useMutation({
    mutationFn: () => exigir(api.POST('/api/v1/titulares/{id}/portal/restablecer', { params: { path: { id: ficha.id } } })),
    // Sin red, que falle y se vea el error; no se manda después, cuando el titular ya no está enfrente.
    networkMode: 'always',
    onSuccess: (nueva) => {
      clientes.setQueryData(['titular', ficha.id], nueva)
      void clientes.invalidateQueries({ queryKey: ['titular', ficha.id, 'historial'] })
      cerrar()
      avisar('Contraseña restablecida. Pídele que cree la nueva ahora.')
    },
    onError: async (e) => {
      const codigo = e instanceof ErrorDeApi ? e.error.codigo : null
      // Otra caja lo cambió: la ficha se relee para que la fila diga lo de hoy.
      if (codigo === 'PORTAL_SIN_ACTIVAR') {
        await clientes.invalidateQueries({ queryKey: ['titular', ficha.id] })
        cerrar()
        avisar('El portal ya estaba sin activar.')
      } else if (codigo === 'TITULAR_EN_BAJA' || codigo === 'SIN_CELULAR') void clientes.invalidateQueries({ queryKey: ['titular', ficha.id] })
    },
  })
  const error = mensajeDe(restablecer.error)
  return (
    <Dialog open onClose={() => { if (!restablecer.isPending) cerrar() }} maxWidth="xs" fullWidth fullScreen={completo} aria-labelledby={id}>
      <TituloDeDialogo id={id} onCerrar={() => { if (!restablecer.isPending) cerrar() }}>
        {/* A 360 px cabe en una línea junto a «Cerrar». */}
        <Box component="span" sx={{ fontSize: { xs: 17, sm: 'inherit' }, lineHeight: 1.25 }}>Restablecer contraseña del portal</Box>
      </TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gap: 3, alignContent: 'start' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: '44px minmax(0, 1fr)', border: 1, borderColor: 'text.primary', borderRadius: 1.5, py: 3, pr: 3 }}>
          <Checkbox id={`${id}-casilla`} checked={identificado} onChange={(e) => setIdentificado(e.target.checked)} disabled={restablecer.isPending}
            sx={{ mt: '-11px', width: 44, height: 44 }} slotProps={{ input: { 'aria-describedby': idAyuda } }} />
          <Box>
            <Box component="label" htmlFor={`${id}-casilla`} sx={{ display: 'block', fontWeight: 700, cursor: 'pointer', overflowWrap: 'anywhere' }}>Ya identifiqué a {nombre}</Box>
            <Typography id={idAyuda} variant="body2" sx={{ color: 'text.secondary' }}>Pídele una identificación con foto y compara el nombre.</Typography>
          </Box>
        </Box>
        <Box component="ul" sx={{ m: 0, pl: 5, display: 'grid', gap: 1.5 }}>
          <li>Se borra su contraseña y se cierran sus sesiones abiertas.</li>
          <li>Aplica en todas las privadas donde esté registrado el <Box component="span" sx={{ fontFamily: fuentes.mono, whiteSpace: 'nowrap' }}>{formatoCelular(celular ?? '')}</Box>.</li>
          <li>Sus TAGs y sus pagos no cambian.</li>
        </Box>
        <Typography><strong>Pídele que cree la nueva ahí mismo,</strong> desde su celular, antes de irse.</Typography>
        {error && <Typography role="alert" color="error">{error}</Typography>}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': { minHeight: { xs: 48, sm: 44 } } }}>
        {/* El foco inicial va a Cancelar, no a la acción que confirma (AC-UX-10). */}
        <Button variant="outlined" onClick={cerrar} disabled={restablecer.isPending} autoFocus>Cancelar</Button>
        <Button variant="contained" onClick={() => restablecer.mutate()} disabled={!identificado || restablecer.isPending}>Restablecer</Button>
      </DialogActions>
    </Dialog>
  )
}

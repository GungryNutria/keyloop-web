import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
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
import { Interruptor } from '../../componentes/Interruptor'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { formatoCelular } from '../../residente/textos'
import { exigir } from '../../sesion/sesion'
import { fuentes } from '../../tema/tokens'
import { mensajeDe } from '../configuracion/datos'
import { detalleDeAvisos, razonSinCelular } from './avisosWhatsapp'

type Ficha = components['schemas']['TitularFichaDto']

/**
 * Spec 021 (D-4): el consentimiento de avisos por WhatsApp en la ficha. Lo cambian los 3 roles (`titular.avisos`). Encender pide
 * confirmar que el titular dijo que sí; apagar no pide nada. 422 `SIN_CELULAR` y 409 `TITULAR_EN_BAJA` releen la ficha.
 */
export function AvisosDelTitular({ ficha, editable, zona }: { ficha: Ficha; editable: boolean; zona: string }) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const idEstado = useId()
  const idDetalle = useId()
  const [preguntando, setPreguntando] = useState(false)
  const acepta = ficha.avisosWhatsapp.acepta
  const razon = razonSinCelular(ficha)
  const cambiar = useMutation({
    mutationFn: (nuevo: boolean) => exigir(api.PUT('/api/v1/titulares/{id}/avisos-whatsapp', { params: { path: { id: ficha.id } }, body: { acepta: nuevo } })),
    onSuccess: (nueva, nuevo) => {
      clientes.setQueryData(['titular', ficha.id], nueva)
      void clientes.invalidateQueries({ queryKey: ['titular', ficha.id, 'historial'] })
      setPreguntando(false)
      avisar(nuevo ? 'Aceptó avisos por WhatsApp.' : 'Ya no recibirá avisos por WhatsApp.')
    },
    onError: (e) => {
      // El celular o el estado cambiaron en otra caja: la ficha se relee para que el interruptor diga lo de hoy.
      if (e instanceof ErrorDeApi && (e.error.codigo === 'SIN_CELULAR' || e.error.codigo === 'TITULAR_EN_BAJA')) void clientes.invalidateQueries({ queryKey: ['titular', ficha.id] })
    },
  })
  const deshabilitado = !editable || cambiar.isPending || (!acepta && !!razon)
  const error = !preguntando ? mensajeDe(cambiar.error) : null

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 0.5 }}>
        <Interruptor
          checked={acepta}
          disabled={deshabilitado}
          onChange={(e) => { if (e.target.checked) { cambiar.reset(); setPreguntando(true) } else cambiar.mutate(false) }}
          slotProps={{ input: { 'aria-label': 'Avisos por WhatsApp', 'aria-describedby': `${idEstado} ${idDetalle}` } }}
        />
        <Typography id={idEstado} sx={{ fontWeight: 700 }}>{acepta ? 'Acepta' : 'No acepta'}</Typography>
      </Box>
      <Typography id={idDetalle} variant="body2" sx={{ color: 'text.secondary', fontSize: 13 }}>{detalleDeAvisos(ficha, zona)}</Typography>
      {error && <Typography role="alert" color="error" variant="body2" sx={{ mt: 1 }}>{error}</Typography>}
      {preguntando && ficha.celular && (
        <DialogoAcepta celular={ficha.celular} cargando={cambiar.isPending} error={mensajeDe(cambiar.error)}
          onCancelar={() => setPreguntando(false)} onAceptar={() => cambiar.mutate(true)} />
      )}
    </Box>
  )
}

function DialogoAcepta({ celular, cargando, error, onCancelar, onAceptar }: { celular: string; cargando: boolean; error: string | null; onCancelar: () => void; onAceptar: () => void }) {
  const completo = useDialogoCompleto()
  return (
    <Dialog open onClose={onCancelar} maxWidth="xs" fullWidth fullScreen={completo} aria-labelledby="dialogo-acepta-avisos">
      <TituloDeDialogo id="dialogo-acepta-avisos" onCerrar={onCancelar}>¿Acepta avisos por WhatsApp?</TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gap: 2, pt: 1, alignContent: 'start' }}>
        <Typography>Pregúntale al titular:</Typography>
        <Typography sx={{ px: 3, py: 2, border: 1, borderColor: 'text.primary', borderRadius: 1 }}>
          «Todavía no enviamos avisos. Cuando empiecen, ¿quieres que te mandemos uno por WhatsApp, al <Box component="span" sx={{ fontFamily: fuentes.mono, whiteSpace: 'nowrap' }}>{formatoCelular(celular)}</Box>, antes de que venza tu pago?»
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          Márcalo solo si dijo que sí. Queda en el historial con tu nombre. Lo puede quitar cuando quiera, en la caja o en el portal.
        </Typography>
        {error && <Typography role="alert" color="error">{error}</Typography>}
      </DialogContent>
      <DialogActions sx={pieDeFormulario}>
        {/* El foco inicial va a Cancelar, no a la acción que confirma (AC-UX-10). */}
        <Button variant="outlined" onClick={onCancelar} autoFocus>Cancelar</Button>
        <Button variant="contained" onClick={onAceptar} disabled={cargando}>Sí, aceptó</Button>
      </DialogActions>
    </Dialog>
  )
}

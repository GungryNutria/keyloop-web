import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import { useEffect, useRef, useState } from 'react'
import { Campo } from '../componentes/Campo'
import { pieDeFormulario, TituloDeDialogo } from '../componentes/TituloDeDialogo'
import { formatoFechaHora } from '../lib/formato'
import { TOCA_EN_EL_PIE } from '../rutas/documentos/piezas'
import { cobranza } from '../tema/tokens'
import { direccionDe } from './enlace'
import type { Registro } from './registro'

/** Frame 39: cómo regresar otro día. El enlace solo se escribe en la pantalla si el navegador no deja copiarlo. */
export function SeguirDespues({ registro: { token, vista }, sinGuardar, onCerrar }: { registro: Registro; sinGuardar: boolean; onCerrar: () => void }) {
  const [copia, setCopia] = useState<'no' | 'si' | 'a mano'>('no')
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => { if (copia === 'a mano') { campo.current?.focus(); campo.current?.select() } }, [copia])
  const copiar = async () => {
    setCopia('no')
    try { await navigator.clipboard.writeText(direccionDe(token)); setCopia('si') } catch { setCopia('a mano') }
  }
  return (
    <Dialog open aria-labelledby="despues" onClose={onCerrar}>
      <TituloDeDialogo id="despues" onCerrar={onCerrar}>Seguir después</TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
        <div>Lo que ya guardaste te espera hasta el {formatoFechaHora(vista.venceEn)}. Para regresar, copia tu enlace y guárdalo.</div>
        {sinGuardar && <strong>Lo de este paso se guarda al tocar Siguiente.</strong>}
        <div>No lo compartas: quien lo abra puede ver y cambiar tus datos.</div>
        {copia === 'a mano' && <Campo etiqueta="Mantén presionado tu enlace para copiarlo" value={direccionDe(token)} inputRef={campo} slotProps={{ htmlInput: { readOnly: true } }} />}
        <Box role="status" sx={{ color: cobranza.ok.ink, fontWeight: 600 }}>{copia === 'si' ? 'Enlace copiado.' : ''}</Box>
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA_EN_EL_PIE }}>
        <Button variant="outlined" onClick={onCerrar}>Seguir aquí</Button>
        <Button variant="contained" autoFocus onClick={() => void copiar()}>Copiar enlace</Button>
      </DialogActions>
    </Dialog>
  )
}

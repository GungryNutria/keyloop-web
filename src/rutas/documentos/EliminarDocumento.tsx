import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import { useId, useState } from 'react'
import { Campo } from '../../componentes/Campo'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { mensajeDe } from '../configuracion/datos'
import { useEliminarDocumento } from './datos'
import { TOCA } from './piezas'
import { DOCUMENTO, type Documento, type ListaDeDocumentos } from './textos'

/** Solo el administrador, con motivo. */
export function EliminarDocumento({ doc, onCerrar, onListo, onFallo }: { doc: Documento; onCerrar: () => void; onListo: (d: ListaDeDocumentos) => void; onFallo: () => void }) {
  const id = useId()
  const [motivo, setMotivo] = useState('')
  const eliminar = useEliminarDocumento(onListo)
  const t = DOCUMENTO[doc.clase]
  const cerrar = () => { if (!eliminar.isPending) onCerrar() }
  return (
    <Dialog open fullWidth maxWidth="xs" fullScreen={useDialogoCompleto()} aria-labelledby={id} onClose={cerrar}>
      <TituloDeDialogo id={id} onCerrar={cerrar}>Eliminar {t.el}</TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', alignContent: 'start', gap: 3 }}>
        <div>Ya no se podrá abrir y volverá a contar como faltante si se le pide.</div>
        <Campo etiqueta="Motivo (obligatorio)" autoFocus multiline minRows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} slotProps={{ htmlInput: { maxLength: 300 } }} />
        {eliminar.error && <Typography role="alert" color="error">{mensajeDe(eliminar.error)}</Typography>}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}>
        <Button variant="outlined" disabled={eliminar.isPending} onClick={cerrar}>Cancelar</Button>
        <Button variant="contained" color="error" loading={eliminar.isPending} disabled={!motivo.trim()} onClick={() => eliminar.mutate({ id: doc.id, motivo: motivo.trim() }, { onError: onFallo })}>Eliminar</Button>
      </DialogActions>
    </Dialog>
  )
}

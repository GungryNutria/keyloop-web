import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef } from 'react'
import { useBlocker, type BlockerFunction } from 'react-router-dom'
import { pieDeFormulario, TituloDeDialogo } from '../../componentes/TituloDeDialogo'
import { claveSesion, type SesionVista } from '../../sesion/sesion'
import { TOCA } from '../documentos/piezas'

/**
 * SCRUM-54: con el ticket en camino, o sin saber si se guardó, no se sale del cobro sin preguntar: fuera de aquí se pierde «Reintentar» con la
 * misma llave y otro Confirmar podría cobrar dos veces. Al recargar o cerrar, lo pregunta el navegador.
 */
export function SalidaEnDuda({ activa, enviando, nombre, pasa, onSalir, onSeguir }: {
  activa: boolean; enviando: boolean; nombre: string
  /** La API ya contestó con el ticket: se va a él sin preguntar. */
  pasa: () => boolean
  onSalir: () => void
  onSeguir: () => void
}) {
  const id = useId()
  const clientes = useQueryClient()
  const privada = () => clientes.getQueryData<SesionVista | null>(claveSesion)?.privadaActiva?.id
  // Si la sesión terminó o ya se cambió de privada, este cobro ya no existe: no se detiene la salida.
  const deCual = useRef<string | undefined>(undefined)
  useEffect(() => { deCual.current = clientes.getQueryData<SesionVista | null>(claveSesion)?.privadaActiva?.id }, [clientes])
  const detener: BlockerFunction = () => activa && !pasa() && privada() === deCual.current
  const bloqueo = useBlocker(detener)
  useEffect(() => {
    if (!activa) return
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', alSalir)
    return () => window.removeEventListener('beforeunload', alSalir)
  }, [activa])
  // La API contestó que no se guardó con la pregunta abierta: ya no hay duda y se queda en el cobro, con ese error a la vista.
  useEffect(() => { if (!activa && bloqueo.state === 'blocked') bloqueo.reset() }, [activa, bloqueo])

  if (!activa || bloqueo.state !== 'blocked') return null
  const quedarse = () => { onSeguir(); bloqueo.reset() }
  return (
    <Dialog open aria-labelledby={id} onClose={quedarse}>
      <TituloDeDialogo id={id} onCerrar={quedarse}>¿Salir sin saber si se guardó?</TituloDeDialogo>
      <DialogContent>
        {enviando ? 'El ticket se está guardando.' : 'No sabemos si el ticket se guardó. Quédate y toca Reintentar: no se cobra dos veces.'}
        {` Si sales, revisa los tickets de ${nombre} antes de volver a cobrar.`}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}>
        <Button variant="outlined" color="error" onClick={() => { onSalir(); bloqueo.proceed() }}>Salir del cobro</Button>
        <Button variant="contained" autoFocus onClick={quedarse}>Seguir aquí</Button>
      </DialogActions>
    </Dialog>
  )
}

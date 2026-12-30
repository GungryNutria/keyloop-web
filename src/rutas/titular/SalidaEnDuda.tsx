import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { usePreguntarAlSalir } from '../../componentes/DatosSinGuardar'
import { useBloqueoDeSalida } from '../../componentes/SalidaDelAlta'
import { pieDeFormulario, TituloDeDialogo } from '../../componentes/TituloDeDialogo'
import { claveSesion, type SesionVista } from '../../sesion/sesion'
import { TOCA } from '../documentos/piezas'

/**
 * SCRUM-54: con el ticket en camino, o sin saber si se guardó, no se sale del cobro sin preguntar: fuera de aquí se pierde «Reintentar» con la
 * misma llave y otro Confirmar podría cobrar dos veces. Al recargar o cerrar, lo pregunta el navegador. En el cobro de un pre-registro (spec 051) también
 * pregunta lo suyo cuando no hay duda; con duda solo se pregunta esto, y no se suelta: pudo quedar dado de alta.
 */
export function SalidaEnDuda({ activa, enviando, nombre, pasa, onSalir, onSeguir }: {
  activa: boolean; enviando: boolean; nombre: string
  /** La API ya contestó con el ticket: se va a él sin preguntar. */
  pasa: () => boolean
  /** `delAlta`: además se sale de un pre-registro retomado. */
  onSalir: (delAlta: boolean) => void
  onSeguir: () => void
}) {
  const id = useId()
  const clientes = useQueryClient()
  // Si la sesión terminó, ya es de otra persona (entró en otra pestaña) o ya se cambió de privada, este cobro ya no existe: no se detiene la salida.
  const deQuien = useCallback(() => { const s = clientes.getQueryData<SesionVista | null>(claveSesion); return s ? `${s.usuario.id}.${s.privadaActiva?.id}` : null }, [clientes])
  const alAbrir = useRef<string | null>(null)
  useEffect(() => { alAbrir.current = deQuien() }, [deQuien])
  const porDuda = useRef(false) // por qué se detuvo la última salida
  const { bloqueo, preguntaDelAlta } = useBloqueoDeSalida(() => (porDuda.current = activa && !pasa() && deQuien() === alAbrir.current))
  // «Salir» del menú: se pregunta antes de cerrar la sesión, no al cambiar de pantalla, cuando ya no habría vuelta atrás.
  const [cerrarSesion, setCerrarSesion] = useState<(() => void) | null>(null)
  usePreguntarAlSalir(activa, useCallback((seguir: () => void) => setCerrarSesion(() => seguir), []))
  if (!activa && cerrarSesion) setCerrarSesion(null)
  useEffect(() => {
    if (!activa) return
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', alSalir)
    return () => window.removeEventListener('beforeunload', alSalir)
  }, [activa])
  // La API contestó que no se guardó con la pregunta abierta: ya no hay duda y se queda en el cobro, con ese error a la vista.
  useEffect(() => {
    if (activa || !porDuda.current || bloqueo.state !== 'blocked') return
    onSeguir()
    bloqueo.reset()
  }, [activa, bloqueo, onSeguir])

  if (!activa && preguntaDelAlta) return preguntaDelAlta()
  if (!activa || (bloqueo.state !== 'blocked' && !cerrarSesion)) return null
  const quedarse = () => { onSeguir(); setCerrarSesion(null); bloqueo.reset?.() }
  const salir = () => {
    onSalir(preguntaDelAlta !== null)
    if (cerrarSesion) { setCerrarSesion(null); cerrarSesion() } else bloqueo.proceed?.()
  }
  return (
    <Dialog open aria-labelledby={id} onClose={quedarse}>
      <TituloDeDialogo id={id} onCerrar={quedarse}>¿Salir sin saber si se guardó?</TituloDeDialogo>
      <DialogContent>
        {enviando ? 'El ticket se está guardando.' : 'No sabemos si el ticket se guardó. Quédate y toca Reintentar: no se cobra dos veces.'}
        {` Si sales, revisa los tickets de ${nombre} antes de volver a cobrar.`}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}>
        <Button variant="outlined" color="error" onClick={salir}>Salir del cobro</Button>
        <Button variant="contained" autoFocus onClick={quedarse}>Seguir aquí</Button>
      </DialogActions>
    </Dialog>
  )
}

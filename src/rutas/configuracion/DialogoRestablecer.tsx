import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import { useMutation } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { api } from '../../api/cliente'
import { useAviso } from '../../componentes/Avisos'
import { CampoClave } from '../../componentes/CampoClave'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { exigir } from '../../sesion/sesion'
import { mensajeDe, type Usuario } from './datos'

/** Límites de `contrasena` en POST y PATCH /usuarios. */
export const LARGO_MINIMO = 12
const LARGO_MAXIMO = 200
export const FALTAN_CARACTERES = `Faltan caracteres: mínimo ${LARGO_MINIMO}.`

type Errores = { nueva?: string; confirmar?: string }

function validar(nueva: string, confirmar: string): Errores {
  const e: Errores = {}
  if (nueva.length < LARGO_MINIMO) e.nueva = FALTAN_CARACTERES
  else if (nueva.length > LARGO_MAXIMO) e.nueva = `Usa ${LARGO_MAXIMO} caracteres o menos.`
  if (confirmar !== nueva) e.confirmar = 'Las contraseñas no coinciden.'
  return e
}

// Un administrador le pone contraseña nueva a otro usuario que la olvidó. La API cierra las sesiones de ese usuario.
// Se monta solo mientras está abierto: al cerrar no queda ninguna contraseña en el estado.
export function DialogoRestablecer({ usuario, onCerrar }: { usuario: Usuario; onCerrar: () => void }) {
  const avisar = useAviso()
  const [nueva, setNueva] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [errores, setErrores] = useState<Errores>({})
  const campoNueva = useRef<HTMLInputElement>(null)
  const campoConfirmar = useRef<HTMLInputElement>(null)
  // `isPending` llega hasta el siguiente render; esto frena el segundo envío del mismo instante.
  const enviando = useRef(false)

  const guardando = useMutation({
    mutationFn: () => exigir(api.PATCH('/api/v1/usuarios/{id}', { params: { path: { id: usuario.id } }, body: { contrasena: nueva } })),
    // La mutación retiene la contraseña en su función: fuera de la caché en cuanto se cierra el diálogo.
    gcTime: 0,
    // Sin red, que falle y se vea el error; por omisión TanStack la pausa y la manda al volver la conexión.
    networkMode: 'always',
    onSuccess: () => {
      onCerrar()
      avisar(`Contraseña de ${usuario.usuario} cambiada. Se cerraron sus sesiones.`)
    },
    onSettled: () => { enviando.current = false },
  })

  function cerrar() {
    if (!enviando.current) onCerrar()
  }

  function enviar(ev: FormEvent) {
    ev.preventDefault()
    if (enviando.current) return
    guardando.reset() // quita el error anterior de la API, aunque falle la validación
    const e = validar(nueva, confirmar)
    setErrores(e)
    if (e.nueva) campoNueva.current?.focus()
    else if (e.confirmar) campoConfirmar.current?.focus()
    else {
      enviando.current = true
      guardando.mutate()
    }
  }

  const completo = useDialogoCompleto()
  const errorDeLaApi = mensajeDe(guardando.error)
  return (
    <Dialog open onClose={cerrar} maxWidth="xs" fullWidth fullScreen={completo} aria-labelledby="dialogo-restablecer-titulo">
      <form onSubmit={enviar} noValidate style={completo ? { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 } : undefined}>
        <TituloDeDialogo id="dialogo-restablecer-titulo" onCerrar={cerrar}>Restablecer contraseña</TituloDeDialogo>
        <DialogContent sx={{ display: 'grid', gap: 3 }}>
          <Typography sx={{ overflowWrap: 'anywhere' }}>
            Vas a cambiar la contraseña de <strong>{usuario.nombre}</strong> ({usuario.usuario}).
          </Typography>
          <Typography>Al guardar se cierran sus sesiones abiertas y tendrá que entrar con la contraseña nueva.</Typography>
          <CampoClave etiqueta="Contraseña nueva" autoFocus autoComplete="new-password" value={nueva} error={errores.nueva} helperText={`Mínimo ${LARGO_MINIMO} caracteres.`} readOnly={guardando.isPending} inputRef={campoNueva} onChange={(e) => setNueva(e.target.value)} />
          <CampoClave etiqueta="Confirmar contraseña nueva" autoComplete="new-password" value={confirmar} error={errores.confirmar} readOnly={guardando.isPending} inputRef={campoConfirmar} onChange={(e) => setConfirmar(e.target.value)} />
          {errorDeLaApi && <Typography role="alert" color="error">{errorDeLaApi}</Typography>}
        </DialogContent>
        <DialogActions sx={pieDeFormulario}>
          <Button variant="outlined" onClick={cerrar} disabled={guardando.isPending}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={guardando.isPending}>{guardando.isPending ? 'Guardando…' : 'Guardar contraseña'}</Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

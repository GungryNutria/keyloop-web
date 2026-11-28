import Visibility from '@mui/icons-material/Visibility'
import VisibilityOff from '@mui/icons-material/VisibilityOff'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import Typography from '@mui/material/Typography'
import { useMutation } from '@tanstack/react-query'
import { useState, type ComponentProps, type FormEvent } from 'react'
import { ErrorDeApi } from '../../api/errores'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { cambiarContrasena } from '../../sesion/sesion'

export const LARGO_MINIMO = 12

type Nombre = 'actual' | 'nueva' | 'confirmar'
type Errores = Partial<Record<Nombre, string>>

/** Valida en el cliente antes de llamar a la API. */
export function validar(actual: string, nueva: string, confirmar: string): Errores {
  const e: Errores = {}
  if (!actual) e.actual = 'Escribe tu contraseña actual.'
  if (nueva.length < LARGO_MINIMO) e.nueva = `Usa ${LARGO_MINIMO} caracteres o más.`
  else if (nueva === actual) e.nueva = 'La contraseña nueva debe ser distinta de la actual.'
  if (confirmar !== nueva) e.confirmar = 'Las contraseñas no coinciden.'
  return e
}

/** Traduce el error de la API a un mensaje en español y al campo donde se muestra (null = mensaje general). */
export function errorDeContrasena(e: unknown): { campo: Nombre | null; texto: string } {
  if (!(e instanceof ErrorDeApi)) return { campo: null, texto: 'Algo salió mal. Reintenta.' }
  if (e.estado === 422 || e.error.codigo === 'CONTRASENA_INCORRECTA') return { campo: 'actual', texto: 'La contraseña actual no es correcta.' }
  if (e.estado === 429) return { campo: null, texto: 'Demasiados intentos fallidos. Espera 15 minutos antes de reintentar.' }
  const deNueva = e.error.campos?.find((c) => c.campo === 'nueva')
  if (e.estado === 400 && deNueva) return { campo: 'nueva', texto: deNueva.mensaje }
  return { campo: null, texto: e.error.mensaje }
}

type PropsClave = { etiqueta: string; error?: string } & Omit<ComponentProps<typeof Campo>, 'etiqueta' | 'error' | 'type'>

function CampoClave({ etiqueta, error, helperText, ...resto }: PropsClave) {
  const [visible, setVisible] = useState(false)
  return (
    <Campo
      etiqueta={etiqueta}
      type={visible ? 'text' : 'password'}
      error={!!error}
      helperText={error ?? helperText}
      slotProps={{
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton edge="end" aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${etiqueta.toLowerCase()}`} aria-pressed={visible} onClick={() => setVisible((v) => !v)}>
                {visible ? <VisibilityOff aria-hidden="true" /> : <Visibility aria-hidden="true" />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
      {...resto}
    />
  )
}

const enfocar = (n: Nombre) => document.querySelector<HTMLInputElement>(`#dialogo-contrasena input[name="${n}"]`)?.focus()

// Cambio de contraseña propio (DT-2). El foco inicial es la contraseña actual; Esc cierra sin efecto.
// Al guardar, la API cierra las demás sesiones del usuario; esta sigue abierta.
export function DialogoContrasena({ onCerrar }: { onCerrar: () => void }) {
  const avisar = useAviso()
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [errores, setErrores] = useState<Errores>({})
  const [general, setGeneral] = useState<string | null>(null)

  const guardando = useMutation({
    mutationFn: () => cambiarContrasena(actual, nueva),
    onSuccess: ({ sesionesCerradas }) => {
      onCerrar()
      avisar(sesionesCerradas > 0 ? `Contraseña cambiada. Se cerraron ${sesionesCerradas} ${sesionesCerradas === 1 ? 'sesión' : 'sesiones'} más.` : 'Contraseña cambiada.')
    },
    onError: (e) => {
      const { campo, texto } = errorDeContrasena(e)
      if (campo) {
        setErrores({ [campo]: texto })
        enfocar(campo)
      } else setGeneral(texto)
    },
  })

  function enviar(ev: FormEvent) {
    ev.preventDefault()
    setGeneral(null)
    const e = validar(actual, nueva, confirmar)
    setErrores(e)
    const primero = (['actual', 'nueva', 'confirmar'] as const).find((n) => e[n])
    if (primero) enfocar(primero)
    else guardando.mutate()
  }

  const completo = useDialogoCompleto()
  return (
    <Dialog open onClose={onCerrar} maxWidth="xs" fullWidth fullScreen={completo} aria-labelledby="dialogo-contrasena-titulo">
      <form id="dialogo-contrasena" onSubmit={enviar} noValidate style={completo ? { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 } : undefined}>
        <TituloDeDialogo id="dialogo-contrasena-titulo" onCerrar={onCerrar}>Cambiar contraseña</TituloDeDialogo>
        <DialogContent sx={{ display: 'grid', gap: 3 }}>
          <Typography>Al guardar se cierran tus otras sesiones abiertas; esta sigue activa.</Typography>
          <CampoClave etiqueta="Contraseña actual" autoFocus autoComplete="current-password" value={actual} error={errores.actual} name="actual" onChange={(e) => setActual(e.target.value)} />
          <CampoClave etiqueta="Contraseña nueva" autoComplete="new-password" value={nueva} error={errores.nueva} helperText={`Mínimo ${LARGO_MINIMO} caracteres.`} name="nueva" onChange={(e) => setNueva(e.target.value)} />
          <CampoClave etiqueta="Confirmar contraseña nueva" autoComplete="new-password" value={confirmar} error={errores.confirmar} name="confirmar" onChange={(e) => setConfirmar(e.target.value)} />
          {general && <Typography role="alert" color="error">{general}</Typography>}
        </DialogContent>
        <DialogActions sx={pieDeFormulario}>
          <Button variant="outlined" onClick={onCerrar}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={guardando.isPending}>{guardando.isPending ? 'Guardando…' : 'Guardar contraseña'}</Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { useMutation } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ErrorDeApi } from '../api/errores'
import { useAviso } from '../componentes/Avisos'
import { acceso } from './api'
import { AlertaDeLimite, CampoContrasena, ReglasDeContrasena, useLimiteDeIntentos } from './contrasena'
import { AyudaDeCaja, Encabezado, ErrorEnLinea } from './piezas'
import { RUTA_BASE } from './Shell'
import { errorDeCampo, esLimiteDeIntentos, mensajeDe, NO_COINCIDEN, reglasDeContrasena } from './textos'

type Errores = { actual?: string; nueva?: string; repetida?: string }

/** «Cambiar contraseña» del Perfil (spec 031, frames 12 a 15), igual en todos los modos: pide la actual y no usa código. */
export function CambiarContrasena() {
  const navegar = useNavigate()
  const avisar = useAviso()
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [errores, setErrores] = useState<Errores>({})
  const campoActual = useRef<HTMLInputElement>(null)
  const campoNueva = useRef<HTMLInputElement>(null)
  const campoRepetida = useRef<HTMLInputElement>(null)
  const { limite, frenado, alFallar, quitar } = useLimiteDeIntentos()

  const guardar = useMutation({
    mutationFn: () => acceso.cambiarContrasena(actual, nueva),
    // La mutación retiene las contraseñas en su función: fuera de la caché al salir de la pantalla.
    gcTime: 0,
    // Sin red, que falle y se vea el error; por omisión TanStack la pausa y la manda al volver la conexión.
    networkMode: 'always',
    onSuccess: () => {
      avisar('Contraseña cambiada.')
      navegar(`${RUTA_BASE}/perfil`)
    },
    onError: (e) => {
      if (alFallar(e)) return
      const deLaNueva = errorDeCampo(e, 'nueva')
      if (e instanceof ErrorDeApi && e.error.codigo === 'CONTRASENA_INCORRECTA') {
        setErrores({ actual: 'La contraseña actual no es correcta.' })
        campoActual.current?.focus()
      } else if (deLaNueva) {
        setErrores({ nueva: deLaNueva })
        campoNueva.current?.focus()
      }
      // Lo demás (sin red, 500, 409 `CONTRASENA_CAMBIADA`) sale junto al botón, con lo escrito, para reintentar.
    },
  })

  const reglas = reglasDeContrasena(nueva)
  const listo = actual !== '' && repetida !== '' && reglas.largo && reglas.numero && !frenado
  const alEscribir = (campo: keyof Errores) => {
    // Cambiar la nueva también puede hacer que coincida con la repetida.
    setErrores((e) => ({ ...e, [campo]: undefined, ...(campo === 'nueva' ? { repetida: undefined } : {}) }))
    if (guardar.isError) guardar.reset()
  }
  const enviar = (ev: FormEvent) => {
    ev.preventDefault()
    if (!listo || guardar.isPending) return
    if (nueva === actual) {
      setErrores({ nueva: 'La contraseña nueva debe ser distinta de la actual.' })
      campoNueva.current?.focus()
      return
    }
    if (nueva !== repetida) {
      setErrores({ repetida: NO_COINCIDEN })
      campoRepetida.current?.focus()
      return
    }
    setErrores({})
    quitar()
    guardar.mutate()
  }

  const enCampo = Boolean(errores.actual ?? errores.nueva)
  return (
    <Box sx={{ width: { sm: 560 }, maxWidth: '100%', mx: 'auto', mt: { md: 6 }, display: 'grid', gap: 4, '& .MuiOutlinedInput-root': { minHeight: 48, fontSize: 17 } }}>
      <Button component={Link} to={`${RUTA_BASE}/perfil`} startIcon={<ArrowBackIcon />} sx={{ justifySelf: 'start', px: 0, minWidth: 44, minHeight: 44 }}>Perfil</Button>
      <Encabezado titulo="Cambiar contraseña" apoyo="Al guardar se cierran tus otras sesiones abiertas; esta sigue activa." />
      <Box component="form" noValidate onSubmit={enviar} sx={{ display: 'grid', gap: 4 }}>
        <CampoContrasena etiqueta="Contraseña actual" ojo="la contraseña actual" valor={actual} onCambio={(v) => { setActual(v); alEscribir('actual') }}
          autoComplete="current-password" autoFocus inputRef={campoActual} error={errores.actual} />
        <Box sx={{ display: 'grid', gap: 2 }}>
          <CampoContrasena etiqueta="Contraseña nueva" ojo="la contraseña nueva" valor={nueva} onCambio={(v) => { setNueva(v); alEscribir('nueva') }}
            autoComplete="new-password" inputRef={campoNueva} error={errores.nueva} />
          <ReglasDeContrasena contrasena={nueva} />
        </Box>
        <CampoContrasena etiqueta="Repite la contraseña nueva" ojo="la contraseña repetida" valor={repetida} onCambio={(v) => { setRepetida(v); alEscribir('repetida') }}
          onSalir={() => { if (repetida !== '' && repetida !== nueva) setErrores((e) => ({ ...e, repetida: NO_COINCIDEN })) }}
          autoComplete="new-password" inputRef={campoRepetida} error={errores.repetida} />
        {limite && <AlertaDeLimite limite={limite} />}
        {guardar.isError && !enCampo && !esLimiteDeIntentos(guardar.error) && <ErrorEnLinea>{mensajeDe(guardar.error)}</ErrorEnLinea>}
        <Box sx={{ display: 'flex', justifyContent: { xs: 'stretch', sm: 'flex-end' } }}>
          <Button type="submit" variant="contained" size="large" disabled={!listo} loading={guardar.isPending} sx={{ minHeight: 48, fontSize: 16, width: { xs: '100%', sm: 'auto' }, px: 5 }}>Guardar contraseña</Button>
        </Box>
      </Box>
      <AyudaDeCaja titulo="¿No recuerdas la actual?" sx={{ bgcolor: 'background.paper' }}>Pide en la caja de tu privada que la restablezcan.</AyudaDeCaja>
    </Box>
  )
}

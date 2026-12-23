import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { useMutation } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { ErrorDeApi } from '../../api/errores'
import { acceso, type SesionResidente } from '../api'
import { AlertaDeLimite, CampoContrasena, useLimiteDeIntentos } from '../contrasena'
import { Alerta, AyudaDeCaja, ErrorEnLinea } from '../piezas'
import { esLimiteDeIntentos, mensajeDe } from '../textos'
import { CelularFijo, Titulo } from './piezasEntrada'

/**
 * «Escribe tu contraseña» cuando la caja la restablece (spec 031, frames 02 a 04 y 09): no hay código por WhatsApp, así que esta
 * pantalla no tiene cómo pedirlo. `yaExiste`: llegó de crear la cuenta con un 409 `CUENTA_YA_EXISTE`.
 */
export function PasoContrasenaCaja({ celular, yaExiste, onCambiar, onEntrar }: { celular: string; yaExiste: boolean; onCambiar: () => void; onEntrar: (s: SesionResidente) => void }) {
  const [contrasena, setContrasena] = useState('')
  const [incorrecta, setIncorrecta] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const { limite, frenado, alFallar, quitar } = useLimiteDeIntentos()
  const entrar = useMutation({
    mutationFn: () => acceso.entrar(celular, contrasena),
    // La mutación retiene la contraseña en su función: fuera de la caché al salir de la pantalla.
    gcTime: 0,
    // Sin red, que falle y se vea el error; por omisión TanStack la pausa y la manda al volver la conexión.
    networkMode: 'always',
    onSuccess: onEntrar,
    onError: (e) => {
      if (alFallar(e)) return
      if (e instanceof ErrorDeApi && e.error.codigo === 'CONTRASENA_INCORRECTA') {
        setIncorrecta(true)
        campo.current?.focus()
      }
    },
  })
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (!contrasena || frenado || entrar.isPending) return
    quitar()
    setIncorrecta(false)
    entrar.mutate()
  }
  return (
    <Box component="form" noValidate onSubmit={enviar} sx={{ display: 'grid', gap: 4 }}>
      <Titulo>Escribe tu contraseña</Titulo>
      {yaExiste && <Alerta tipo="info" titulo="Este celular ya tiene cuenta.">Entra con tu contraseña.</Alerta>}
      <CelularFijo celular={celular} onCambiar={onCambiar} />
      <CampoContrasena
        valor={contrasena}
        onCambio={(v) => {
          setContrasena(v)
          setIncorrecta(false)
          if (entrar.isError) entrar.reset()
        }}
        autoComplete="current-password"
        autoFocus
        inputRef={campo}
        error={incorrecta ? 'La contraseña no es correcta. Revísala.' : undefined}
      />
      {limite && <AlertaDeLimite limite={limite} />}
      {entrar.isError && !incorrecta && !esLimiteDeIntentos(entrar.error) && <ErrorEnLinea>{mensajeDe(entrar.error)}</ErrorEnLinea>}
      <Button type="submit" variant="contained" size="large" fullWidth loading={entrar.isPending} disabled={frenado}>Entrar</Button>
      <AyudaDeCaja titulo="¿La olvidaste o no la creaste tú?" sx={{ bgcolor: { xs: 'background.paper', sm: 'paper' } }}>
        Pide en la caja de tu privada que la restablezcan.
      </AyudaDeCaja>
    </Box>
  )
}

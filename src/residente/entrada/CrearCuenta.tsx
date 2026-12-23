import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { useMutation } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { ErrorDeApi } from '../../api/errores'
import { acceso, type SesionResidente } from '../api'
import { AvisoDesactualizado, esAvisoDesactualizado } from '../aviso-privacidad/AvisoDesactualizado'
import { AlertaDeLimite, CampoContrasena, ReglasDeContrasena, useLimiteDeIntentos } from '../contrasena'
import { ErrorEnLinea } from '../piezas'
import { errorDeCampo, esLimiteDeIntentos, mensajeDe, NO_COINCIDEN, reglasDeContrasena } from '../textos'
import { CasillasDeLaCuenta, obligatoriasMarcadas, SIN_MARCAR } from './CasillasDeLaCuenta'
import { CelularFijo, Titulo } from './piezasEntrada'

/**
 * Primera vez sin código por WhatsApp (spec 031, frames 06 a 10). Las contraseñas y las casillas viven solo aquí: al salir de la
 * pantalla («Cambiar», o la cuenta ya existe) se borran.
 */
export function CrearCuenta({ celular, onCambiar, onEntrar, onYaExiste, onNoRegistrado }: {
  celular: string
  onCambiar: () => void
  onEntrar: (s: SesionResidente) => void
  /** 409 `CUENTA_YA_EXISTE`: alguien la creó mientras tanto. No se intenta entrar con lo que acaba de escribir. */
  onYaExiste: () => void
  /** 401 `SIN_TITULARES`: la caja dio de baja el celular mientras tanto. */
  onNoRegistrado: () => void
}) {
  const [contrasena, setContrasena] = useState('')
  const [repetida, setRepetida] = useState('')
  const [noCoinciden, setNoCoinciden] = useState(false)
  const [casillas, setCasillas] = useState(SIN_MARCAR)
  const campo = useRef<HTMLInputElement>(null)
  const campoRepetida = useRef<HTMLInputElement>(null)
  const { limite, frenado, alFallar, quitar } = useLimiteDeIntentos()
  const crear = useMutation({
    mutationFn: () => acceso.crearCuenta(celular, contrasena, casillas.whatsapp),
    // La mutación retiene la contraseña en su función: fuera de la caché al salir de la pantalla.
    gcTime: 0,
    // Sin red, que falle y se vea el error; por omisión TanStack la pausa y la manda al volver la conexión.
    networkMode: 'always',
    onSuccess: onEntrar,
    onError: (e) => {
      if (alFallar(e) || !(e instanceof ErrorDeApi)) return
      if (e.error.codigo === 'CUENTA_YA_EXISTE') onYaExiste()
      else if (e.error.codigo === 'SIN_TITULARES') onNoRegistrado()
      else if (errorDeCampo(e, 'contrasena')) campo.current?.focus()
    },
  })

  const reglas = reglasDeContrasena(contrasena)
  const desactualizado = esAvisoDesactualizado(crear.error)
  const listo = reglas.largo && reglas.numero && repetida !== '' && obligatoriasMarcadas(casillas) && !frenado
  const errorContrasena = errorDeCampo(crear.error, 'contrasena')
  const alEscribir = () => {
    setNoCoinciden(false)
    if (crear.isError && !desactualizado) crear.reset()
  }
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (!listo || desactualizado || crear.isPending) return
    if (contrasena !== repetida) {
      setNoCoinciden(true)
      campoRepetida.current?.focus()
      return
    }
    quitar()
    crear.mutate()
  }

  return (
    <Box component="form" noValidate onSubmit={enviar} sx={{ display: 'grid', gap: 4 }}>
      <Titulo apoyo="Es tu primera vez aquí. Con ella entrarás la próxima vez.">Crea tu contraseña</Titulo>
      <CelularFijo celular={celular} onCambiar={onCambiar} />
      <Box sx={{ display: 'grid', gap: 2 }}>
        <CampoContrasena valor={contrasena} onCambio={(v) => { setContrasena(v); alEscribir() }} autoComplete="new-password" autoFocus inputRef={campo} error={errorContrasena} />
        <ReglasDeContrasena contrasena={contrasena} />
      </Box>
      <CampoContrasena
        etiqueta="Repite la contraseña"
        ojo="la contraseña repetida"
        valor={repetida}
        onCambio={(v) => { setRepetida(v); alEscribir() }}
        onSalir={() => setNoCoinciden(repetida !== '' && repetida !== contrasena)}
        autoComplete="new-password"
        inputRef={campoRepetida}
        error={noCoinciden ? NO_COINCIDEN : undefined}
      />
      <CasillasDeLaCuenta valor={casillas} onCambio={setCasillas} ayudaWhatsapp="Opcional. Te escribimos antes de que venza tu pago. Lo quitas cuando quieras en Perfil." />
      {limite && <AlertaDeLimite limite={limite} />}
      {crear.isError && !desactualizado && !errorContrasena && !esLimiteDeIntentos(crear.error) && <ErrorEnLinea>{mensajeDe(crear.error)}</ErrorEnLinea>}
      {desactualizado
        ? <AvisoDesactualizado />
        : <Button type="submit" variant="contained" size="large" fullWidth loading={crear.isPending} disabled={!listo}>Crear contraseña y entrar</Button>}
    </Box>
  )
}

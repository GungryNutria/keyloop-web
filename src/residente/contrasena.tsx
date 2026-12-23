import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import ErrorIcon from '@mui/icons-material/Error'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import { useCallback, useEffect, useRef, useState, type Ref } from 'react'
import { Campo } from '../componentes/Campo'
import { colores } from '../tema/tokens'
import { Alerta, soloLector } from './piezas'
import { limiteDeIntentos, reglasDeContrasena, type LimiteDeIntentos } from './textos'

// Lo que comparten las pantallas que piden una contraseña (spec 031): Entrar, crear la cuenta y «Cambiar contraseña» del Perfil.

/**
 * Un error que sale al dejar un campo empuja lo de abajo. Si lo dejó por tocar otra cosa, se espera a que suelte: mover la página entre
 * `mousedown` y `mouseup` haría que ese toque (la casilla del aviso, el botón) se perdiera.
 */
function useAlSoltar() {
  const presionado = useRef(false)
  useEffect(() => {
    const presiona = () => { presionado.current = true }
    const suelta = () => { presionado.current = false }
    document.addEventListener('mousedown', presiona, true)
    document.addEventListener('mouseup', suelta, true)
    return () => {
      document.removeEventListener('mousedown', presiona, true)
      document.removeEventListener('mouseup', suelta, true)
    }
  }, [])
  return (hacer: () => void) => {
    // El `click` va en el mismo turno que `mouseup`: con `setTimeout` queda después.
    if (presionado.current) document.addEventListener('mouseup', () => setTimeout(hacer, 0), { once: true, capture: true })
    else hacer()
  }
}

/** `onSalir`: al dejar el campo (ya soltado el toque que lo dejó). `ojo`: qué muestra el botón ("la contraseña repetida"), para que cada campo de la pantalla tenga su propio nombre accesible. */
export function CampoContrasena({ valor, onCambio, onSalir, error, etiqueta = 'Contraseña', ojo = 'la contraseña', autoComplete, autoFocus = false, inputRef }: {
  valor: string
  onCambio: (v: string) => void
  onSalir?: () => void
  error?: string
  etiqueta?: string
  ojo?: string
  autoComplete: 'current-password' | 'new-password'
  autoFocus?: boolean
  inputRef?: Ref<HTMLInputElement>
}) {
  const [ver, setVer] = useState(false)
  const alSoltar = useAlSoltar()
  return (
    <Campo
      etiqueta={etiqueta}
      type={ver ? 'text' : 'password'}
      autoComplete={autoComplete}
      autoFocus={autoFocus}
      inputRef={inputRef}
      value={valor}
      onChange={(e) => onCambio(e.target.value)}
      onBlur={onSalir && (() => alSoltar(onSalir))}
      error={Boolean(error)}
      helperText={error && (
        <Box component="span" sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', fontSize: 14, fontWeight: 600 }}>
          <ErrorIcon aria-hidden="true" sx={{ fontSize: 16, mt: '2px' }} />
          <span>{error}</span>
        </Box>
      )}
      sx={{ '& .MuiFormHelperText-root': { mx: 0 } }}
      slotProps={{
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton onClick={() => setVer((v) => !v)} aria-label={`${ver ? 'Ocultar' : 'Mostrar'} ${ojo}`} edge="end" sx={{ minWidth: 44, minHeight: 44 }}>
                {ver ? <VisibilityOffIcon /> : <VisibilityIcon />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  )
}

export function ReglasDeContrasena({ contrasena }: { contrasena: string }) {
  const reglas = reglasDeContrasena(contrasena)
  return (
    <Box component="ul" aria-label="Reglas de la contraseña" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1, fontSize: 14 }}>
      {([['largo', '8 caracteres o más'], ['numero', 'Al menos un número']] as const).map(([k, t]) => (
        <Box component="li" key={k} sx={{ display: 'flex', gap: 1.5, alignItems: 'center', color: reglas[k] ? colores.ink : 'text.secondary' }}>
          {reglas[k]
            ? <CheckCircleIcon sx={{ fontSize: 18, color: '#1B5E34' }} aria-hidden="true" />
            : <RadioButtonUncheckedIcon sx={{ fontSize: 18 }} aria-hidden="true" />}
          {t}
          <Box component="span" sx={soloLector}>{reglas[k] ? '(cumple)' : '(falta)'}</Box>
        </Box>
      ))}
    </Box>
  )
}

/**
 * El 429 de una pantalla con contraseña: `frenado` hasta la hora que dio la API y después se quita solo. Si la API no dice cuánto
 * esperar, el aviso sale sin frenar el botón (nada lo volvería a habilitar).
 */
export function useLimiteDeIntentos() {
  const [limite, setLimite] = useState<LimiteDeIntentos | null>(null)
  const hasta = limite?.hasta ?? null
  useEffect(() => {
    if (hasta === null) return
    // Contra el reloj, no con un solo `setTimeout`: si el teléfono se duerme, el temporizador se atrasa.
    const t = setInterval(() => { if (Date.now() >= hasta) setLimite(null) }, 1000)
    return () => clearInterval(t)
  }, [hasta])
  /** `true` si el error era el límite (y ya quedó a la vista). */
  const alFallar = useCallback((e: unknown) => {
    const l = limiteDeIntentos(e)
    setLimite(l)
    return l !== null
  }, [])
  const quitar = useCallback(() => setLimite(null), [])
  return { limite, frenado: hasta !== null, alFallar, quitar }
}

export function AlertaDeLimite({ limite }: { limite: LimiteDeIntentos }) {
  return <Alerta tipo="error" titulo="Demasiados intentos.">{limite.texto}</Alerta>
}

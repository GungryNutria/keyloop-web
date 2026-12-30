import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { ErrorDeApi } from '../api/errores'
import { Logo } from '../componentes/Logo'
import { Tecla } from '../componentes/Tecla'
import { useSesionDeOtraPestana } from '../sesion/otraPestana'
import { claveSesion, elegirPrivada, recordarPrivada, ROL_ETIQUETA, salir, ultimaPrivada, type SesionVista } from '../sesion/sesion'
import { useNavigate } from 'react-router-dom'

// FX-27 paso 2 y captura 02: quien tiene varias privadas elige una; la última que usó viene lista.
export function ElegirPrivada({ sesion }: { sesion: SesionVista }) {
  useSesionDeOtraPestana(sesion)
  const { usuario, empresa, privadas } = sesion
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const ultima = ultimaPrivada(usuario.id)
  const [indice, setIndice] = useState(() => Math.max(0, privadas.findIndex((p) => p.id === ultima)))
  const opciones = useRef<(HTMLDivElement | null)[]>([])
  const elegida = privadas[indice]

  useEffect(() => {
    opciones.current[indice]?.focus()
  }, [indice])

  const elegir = useMutation({
    mutationFn: (id: string) => elegirPrivada(id),
    onSuccess: (vista) => {
      recordarPrivada(usuario.id, vista.privadaActiva?.id ?? '')
      clientes.setQueryData(claveSesion, vista)
      navegar('/', { replace: true })
    },
  })

  const otroUsuario = useMutation({
    mutationFn: salir,
    onSettled: () => {
      clientes.clear()
      clientes.setQueryData(claveSesion, null)
      navegar('/entrar', { replace: true })
    },
  })

  const entrar = () => elegida && !elegir.isPending && elegir.mutate(elegida.id)

  // El teclado vale en toda la página (no solo con el foco en una opción): así Enter, flechas, números
  // y Esc funcionan aunque el foco se haya quedado en el cuerpo al llegar desde Entrar.
  const teclado = useRef<(e: KeyboardEvent) => void>(() => undefined)
  useEffect(() => {
    teclado.current = (e) => {
      if (e.key === 'ArrowDown') setIndice((i) => (i + 1) % privadas.length)
      else if (e.key === 'ArrowUp') setIndice((i) => (i - 1 + privadas.length) % privadas.length)
      else if (/^[1-9]$/.test(e.key) && Number(e.key) <= privadas.length) setIndice(Number(e.key) - 1)
      else if (e.key === 'Enter') {
        if ((e.target as HTMLElement).closest('button')) return // un botón enfocado hace lo suyo
        entrar()
      } else if (e.key === 'Escape') otroUsuario.mutate()
      else return
      e.preventDefault()
    }
  })
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => teclado.current(e)
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [])

  const error = elegir.error instanceof ErrorDeApi ? elegir.error : null

  return (
    <Box sx={{ minHeight: '100dvh', p: { xs: 4, sm: 8 } }}>
      <Logo alto={32} />

      <Box component="main" sx={{ maxWidth: 520, mx: 'auto', mt: { xs: 6, sm: 16 }, p: { xs: 5, md: 8 }, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 }}>
        <Typography variant="h1" component="h1" sx={{ mb: 2 }}>
          Elegir privada
        </Typography>
        <Typography sx={{ color: 'text.secondary', mb: 4 }}>
          {empresa?.nombre} · entras como {usuario.nombre}. La última que usaste ya viene seleccionada.
        </Typography>

        <Box role="radiogroup" aria-label="Privadas" sx={{ display: 'grid', gap: 2 }}>
          {privadas.map((p, i) => {
            const activa = i === indice
            return (
              <Box
                key={p.id}
                ref={(el: HTMLDivElement | null) => void (opciones.current[i] = el)}
                role="radio"
                aria-checked={activa}
                tabIndex={activa ? 0 : -1}
                onClick={() => setIndice(i)}
                onDoubleClick={entrar}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 3,
                  p: 3,
                  minHeight: 56,
                  cursor: 'pointer',
                  borderRadius: 1.5,
                  border: activa ? 2 : 1,
                  borderColor: activa ? 'primary.main' : 'hairline',
                  bgcolor: activa ? 'rgba(56, 88, 144, 0.08)' : 'background.paper',
                  m: activa ? 0 : '1px',
                }}
              >
                <Box>
                  <Typography>{p.nombre}</Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    {p.id === ultima ? 'Última que usaste · ' : ''}
                    {ROL_ETIQUETA[usuario.rol]}
                  </Typography>
                </Box>
                <Tecla>{activa ? 'Enter' : String(i + 1)}</Tecla>
              </Box>
            )
          })}
        </Box>

        {error && (
          <Typography role="alert" color="error" sx={{ mt: 3 }}>
            {error.message}
          </Typography>
        )}

        <Button variant="contained" fullWidth onClick={entrar} disabled={elegir.isPending} sx={{ mt: 4, gap: 2 }}>
          {elegir.isPending ? (
            <CircularProgress size={18} color="inherit" aria-label="Entrando" />
          ) : (
            `Entrar a ${elegida?.nombre ?? ''}`
          )}
          <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
        </Button>
        <Button variant="text" onClick={() => otroUsuario.mutate()} sx={{ mt: 2, px: 0 }}>
          Usar otro usuario
        </Button>
      </Box>

      <Typography variant="body2" sx={{ color: 'text.secondary', maxWidth: 520, mx: 'auto', mt: 5 }}>
        Flechas o el número eligen. Enter entra. Esc regresa a Entrar.
      </Typography>
    </Box>
  )
}

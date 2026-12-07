import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Navigate, useNavigate } from 'react-router-dom'
import { ErrorDeApi } from '../api/errores'
import { Campo } from '../componentes/Campo'
import { Tecla } from '../componentes/Tecla'
import { colores } from '../tema/tokens'
import { claveSesion, entrar, useSesion } from '../sesion/sesion'

interface Datos {
  usuario: string
  contrasena: string
}

// FX-27 paso 1 y captura 01. La marca grande de InnovAccess vive solo aquí.
export function Entrar() {
  const sesion = useSesion()
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const { register, handleSubmit } = useForm<Datos>({ defaultValues: { usuario: '', contrasena: '' } })

  const entrando = useMutation({
    mutationFn: (d: Datos) => entrar(d.usuario.trim(), d.contrasena),
    onSuccess: (vista) => {
      clientes.setQueryData(claveSesion, vista)
      navegar('/', { replace: true })
    },
  })

  if (sesion.data) return <Navigate to="/" replace />

  const error = entrando.error instanceof ErrorDeApi ? entrando.error : null

  return (
    <Box sx={{ display: 'flex', minHeight: '100dvh' }}>
      <Box
        sx={{
          display: { xs: 'none', md: 'flex' },
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: 520,
          flexShrink: 0,
          p: 12,
          bgcolor: 'rail.main',
          color: 'rail.text',
        }}
      >
        <Typography component="p" sx={{ fontSize: 36, lineHeight: 1.1, fontWeight: 400 }}>
          InnovAccess
        </Typography>
        <Typography component="p" sx={{ fontSize: 22, lineHeight: 1.35, maxWidth: 360 }}>
          Caja, TAGs y vigencia de accesos para privadas.
        </Typography>
        <Typography variant="body2" sx={{ color: colores.railTextMuted }}>
          MEJ Software
        </Typography>
      </Box>

      <Box component="main" sx={{ flex: 1, display: 'grid', placeItems: 'center', p: { xs: 4, sm: 6 } }}>
        <Box
          component="form"
          onSubmit={handleSubmit((d) => entrando.mutate(d))}
          noValidate
          sx={{ width: '100%', maxWidth: 400, p: { xs: 5, md: 8 }, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 }}
        >
          <Typography variant="h1" component="h1" sx={{ mb: 2 }}>
            Entrar
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 5 }}>
            Usa tu usuario de InnovAccess. Si tienes varias privadas, la eliges en el siguiente paso.
          </Typography>

          <Box sx={{ display: 'grid', gap: 4 }}>
            <Campo etiqueta="Usuario" autoFocus autoComplete="username" spellCheck={false} {...register('usuario', { required: true })} />
            <Campo
              etiqueta="Contraseña"
              type="password"
              autoComplete="current-password"
              {...register('contrasena', { required: true })}
            />
          </Box>

          {error && (
            <Typography role="alert" color="error" sx={{ mt: 3 }}>
              {error.message}
            </Typography>
          )}

          <Button
            type="submit"
            variant="contained"
            fullWidth
            disabled={entrando.isPending}
            sx={{ mt: 5, gap: 2 }}
          >
            {entrando.isPending ? <CircularProgress size={18} color="inherit" aria-label="Entrando" /> : 'Entrar'}
            <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
          </Button>

          <Typography variant="body2" color="text.secondary" sx={{ mt: 4 }}>
            ¿Olvidaste tu contraseña? Pídela a tu administrador.
          </Typography>
        </Box>
      </Box>
    </Box>
  )
}

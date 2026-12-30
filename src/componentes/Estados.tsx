import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import { useEffect, useState, type ReactNode } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { ErrorDeApi } from '../api/errores'
import { colores } from '../tema/tokens'
import { ROL_ETIQUETA, type Rol } from '../sesion/sesion'

// Estados comunes a toda pantalla (DESIGN, captura 08): vacío, cargando, error, sin permiso.

function Tarjeta({ etiqueta, color, children }: { etiqueta: string; color?: string; children: ReactNode }) {
  return (
    <Box
      sx={{
        maxWidth: 480,
        p: 5,
        bgcolor: 'background.paper',
        border: 1,
        borderColor: color ?? 'hairline',
        borderRadius: 1.5,
      }}
    >
      <Typography variant="subtitle2" sx={{ color: color ?? 'primary.main', mb: 2 }}>
        {etiqueta}
      </Typography>
      {children}
    </Box>
  )
}

/** Esqueleto: solo aparece si la carga tarda más de 300 ms, para que no parpadee. */
export function Cargando({ filas = 3 }: { filas?: number }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 300)
    return () => clearTimeout(t)
  }, [])
  if (!visible) return null
  return (
    <Box role="status" aria-label="Cargando" sx={{ p: 6 }}>
      {Array.from({ length: filas }, (_, i) => (
        <Skeleton key={i} variant="rounded" height={20} sx={{ mb: 3, bgcolor: colores.skeleton, width: `${100 - i * 8}%` }} animation={false} />
      ))}
    </Box>
  )
}

export function ErrorConReintento({ error, onReintentar }: { error: unknown; onReintentar: () => void }) {
  const mensaje = error instanceof ErrorDeApi ? error.message : 'Algo salió mal. Reintenta.'
  return (
    <Tarjeta etiqueta="Error" color="error.main">
      <Typography role="alert" gutterBottom>
        {mensaje}
      </Typography>
      <Button variant="contained" onClick={onReintentar} sx={{ mt: 2 }}>
        Reintentar
      </Button>
    </Tarjeta>
  )
}

/** La privada no tiene tarifa: la caja no puede cobrar hasta que el administrador capture los precios. */
export function SinPrecios() {
  return (
    <Tarjeta etiqueta="Sin precios">
      <Typography role="alert" gutterBottom>
        Falta configurar los precios de esta privada; pide al administrador que los capture.
      </Typography>
      <Button variant="outlined" component={EnlaceRuta} to="/" sx={{ mt: 2 }}>
        Volver a la caja
      </Button>
    </Tarjeta>
  )
}

/** Sin permiso: se llega solo por enlace directo, porque el riel no muestra lo que el rol no usa. */
export function SinPermiso({ pantalla, rol, quien }: { pantalla: string; rol: Rol; quien?: string }) {
  return (
    <Tarjeta etiqueta="Sin permiso">
      <Typography variant="h1" component="h2" sx={{ mb: 2 }}>
        {pantalla}
        {quien ? ` es ${quien}` : ''}
      </Typography>
      <Typography sx={{ color: 'text.secondary' }} gutterBottom>
        Tu rol ({ROL_ETIQUETA[rol]}) no puede ver esta pantalla. Pide el acceso a un administrador.
      </Typography>
      <Button variant="outlined" component={EnlaceRuta} to="/" sx={{ mt: 2 }}>
        Volver a la caja
      </Button>
    </Tarjeta>
  )
}

export function SinPrivadas({ onSalir }: { onSalir: () => void }) {
  return (
    <Tarjeta etiqueta="Sin privadas">
      <Typography variant="h1" component="h1" sx={{ mb: 2 }}>
        No tienes privadas asignadas
      </Typography>
      <Typography sx={{ color: 'text.secondary' }} gutterBottom>
        Pídeselo al administrador.
      </Typography>
      <Button variant="outlined" onClick={onSalir} sx={{ mt: 2 }}>
        Salir
      </Button>
    </Tarjeta>
  )
}

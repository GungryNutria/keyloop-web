import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import LogoutIcon from '@mui/icons-material/Logout'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ErrorDeApi } from '../api/errores'
import { useAviso } from '../componentes/Avisos'
import { Campo } from '../componentes/Campo'
import { FaltaDato } from '../componentes/FaltaDato'
import { AvisosDelResidente } from './AvisosDelResidente'
import { acceso, claves, consultas, olvidarCelular, sesionCerrada, useYo } from './api'
import { RUTA_BASE } from './Shell'
import { Dato, Datos, Encabezado, ErrorDeBloque, Esqueleto, Hueso, Mono, Tarjeta, textoSutil } from './piezas'
import { formatoCelular } from './textos'

// Perfil (maquetas 17 a 19). El celular es la identidad: se ve, pero no se edita (H4). Solo se completa lo que falta (tenencia).
// md: 2 columnas (datos 1.4 : cuenta 1).

const TENENCIA = { propietario: 'Propietario', inquilino: 'Inquilino' } as const

export function usePerfil() {
  return useQuery({ queryKey: claves.perfil, queryFn: consultas.perfil })
}

/** Cierra la sesión del residente y borra solo sus datos en memoria (las consultas del panel no se tocan). */
export function useSalir() {
  const clientes = useQueryClient()
  const navegar = useNavigate()
  return () => {
    sesionCerrada()
    clientes.removeQueries({ queryKey: claves.todo })
    clientes.setQueryData(claves.yo, null)
    navegar(`${RUTA_BASE}/entrar`, { replace: true })
  }
}

function Accion({ children, onClick, to, icono, peligro }: { children: ReactNode; onClick?: () => void; to?: string; icono?: ReactNode; peligro?: boolean }) {
  const sx = {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', minHeight: 48, px: 4, borderRadius: 0, fontSize: 15,
    fontWeight: peligro ? 600 : 400, color: peligro ? 'error.main' : 'text.primary', textAlign: 'left',
  } as const
  return (
    <Box component="li" sx={{ borderBottom: 1, borderColor: 'hairline', '&:last-of-type': { borderBottom: 0 } }}>
      {to ? <Button component={Link} to={to} sx={sx} endIcon={icono}>{children}</Button> : <Button onClick={onClick} sx={sx} endIcon={icono}>{children}</Button>}
    </Box>
  )
}

export function Perfil() {
  const perfil = usePerfil()
  const yo = useYo().data
  const salir = useSalir()
  const [eliminando, setEliminando] = useState(false)
  const saliendo = useMutation({ mutationFn: acceso.salir, onSettled: salir })
  const variasFichas = (yo?.titulares.length ?? 0) > 1

  const datos = perfil.isPending ? (
    <Esqueleto><Tarjeta><Box sx={{ p: 4, display: 'grid', gap: 3 }}><Hueso ancho="60%" /><Hueso ancho="70%" /><Hueso ancho="50%" /></Box></Tarjeta></Esqueleto>
  ) : perfil.isError ? (
    <ErrorDeBloque error={perfil.error} texto="No pudimos cargar tus datos. Reintenta." onReintentar={() => void perfil.refetch()} />
  ) : (
    <Tarjeta titulo="Tus datos">
      <Datos>
        <Dato etiqueta="Nombre">{perfil.data.nombre}</Dato>
        <Dato etiqueta="Celular">
          {perfil.data.celular ? <Mono>{formatoCelular(perfil.data.celular)}</Mono> : '—'}
          <Box sx={textoSutil}>Para cambiarlo, acércate a la caja.</Box>
        </Dato>
        <Dato etiqueta="Unidad">{perfil.data.unidad ?? '—'}</Dato>
        <Dato etiqueta="Tenencia">
          {perfil.data.tenencia ? TENENCIA[perfil.data.tenencia] : (
            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <FaltaDato />
              <Button variant="outlined" component={Link} to={`${RUTA_BASE}/perfil/tenencia`} sx={{ minHeight: 36 }}>Completar</Button>
            </Box>
          )}
        </Dato>
        <Dato etiqueta="Privada">
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {perfil.data.privada.nombre}
            {variasFichas && <Button variant="outlined" component={Link} to={`${RUTA_BASE}/elegir`} sx={{ minHeight: 36 }}>Cambiar</Button>}
          </Box>
        </Dato>
      </Datos>
    </Tarjeta>
  )

  const cuenta = (
    <Tarjeta titulo="Tu cuenta">
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        <Accion to={`${RUTA_BASE}/recuperar`} icono={<ChevronRightIcon />}>Cambiar contraseña</Accion>
        <Accion onClick={() => saliendo.mutate()} icono={<LogoutIcon />}>Salir</Accion>
        <Accion onClick={() => setEliminando(true)} peligro>Eliminar mi cuenta</Accion>
      </Box>
    </Tarjeta>
  )

  return (
    <>
      <Encabezado titulo="Perfil" />
      <Box sx={{ display: 'grid', gap: { xs: 3, sm: 4 }, gridTemplateColumns: { xs: '1fr', md: 'minmax(0,1.4fr) minmax(0,1fr)' }, alignItems: 'start' }}>
        {/* Spec 021 (D-7): «Avisos» va entre Tus datos y Tu cuenta; en md, debajo de Tus datos. */}
        <Box sx={{ display: 'grid', gap: { xs: 3, sm: 4 }, minWidth: 0 }}>
          {datos}
          <AvisosDelResidente />
        </Box>
        {cuenta}
      </Box>
      {eliminando && <DialogoEliminar onCerrar={() => setEliminando(false)} alEliminar={() => { olvidarCelular(); salir() }} />}
    </>
  )
}

export function DialogoEliminar({ onCerrar, alEliminar }: { onCerrar: () => void; alEliminar: () => void }) {
  const id = useId()
  const [contrasena, setContrasena] = useState('')
  const eliminar = useMutation({ mutationFn: () => acceso.eliminarCuenta(contrasena), onSuccess: alEliminar })
  const error = eliminar.error instanceof ErrorDeApi ? eliminar.error.message : eliminar.isError ? 'Algo salió mal. Reintenta.' : undefined
  return (
    <Dialog open onClose={onCerrar} aria-labelledby={id} slotProps={{ paper: { sx: { maxWidth: { sm: 444 } } } }}>
      <Box component="form" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); if (contrasena) eliminar.mutate() }}>
        <DialogTitle id={id}>Eliminar mi cuenta</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 3 }}>
          <Box component="p" sx={{ m: 0 }}>Se borra tu acceso al portal: tu celular deja de entrar aquí y tu contraseña se elimina.</Box>
          <Box sx={{ bgcolor: 'paper', borderRadius: 1.5, p: 3, fontSize: 14 }}>
            <Box component="strong" sx={{ display: 'block' }}>Tus TAGs y tus datos siguen en la caja y no se borran.</Box>
            Para volver a entrar, activa tu cuenta otra vez con un código por WhatsApp.
          </Box>
          <Campo
            etiqueta="Para confirmar, escribe tu contraseña"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={contrasena}
            onChange={(e) => setContrasena(e.target.value)}
            error={Boolean(error)}
            helperText={error}
          />
        </DialogContent>
        <DialogActions sx={{ px: 6, pb: 4 }}>
          <Button variant="outlined" onClick={onCerrar}>Cancelar</Button>
          <Button type="submit" variant="contained" color="error" loading={eliminar.isPending} disabled={!contrasena}>Eliminar cuenta</Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}

/** Completar la tenencia (maqueta 18): solo si falta; ya guardada se cambia en la caja. */
export function Tenencia() {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const avisar = useAviso()
  const id = useId()
  const [valor, setValor] = useState<keyof typeof TENENCIA | ''>('')
  const guardar = useMutation({
    mutationFn: () => consultas.completar(valor),
    onSuccess: (p) => {
      clientes.setQueryData(claves.perfil, p)
      void clientes.invalidateQueries({ queryKey: claves.inicio })
      avisar('Tenencia guardada')
      navegar(`${RUTA_BASE}/perfil`)
    },
  })
  return (
    <Box sx={{ width: { sm: 560 }, maxWidth: '100%', mx: 'auto', mt: { md: 6 }, display: 'grid', gap: 3 }}>
      <Button component={Link} to={`${RUTA_BASE}/perfil`} startIcon={<ArrowBackIcon />} sx={{ justifySelf: 'start', px: 0, minHeight: 44 }}>Perfil</Button>
      <Box id={id}><Encabezado titulo="Tenencia" apoyo="Elige una opción. Ya guardada, solo se cambia en la caja." /></Box>
      <Box component="form" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); if (valor) guardar.mutate() }} sx={{ display: 'grid', gap: 3 }}>
        <RadioGroup aria-labelledby={id} value={valor} onChange={(e) => setValor(e.target.value as keyof typeof TENENCIA)} sx={{ display: 'grid', gap: 2 }}>
          {(Object.keys(TENENCIA) as (keyof typeof TENENCIA)[]).map((k) => (
            <FormControlLabel
              key={k}
              value={k}
              control={<Radio />}
              label={TENENCIA[k]}
              sx={{ m: 0, minHeight: 48, border: valor === k ? 2 : 1, borderColor: valor === k ? 'primary.main' : 'hairline', borderRadius: 1.5, bgcolor: 'background.paper', pr: 3, '& .MuiFormControlLabel-label': { fontWeight: 600 } }}
            />
          ))}
        </RadioGroup>
        {guardar.isError && <Box role="alert" sx={{ color: 'error.main' }}>{guardar.error instanceof ErrorDeApi ? guardar.error.message : 'Algo salió mal. Reintenta.'}</Box>}
        <Box sx={{ display: 'flex', justifyContent: { xs: 'stretch', sm: 'flex-end' } }}>
          <Button type="submit" variant="contained" size="large" disabled={!valor} loading={guardar.isPending} sx={{ minHeight: 48, width: { xs: '100%', sm: 'auto' }, px: 6 }}>Guardar</Button>
        </Box>
      </Box>
    </Box>
  )
}

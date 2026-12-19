import Box from '@mui/material/Box'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { Navigate, Outlet, useNavigate, type RouteObject } from 'react-router-dom'
import { Cargando } from '../componentes/Estados'
import { claves, ELEGIR_TITULAR, eventosResidente, haySesionAbierta, SESION_VENCIDA, useYo, type Yo } from './api'
import { ElegirTitular } from './ElegirTitular'
import { EntrarResidente } from './entrada/Entrar'
import { DetalleTag } from './inicio/DetalleTag'
import { Inicio } from './inicio/Inicio'
import { Perfil, Tenencia } from './Perfil'
import { ErrorDeBloque } from './piezas'
import { RUTA_BASE, ShellResidente } from './Shell'
import { Tickets } from './Tickets'
import { Vehiculos } from './Vehiculos'

// Portal del residente (spec 020, F1) bajo /residente, en la misma SPA que el panel del personal: nginx ya sirve index.html para
// cualquier ruta y /api va al mismo origen. No pasa por la Raiz ni por la sesión del panel: tiene su cliente, su cookie y sus eventos.

const ENTRAR = `${RUTA_BASE}/entrar`

/** Escucha los avisos de sesión del cliente del residente: vencida (401) → "Tu sesión venció"; falta titular (409) → elegir. */
function RaizResidente() {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  useEffect(() => {
    const vencida = () => {
      clientes.removeQueries({ queryKey: claves.todo })
      clientes.setQueryData(claves.yo, null)
      navegar(ENTRAR, { replace: true, state: { vencida: haySesionAbierta() } })
    }
    const elegir = () => {
      void clientes.invalidateQueries({ queryKey: claves.yo })
      navegar(`${RUTA_BASE}/elegir`, { replace: true })
    }
    eventosResidente.addEventListener(SESION_VENCIDA, vencida)
    eventosResidente.addEventListener(ELEGIR_TITULAR, elegir)
    return () => {
      eventosResidente.removeEventListener(SESION_VENCIDA, vencida)
      eventosResidente.removeEventListener(ELEGIR_TITULAR, elegir)
    }
  }, [clientes, navegar])
  return <Outlet />
}

/** Sin sesión va a Entrar (con "Tu sesión venció" si había una abierta); sin titular elegido, a Elegir. */
function ConSesion({ requiereTitular, children }: { requiereTitular: boolean; children: (yo: Yo) => ReactNode }) {
  const yo = useYo()
  if (yo.isPending) return <Cargando />
  if (yo.isError) {
    return (
      <Box sx={{ p: 4, maxWidth: 480, mx: 'auto', mt: 8 }}>
        <ErrorDeBloque error={yo.error} texto="No pudimos abrir tu cuenta. Reintenta." onReintentar={() => void yo.refetch()} />
      </Box>
    )
  }
  if (!yo.data) return <SinSesion />
  if (requiereTitular && !yo.data.titularActivoId) return <Navigate to={`${RUTA_BASE}/elegir`} replace />
  return children(yo.data)
}

/** Si había una sesión abierta en este navegador (no salió), venció. */
function SinSesion() {
  return <Navigate to={ENTRAR} replace state={{ vencida: haySesionAbierta() }} />
}

/** Entrar con una sesión viva lleva a Inicio (o a Elegir): no se muestra el formulario ni se baja la marca de sesión abierta. */
function Entrada() {
  const yo = useYo()
  if (yo.isPending) return <Cargando />
  if (yo.data) return <Navigate to={yo.data.titularActivoId ? RUTA_BASE : `${RUTA_BASE}/elegir`} replace />
  return <EntrarResidente />
}

/** "Cambiar contraseña" del Perfil: el flujo de recuperar con el celular de la sesión. */
function Recuperar() {
  return <ConSesion requiereTitular={false}>{(yo) => <EntrarResidente modo="recuperar" celularInicial={yo.celular} />}</ConSesion>
}

export const rutasResidente: RouteObject = {
  path: RUTA_BASE,
  element: <RaizResidente />,
  children: [
    { path: 'entrar', element: <Entrada /> },
    { path: 'recuperar', element: <Recuperar /> },
    { path: 'elegir', element: <ConSesion requiereTitular={false}>{(yo) => <ElegirTitular yo={yo} />}</ConSesion> },
    {
      element: <ConSesion requiereTitular>{(yo) => <ShellResidente yo={yo} />}</ConSesion>,
      children: [
        { index: true, element: <Inicio /> },
        { path: 'tags/:id', element: <DetalleTag /> },
        { path: 'tickets', element: <Tickets /> },
        { path: 'vehiculos', element: <Vehiculos /> },
        { path: 'perfil', element: <Perfil /> },
        { path: 'perfil/tenencia', element: <Tenencia /> },
        { path: '*', element: <Navigate to={RUTA_BASE} replace /> },
      ],
    },
  ],
}

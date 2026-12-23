import Box from '@mui/material/Box'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { Navigate, Outlet, useNavigate, type RouteObject } from 'react-router-dom'
import { Cargando } from '../componentes/Estados'
import { ACEPTAR_AVISO, ACEPTAR_TERMINOS, claves, ELEGIR_TITULAR, eventosResidente, haySesionAbierta, SESION_VENCIDA, useYo, type Yo } from './api'
import { AceptarAviso } from './aviso-privacidad/AceptarAviso'
import { PaginaAvisoPrivacidad } from './aviso-privacidad/PaginaAvisoPrivacidad'
import { CambiarContrasena } from './CambiarContrasena'
import { ElegirTitular } from './ElegirTitular'
import { EntrarResidente } from './entrada/Entrar'
import { DetalleTag } from './inicio/DetalleTag'
import { Inicio } from './inicio/Inicio'
import { Pagar } from './pagos/Pagar'
import { RegresoDelPago } from './pagos/Regreso'
import { Perfil, Tenencia } from './Perfil'
import { ErrorDeBloque } from './piezas'
import { destinoDe, faltanDocumentos, RUTA_ACEPTAR_AVISO, RUTA_BASE, ShellResidente } from './Shell'
import { AceptarDocumentos } from './terminos/AceptarDocumentos'
import { PaginaTerminos } from './terminos/PaginaTerminos'
import { Tickets } from './Tickets'
import { Vehiculos } from './Vehiculos'

// Portal del residente (spec 020, F1) bajo /residente, en la misma SPA que el panel del personal: nginx ya sirve index.html para
// cualquier ruta y /api va al mismo origen. No pasa por la Raiz ni por la sesión del panel: tiene su cliente, su cookie y sus eventos.

const ENTRAR = `${RUTA_BASE}/entrar`

/**
 * Escucha los avisos de sesión del cliente del residente: vencida (401) → "Tu sesión venció"; falta titular (409) → elegir; falta
 * aceptar el aviso de privacidad (409, spec 023) o los términos y condiciones (409, spec 025) → re-aceptación.
 */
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
    // El `yo` en memoria todavía dice aceptado: se baja ya, para que la re-aceptación no rebote antes de releerlo.
    const aRelaceptar = (doc: 'avisoPrivacidad' | 'terminos') => () => {
      clientes.setQueryData<Yo | null>(claves.yo, (yo) => (yo ? { ...yo, [doc]: { ...yo[doc], aceptado: false } } : yo))
      void clientes.invalidateQueries({ queryKey: claves.yo })
      navegar(RUTA_ACEPTAR_AVISO, { replace: true })
    }
    const aceptarAviso = aRelaceptar('avisoPrivacidad')
    const aceptarTerminos = aRelaceptar('terminos')
    eventosResidente.addEventListener(SESION_VENCIDA, vencida)
    eventosResidente.addEventListener(ELEGIR_TITULAR, elegir)
    eventosResidente.addEventListener(ACEPTAR_AVISO, aceptarAviso)
    eventosResidente.addEventListener(ACEPTAR_TERMINOS, aceptarTerminos)
    return () => {
      eventosResidente.removeEventListener(ACEPTAR_TERMINOS, aceptarTerminos)
      eventosResidente.removeEventListener(SESION_VENCIDA, vencida)
      eventosResidente.removeEventListener(ELEGIR_TITULAR, elegir)
      eventosResidente.removeEventListener(ACEPTAR_AVISO, aceptarAviso)
    }
  }, [clientes, navegar])
  return <Outlet />
}

/**
 * Sin sesión va a Entrar (con "Tu sesión venció" si había una abierta); sin el aviso de privacidad vigente aceptado, a aceptarlo (spec
 * 023, antes que el titular, como la API); sin titular elegido, a Elegir.
 */
function ConSesion({ requiereTitular, requiereAviso = true, children }: { requiereTitular: boolean; requiereAviso?: boolean; children: (yo: Yo) => ReactNode }) {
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
  if (requiereAviso && faltanDocumentos(yo.data)) return <Navigate to={RUTA_ACEPTAR_AVISO} replace />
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
  if (yo.data) return <Navigate to={destinoDe(yo.data)} replace />
  return <EntrarResidente />
}

export const rutasResidente: RouteObject = {
  path: RUTA_BASE,
  element: <RaizResidente />,
  children: [
    { path: 'entrar', element: <Entrada /> },
    // Spec 023: el aviso es público (sin sesión ni llamadas a la API); su re-aceptación no exige el aviso ni el titular.
    { path: 'aviso-privacidad', element: <PaginaAvisoPrivacidad /> },
    // Spec 025: los términos y condiciones del portal, públicos como el aviso (texto PROVISIONAL, «Borrador»).
    { path: 'terminos', element: <PaginaTerminos /> },
    // La re-aceptación (spec 023; spec 025: si faltan los términos, una sola pantalla con los documentos que cambiaron, frame 16).
    {
      path: 'aviso-privacidad/aceptar',
      element: <ConSesion requiereTitular={false} requiereAviso={false}>{(yo) => (yo.terminos.aceptado ? <AceptarAviso yo={yo} /> : <AceptarDocumentos yo={yo} />)}</ConSesion>,
    },
    // Spec 031: con sesión, la contraseña se cambia en el Perfil con la actual; se conserva la ruta por las ligas guardadas.
    { path: 'recuperar', element: <ConSesion requiereTitular={false}>{() => <Navigate to={`${RUTA_BASE}/perfil/contrasena`} replace />}</ConSesion> },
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
        { path: 'perfil/contrasena', element: <CambiarContrasena /> },
        // Spec 020 F2: Pagar y el regreso de Openpay (`redirect_url`). Una sesión vencida al volver pasa por Entrar y no regresa aquí.
        { path: 'pagar', element: <Pagar /> },
        { path: 'pagos/:id', element: <RegresoDelPago /> },
        { path: '*', element: <Navigate to={RUTA_BASE} replace /> },
      ],
    },
  ],
}

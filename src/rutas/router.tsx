import Box from '@mui/material/Box'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, Outlet, useNavigate } from 'react-router-dom'
import { ELEGIR_PRIVADA, eventosApi, NO_AUTENTICADO } from '../api/cliente'
import { Cargando, ErrorConReintento, SinPrivadas } from '../componentes/Estados'
import { SoloEscritorio } from '../componentes/SoloEscritorio'
import { borrarAltaEnCurso } from '../lib/altaEnCurso'
import { claveSesion, salir, useSesion, type SesionVista } from '../sesion/sesion'
import { Caja } from './Caja'
import { ElegirPrivada } from './ElegirPrivada'
import { Entrar } from './Entrar'
import { ListaDeAvisos } from './avisos-equipo/ListaDeAvisos'
import { NuevoAviso } from './avisos-equipo/NuevoAviso'
import { Configuracion } from './configuracion/Configuracion'
import { Carga } from './carga/Carga'
import { ContarLaCaja } from './corte/ContarLaCaja'
import { Corte } from './corte/Corte'
import { ReporteCierre } from './corte/reporte/ReporteCierre'
import { Inicio } from './inicio/Inicio'
import { AgregarTags } from './inventario/AgregarTags'
import { Inventario } from './inventario/Inventario'
import { TagDeInventario } from './inventario/TagDeInventario'
import { PagosEnLinea } from './pagos/PagosEnLinea'
import { Seccion } from './Seccion'
import { Solicitudes } from './solicitudes/Solicitudes'
import { ReporteDePeriodo } from './reportes/periodo/ReporteDePeriodo'
import { Proyeccion } from './reportes/Proyeccion'
import { InicioReportes, ReporteMudado, Reportes } from './reportes/Reportes'
import { SinTelefono } from './reportes/SinTelefono'
import { Tickets } from './Tickets'
import { Alta, AgregarTag } from './alta/Alta'
import { Documentos } from './documentos/Documentos'
import { Cobro } from './titular/Cobro'
import { Confirmacion } from './titular/Confirmacion'
import { FichaTitular } from './titular/Ficha'
import { FichaUnidad } from './titular/Unidad'
import { Shell } from './shell/Shell'
import { rutasResidente } from '../residente/rutas'

// Escucha lo que cualquier llamada a la API dispare: la sesión venció (401) o falta elegir privada (409).
function Raiz() {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  useEffect(() => {
    const vencida = () => {
      borrarAltaEnCurso()
      clientes.clear()
      clientes.setQueryData(claveSesion, null)
      navegar('/entrar', { replace: true })
    }
    const elegir = () => {
      void clientes.invalidateQueries({ queryKey: claveSesion })
      navegar('/privada', { replace: true })
    }
    eventosApi.addEventListener(NO_AUTENTICADO, vencida)
    eventosApi.addEventListener(ELEGIR_PRIVADA, elegir)
    return () => {
      eventosApi.removeEventListener(NO_AUTENTICADO, vencida)
      eventosApi.removeEventListener(ELEGIR_PRIVADA, elegir)
    }
  }, [clientes, navegar])
  return <Outlet />
}

function Centrado({ children }: { children: ReactNode }) {
  return (
    <Box component="main" sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: { xs: 4, sm: 6 } }}>
      {children}
    </Box>
  )
}

// Reparte la sesión a las pantallas que la necesitan y decide a dónde va cada quien (FX-27).
function ConSesion({ requierePrivada, children }: { requierePrivada: boolean; children: (s: SesionVista) => ReactNode }) {
  const sesion = useSesion()
  const clientes = useQueryClient()
  const navegar = useNavigate()

  if (sesion.isPending) return <Cargando />
  if (sesion.isError) return <Centrado><ErrorConReintento error={sesion.error} onReintentar={() => void sesion.refetch()} /></Centrado>
  const vista = sesion.data
  if (!vista) return <Navigate to="/entrar" replace />

  if (requierePrivada) {
    if (vista.privadas.length === 0) {
      return (
        <Centrado>
          <SinPrivadas
            onSalir={() =>
              void salir().finally(() => {
                clientes.clear()
                clientes.setQueryData(claveSesion, null)
                navegar('/entrar', { replace: true })
              })
            }
          />
        </Centrado>
      )
    }
    if (vista.requiereElegirPrivada || !vista.privadaActiva) return <Navigate to="/privada" replace />
  }
  return children(vista)
}

function Pantalla({ id, pantalla }: { id: string; pantalla?: (s: SesionVista) => ReactNode }) {
  return <ConSesion requierePrivada={false}>{(s) => <Seccion id={id} sesion={s}>{pantalla?.(s)}</Seccion>}</ConSesion>
}

export const router = createBrowserRouter([
  // Portal del residente (spec 020): rama aparte, con su propia sesión; nunca pasa por la Raiz del panel.
  rutasResidente,
  {
    element: <Raiz />,
    children: [
      { path: '/entrar', element: <Entrar /> },
      {
        path: '/privada',
        element: (
          <ConSesion requierePrivada={false}>
            {(s) => (s.privadas.length > 1 ? <ElegirPrivada sesion={s} /> : <Navigate to="/" replace />)}
          </ConSesion>
        ),
      },
      {
        element: <ConSesion requierePrivada>{(s) => <Shell sesion={s} />}</ConSesion>,
        children: [
          { index: true, element: <ConSesion requierePrivada>{(s) => <Caja sesion={s} />}</ConSesion> },
          { path: 'inicio', element: <Pantalla id="inicio" pantalla={(s) => <Inicio sesion={s} />} /> },
          { path: 'avisos-equipo', element: <Pantalla id="inicio" pantalla={(s) => <ListaDeAvisos sesion={s} />} /> },
          { path: 'avisos-equipo/nuevo', element: <Pantalla id="inicio" pantalla={(s) => <NuevoAviso sesion={s} />} /> },
          { path: 'alta', element: <Alta /> },
          { path: 'alta/cobrar', element: <Cobro /> },
          { path: 'titular/:id/agregar-tag', element: <AgregarTag /> },
          { path: 'titular/:id', element: <FichaTitular /> },
          { path: 'titular/:id/cobrar', element: <Cobro /> },
          { path: 'titular/:id/documentos', element: <Documentos /> },
          { path: 'ticket/:id', element: <Confirmacion /> },
          { path: 'unidad/:id', element: <FichaUnidad /> },
          { path: 'solicitudes', element: <Pantalla id="solicitudes" pantalla={(s) => <Solicitudes sesion={s} />} /> },
          { path: 'corte', element: <Pantalla id="corte" pantalla={(s) => <Corte sesion={s} />} /> },
          { path: 'corte/contar', element: <Pantalla id="corte" pantalla={(s) => <ContarLaCaja sesion={s} />} /> },
          { path: 'corte/reporte', element: <ReporteMudado /> },
          { path: 'pagos-en-linea', element: <Pantalla id="pagos-en-linea" pantalla={(s) => <PagosEnLinea sesion={s} />} /> },
          { path: 'carga', element: <Pantalla id="carga" pantalla={(s) => <SoloEscritorio minimo={600} pantalla="La carga al panel"><Carga sesion={s} /></SoloEscritorio>} /> },
          { path: 'inventario', element: <Pantalla id="inventario" pantalla={() => <Inventario />} /> },
          { path: 'inventario/agregar', element: <Pantalla id="inventario" pantalla={() => <AgregarTags />} /> },
          { path: 'inventario/:numero', element: <Pantalla id="inventario" pantalla={() => <TagDeInventario />} /> },
          { path: 'reportes', element: <Pantalla id="reportes" pantalla={(s) => <InicioReportes sesion={s} />} /> },
          { path: 'reportes/dia', element: <Pantalla id="reportes" pantalla={(s) => <Reportes sesion={s} id="dia"><ReporteCierre sesion={s} /></Reportes>} /> },
          { path: 'reportes/mes', element: <Pantalla id="reportes" pantalla={(s) => <Reportes sesion={s} id="mes"><ReporteDePeriodo key="mes" sesion={s} tipo="mes" /></Reportes>} /> },
          { path: 'reportes/anio', element: <Pantalla id="reportes" pantalla={(s) => <Reportes sesion={s} id="anio"><ReporteDePeriodo key="anio" sesion={s} tipo="anio" /></Reportes>} /> },
          { path: 'reportes/proyeccion', element: <Pantalla id="reportes" pantalla={(s) => <Reportes sesion={s} id="proyeccion"><Proyeccion sesion={s} /></Reportes>} /> },
          { path: 'reportes/tickets', element: <Pantalla id="reportes" pantalla={(s) => <Reportes sesion={s} id="tickets"><Tickets sesion={s} /></Reportes>} /> },
          { path: 'reportes/sin-telefono', element: <Pantalla id="reportes" pantalla={(s) => <Reportes sesion={s} id="sin-telefono"><SinTelefono sesion={s} /></Reportes>} /> },
          { path: 'configuracion/:pestana?', element: <Pantalla id="configuracion" pantalla={(s) => <SoloEscritorio minimo={600} pantalla="La configuración"><Configuracion sesion={s} /></SoloEscritorio>} /> },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
])

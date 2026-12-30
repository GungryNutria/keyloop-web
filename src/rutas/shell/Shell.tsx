import Box from '@mui/material/Box'
import Drawer from '@mui/material/Drawer'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider, useAntesDeSalir } from '../../componentes/DatosSinGuardar'
import { atajoDe } from '../../lib/atajos'
import { useAltoBajo, useBajoMd } from '../../lib/medidas'
import { seccionesDe } from '../../sesion/navegacion'
import { useSesionDeOtraPestana } from '../../sesion/otraPestana'
import { claveSesion, salir, type SesionVista } from '../../sesion/sesion'
import { VentanaDeAvisos } from '../avisos-equipo/VentanaDeAvisos'
import { DialogoAtajos } from './DialogoAtajos'
import { DialogoContrasena } from './DialogoContrasena'
import { Encabezado, ID_CAJON } from './Encabezado'
import { ContenidoRiel, Riel } from './Riel'

interface ContextoShell {
  /** Pone el foco en la búsqueda (Ctrl K, /, o al volver a la caja). */
  enfocarBusqueda: () => void
  /** Una pantalla atiende un atajo suyo (F2, Alt A...) mientras está montada. Devuelve cómo soltarlo. */
  registrarAtajo: (id: string, accion: () => void) => () => void
  /**
   * Lo buscado que se ve en la lista de Caja (spec 056). Vive solo aquí, en memoria: al volver de una ficha sigue puesto y se va al recargar, al salir
   * o al cambiar de privada. Nunca va en la dirección ni en el historial.
   */
  enLista: string
  listar: (q: string) => void
}
const Shell_ = createContext<ContextoShell>({ enfocarBusqueda: () => undefined, registrarAtajo: () => () => undefined, enLista: '', listar: () => undefined })
export const useShell = () => useContext(Shell_)

/** Atiende `id` (ver lib/atajos.ts) mientras la pantalla esté montada. `accion` siempre es la última. */
export function useAtajo(id: string, accion: () => void) {
  const { registrarAtajo } = useShell()
  const ultima = useRef(accion)
  useEffect(() => {
    ultima.current = accion
  })
  useEffect(() => registrarAtajo(id, () => ultima.current()), [id, registrarAtajo])
}

// Navegación entre pantallas por atajo; los de una pantalla concreta (cobrar, alta, en espera) los
// registra esa pantalla cuando exista (T-24 en adelante).
const RUTA_DE_ATAJO: Record<string, string> = {
  solicitudes: '/solicitudes',
  corte: '/corte',
}

/** Caja e Inicio (spec 056): la búsqueda va abierta en celular y Ctrl K la enfoca ahí mismo. */
const conBusqueda = (pathname: string) => pathname === '/' || pathname === '/inicio'

function ShellInterno({ sesion }: { sesion: SesionVista }) {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const busqueda = useRef<HTMLInputElement>(null)
  const botonMenu = useRef<HTMLButtonElement>(null)
  const botonBuscar = useRef<HTMLButtonElement>(null)
  const bajoMd = useBajoMd()
  const altoBajo = useAltoBajo()
  const { pathname } = useLocation()
  const [cajonAbierto, setCajonAbierto] = useState(false)
  // Móvil: el campo de búsqueda va abierto en Caja y en Inicio, y se abre con un toque en el resto (UX-D7).
  const [buscando, setBuscando] = useState(conBusqueda(pathname))
  const [pedidoDeFoco, setPedidoDeFoco] = useState(0)
  // Al elegir una sección el foco lo pone la pantalla nueva: el cajón no se lo devuelve al botón de menú.
  const [alElegirEnCajon, setAlElegirEnCajon] = useState(false)
  const enfocarH1 = useRef(false) // solo se lee en un efecto, tras navegar
  const [rutaVista, setRutaVista] = useState(pathname)
  const [selectorAbierto, setSelectorAbierto] = useState(false)
  const [atajosAbierto, setAtajosAbierto] = useState(false)
  const [contrasenaAbierta, setContrasenaAbierta] = useState(false)
  const { rol } = sesion.usuario
  const visibles = useMemo(() => new Set(seccionesDe(rol).map((s) => s.ruta)), [rol])
  const variasPrivadas = sesion.privadas.length > 1

  const enfocarBusqueda = useCallback(() => {
    setBuscando(true)
    setPedidoDeFoco((n) => n + 1)
  }, [])
  // El campo puede no existir todavía (móvil con la búsqueda cerrada): se enfoca ya pintado.
  useEffect(() => {
    if (pedidoDeFoco > 0) busqueda.current?.focus()
  }, [pedidoDeFoco])
  const cerrarBusqueda = useCallback((abierta: boolean) => {
    setBuscando(abierta)
    if (abierta) setPedidoDeFoco((n) => n + 1)
    else setTimeout(() => botonBuscar.current?.focus(), 0)
  }, [])
  // Al cambiar de pantalla la búsqueda móvil se cierra, salvo en Caja y en Inicio, donde viene abierta.
  if (rutaVista !== pathname) {
    setRutaVista(pathname)
    setBuscando(conBusqueda(pathname))
  }
  // Elegir una sección desde el cajón deja el foco en el h1 de la pantalla nueva (en Caja, en la búsqueda).
  useEffect(() => {
    if (!enfocarH1.current) return
    enfocarH1.current = false
    if (pathname === '/') return
    let intentos = 0
    const poner = () => {
      const h1 = document.querySelector<HTMLElement>('main h1')
      if (h1) { h1.tabIndex = -1; h1.focus() }
      else if (++intentos < 20) requestAnimationFrame(poner)
    }
    requestAnimationFrame(poner)
  }, [pathname])
  const deLaPantalla = useRef(new Map<string, () => void>())
  const registrarAtajo = useCallback((id: string, accion: () => void) => {
    deLaPantalla.current.set(id, accion)
    return () => void deLaPantalla.current.delete(id)
  }, [])

  const antesDeSalir = useAntesDeSalir()
  const saliendo = useMutation({
    mutationFn: salir,
    onSettled: () => {
      clientes.clear()
      clientes.setQueryData(claveSesion, null)
      navegar('/entrar', { replace: true })
    },
  })

  useEffect(() => {
    function alTeclear(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat) return
      const id = atajoDe(e)
      if (!id) return
      // Con un diálogo abierto, el teclado es del diálogo.
      if (document.querySelector('[role="dialog"]')) return

      const propio = deLaPantalla.current.get(id)
      let hecho = true
      if (propio) propio()
      else if (id === 'buscar') {
        if (!visibles.has('/')) hecho = false
        else if (conBusqueda(window.location.pathname)) enfocarBusqueda() // la URL real, no la del último render
        else navegar('/') // la caja enfoca la búsqueda al montarse
      } else if (id === 'atajos') setAtajosAbierto(true)
      else if (id === 'privada') {
        if (variasPrivadas) setSelectorAbierto(true)
        else hecho = false
      } else if (id === 'alta' && visibles.has('/')) navegar('/alta')
      else if (RUTA_DE_ATAJO[id] && visibles.has(RUTA_DE_ATAJO[id])) navegar(RUTA_DE_ATAJO[id])
      else hecho = false

      // Se bloquea la acción del navegador (F-teclas, Alt + letra) solo si la atendimos.
      if (hecho) e.preventDefault()
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [enfocarBusqueda, navegar, variasPrivadas, visibles])

  // Cambiar de privada (o pasar a escritorio) cierra el cajón.
  const privadaId = sesion.privadaActiva?.id ?? 'sin-privada'
  const [cierreVisto, setCierreVisto] = useState(`${privadaId}|${bajoMd}`)
  if (cierreVisto !== `${privadaId}|${bajoMd}`) {
    setCierreVisto(`${privadaId}|${bajoMd}`)
    setCajonAbierto(false)
  }
  const [lista, setLista] = useState({ privadaId, q: '' })
  if (lista.privadaId !== privadaId) setLista({ privadaId, q: '' })
  const enLista = lista.privadaId === privadaId ? lista.q : ''
  const listar = useCallback((q: string) => setLista({ privadaId, q }), [privadaId])
  // Todos los que coinciden: sin los filtros ni la página que hubiera.
  const verEnLaLista = (q: string) => {
    listar(q)
    navegar('/', { replace: pathname === '/' })
    enfocarBusqueda()
  }

  const contexto = useMemo(() => ({ enfocarBusqueda, registrarAtajo, enLista, listar }), [enfocarBusqueda, registrarAtajo, enLista, listar])

  const propsRiel = {
    sesion,
    selectorAbierto,
    onAbrirSelector: () => setSelectorAbierto(true),
    onCerrarSelector: () => setSelectorAbierto(false),
    onSalir: () => antesDeSalir(() => saliendo.mutate()),
    onCambiarContrasena: () => setContrasenaAbierta(true),
  }
  // La barra superior se desplaza con el contenido si la ventana mide menos de 500 px de alto (teléfono acostado).
  const barraFija = !(bajoMd && altoBajo)
  const encabezado = (
    <Encabezado
      key={`encabezado-${privadaId}`}
      busqueda={busqueda}
      onAtajos={() => setAtajosAbierto(true)}
      sesion={sesion}
      cajonAbierto={cajonAbierto}
      onAbrirCajon={() => { setAlElegirEnCajon(false); setCajonAbierto(true) }}
      buscando={buscando}
      onBuscando={cerrarBusqueda}
      botonMenu={botonMenu}
      botonBuscar={botonBuscar}
      fija={barraFija}
      busquedaAparte={conBusqueda(pathname)}
      onVerEnLaLista={verEnLaLista}
    />
  )
  // La clave por privada vacía la búsqueda y todo lo de la privada anterior al cambiar (FX-27).
  const principal = (
    <Box
      component="main"
      key={`principal-${privadaId}`}
      sx={{ position: 'relative', flex: 1, overflow: barraFija ? 'auto' : 'visible', p: { xs: 4, sm: 6 }, scrollPaddingBottom: { xs: '112px', md: 0 }, minWidth: 0, display: { xs: 'flex', md: 'block' }, flexDirection: 'column' }}
    >
      <Outlet />
    </Box>
  )

  return (
    <Shell_.Provider value={contexto}>
      <Box sx={{ display: 'flex', height: '100vh', '@supports (height: 100dvh)': { height: '100dvh' }, overflow: 'hidden' }}>
        {!bajoMd && <Riel {...propsRiel} />}
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: barraFija ? 'visible' : 'auto' }}>
          {encabezado}
          {principal}
        </Box>
      </Box>
      {bajoMd && (
        <Drawer
          variant="temporary"
          anchor="left"
          open={cajonAbierto}
          onClose={() => setCajonAbierto(false)}
          // Al elegir una sección el foco lo pone la pantalla nueva; al cerrar con Esc vuelve al botón de menú.
          disableRestoreFocus={alElegirEnCajon}
          slotProps={{
            paper: { id: ID_CAJON, 'aria-label': 'Menú', sx: { width: 'min(304px, calc(100vw - 56px))', bgcolor: 'rail.main', color: 'rail.text', boxSizing: 'border-box' } } as object,
            transition: {
              onEntered: () => document.querySelector<HTMLElement>(`#${ID_CAJON} [aria-current]`)?.focus(),
            },
          }}
        >
          <Box component="nav" aria-label="Principal" sx={{ display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box', px: 3, py: 3 }}>
            <ContenidoRiel
              {...propsRiel}
              cajon
              onElegir={() => { enfocarH1.current = true; setAlElegirEnCajon(true); setCajonAbierto(false) }}
            />
          </Box>
        </Drawer>
      )}
      <VentanaDeAvisos key={`avisos-${privadaId}`} sesion={sesion} />
      <DialogoAtajos abierto={atajosAbierto} onCerrar={() => setAtajosAbierto(false)} />
      {contrasenaAbierta && <DialogoContrasena onCerrar={() => setContrasenaAbierta(false)} />}
    </Shell_.Provider>
  )
}

export function Shell({ sesion }: { sesion: SesionVista }) {
  useSesionDeOtraPestana(sesion)
  // Si en otra pestaña entró alguien más, nada de lo capturado aquí se queda a la vista.
  return (
    <AvisosProvider key={sesion.usuario.id} privada={sesion.privadaActiva?.id}>
      <DatosSinGuardarProvider>
        <ShellInterno sesion={sesion} />
      </DatosSinGuardarProvider>
    </AvisosProvider>
  )
}

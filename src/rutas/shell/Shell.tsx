import Box from '@mui/material/Box'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { AvisosProvider } from '../../componentes/Avisos'
import { DatosSinGuardarProvider } from '../../componentes/DatosSinGuardar'
import { atajoDe } from '../../lib/atajos'
import { seccionesDe } from '../../sesion/navegacion'
import { claveSesion, salir, type SesionVista } from '../../sesion/sesion'
import { DialogoAtajos } from './DialogoAtajos'
import { DialogoContrasena } from './DialogoContrasena'
import { Encabezado } from './Encabezado'
import { Riel } from './Riel'

interface ContextoShell {
  /** Pone el foco en la búsqueda (Ctrl K, /, o al volver a la caja). */
  enfocarBusqueda: () => void
  /** Una pantalla atiende un atajo suyo (F2, Alt A...) mientras está montada. Devuelve cómo soltarlo. */
  registrarAtajo: (id: string, accion: () => void) => () => void
}
const Shell_ = createContext<ContextoShell>({ enfocarBusqueda: () => undefined, registrarAtajo: () => () => undefined })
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
  cobranza: '/cobranza',
  solicitudes: '/solicitudes',
  corte: '/corte',
}

function ShellInterno({ sesion }: { sesion: SesionVista }) {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const busqueda = useRef<HTMLInputElement>(null)
  const [selectorAbierto, setSelectorAbierto] = useState(false)
  const [atajosAbierto, setAtajosAbierto] = useState(false)
  const [contrasenaAbierta, setContrasenaAbierta] = useState(false)
  const { rol } = sesion.usuario
  const visibles = useMemo(() => new Set(seccionesDe(rol).map((s) => s.ruta)), [rol])
  const variasPrivadas = sesion.privadas.length > 1

  const enfocarBusqueda = useCallback(() => busqueda.current?.focus(), [])
  const deLaPantalla = useRef(new Map<string, () => void>())
  const registrarAtajo = useCallback((id: string, accion: () => void) => {
    deLaPantalla.current.set(id, accion)
    return () => void deLaPantalla.current.delete(id)
  }, [])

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
        else if (window.location.pathname === '/') enfocarBusqueda() // la URL real, no la del último render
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

  const contexto = useMemo(() => ({ enfocarBusqueda, registrarAtajo }), [enfocarBusqueda, registrarAtajo])
  const privadaId = sesion.privadaActiva?.id ?? 'sin-privada'

  return (
    <Shell_.Provider value={contexto}>
      <Box sx={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
        <Riel
          sesion={sesion}
          selectorAbierto={selectorAbierto}
          onAbrirSelector={() => setSelectorAbierto(true)}
          onCerrarSelector={() => setSelectorAbierto(false)}
          onSalir={() => saliendo.mutate()}
          onCambiarContrasena={() => setContrasenaAbierta(true)}
        />
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          {/* La clave por privada vacía la búsqueda y todo lo de la privada anterior al cambiar (FX-27). */}
          <Encabezado key={`encabezado-${privadaId}`} busqueda={busqueda} onAtajos={() => setAtajosAbierto(true)} />
          <Box component="main" key={`principal-${privadaId}`} sx={{ flex: 1, overflow: 'auto', p: 6 }}>
            <Outlet />
          </Box>
        </Box>
      </Box>
      <DialogoAtajos abierto={atajosAbierto} onCerrar={() => setAtajosAbierto(false)} />
      {contrasenaAbierta && <DialogoContrasena onCerrar={() => setContrasenaAbierta(false)} />}
    </Shell_.Provider>
  )
}

export function Shell({ sesion }: { sesion: SesionVista }) {
  return (
    <AvisosProvider>
      <DatosSinGuardarProvider>
        <ShellInterno sesion={sesion} />
      </DatosSinGuardarProvider>
    </AvisosProvider>
  )
}

import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { borrarAjenas, borrarMenosDudas, claveDeAlta } from '../lib/altaEnCurso'
import { claveSesion, pedirSesion, type SesionVista } from './sesion'

const CANAL = 'caja.sesion'
const claveDe = (s: SesionVista) => claveDeAlta(s.usuario.id, s.privadaActiva?.id ?? '')

/**
 * La cookie de sesión es de todo el navegador, pero cada pestaña recuerda quién entró en ella. Si en otra se sale, entra alguien más o se
 * cambia de privada, esta seguiría enseñando lo capturado y lo confirmaría a nombre de quien entró allá. Cada pestaña avisa cuando cambia
 * y, al recibir el aviso o volver a verse, pregunta quién está: si ya no es el mismo, se vacía y va a Caja. Un 401 lo atiende `Raiz`.
 */
export function useSesionDeOtraPestana(sesion: SesionVista) {
  const clientes = useQueryClient()
  const navegar = useNavigate()
  const clave = claveDe(sesion)
  useEffect(() => {
    borrarAjenas(clave)
    let montado = true
    const revisar = async () => {
      let ahora: SesionVista | null
      try {
        ahora = await pedirSesion()
      } catch {
        return // sin red tampoco se puede confirmar nada
      }
      if (!montado || !ahora || claveDe(ahora) === clave) return
      borrarMenosDudas()
      borrarAjenas(claveDe(ahora))
      clientes.removeQueries({ predicate: (q) => q.queryKey[0] !== claveSesion[0] })
      clientes.setQueryData(claveSesion, ahora)
      navegar('/', { replace: true })
    }
    const alVerse = () => { if (document.visibilityState === 'visible') void revisar() }
    // Safari anterior a 15.4 no lo tiene: queda la revisión al volver a verse.
    const canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CANAL)
    if (canal) canal.onmessage = () => void revisar()
    canal?.postMessage(null)
    document.addEventListener('visibilitychange', alVerse)
    return () => {
      montado = false
      document.removeEventListener('visibilitychange', alVerse)
      canal?.postMessage(null)
      canal?.close()
    }
  }, [clave, clientes, navegar])
}

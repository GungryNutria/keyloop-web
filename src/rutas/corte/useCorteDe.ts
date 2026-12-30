import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { borrarConteos } from '../../lib/conteoEnCurso'
import type { SesionVista } from '../../sesion/sesion'
import { useConfiguracion } from '../configuracion/datos'
import { useCierreDia, yaEsOtroDia } from './datos'

const FECHA = /^\d{4}-\d{2}-\d{2}$/

/** El día de `?dia=`; uno inválido o futuro vale hoy (el "hoy" es el de la privada, nunca el del navegador). */
const diaDeLaUrl = (valor: string | null, hoy: string) => (valor && FECHA.test(valor) && valor <= hoy ? valor : hoy)

/** El día que se ve en `/corte` y en `/corte/contar`, con su corte. El cajero, solo hoy (spec 053, D9): `?dia=` se ignora. */
export function useCorteDe(sesion: SesionVista) {
  const config = useConfiguracion()
  const [params] = useSearchParams()
  const cajero = sesion.usuario.rol === 'cajero'
  const hoy = config.data?.hoy
  const dia = !hoy ? '' : cajero ? hoy : diaDeLaUrl(params.get('dia'), hoy)
  const cierre = useCierreDia(dia, sesion.privadaActiva?.id, !!dia)

  // La pantalla se quedó abierta desde ayer: la configuración guardada trae otro hoy.
  const hoyReal = cierre.data?.hoy
  const atrasada = yaEsOtroDia(cierre.error) || (!!hoyReal && hoyReal !== hoy)
  const { refetch } = config
  useEffect(() => { if (atrasada) void refetch() }, [atrasada, refetch])
  useEffect(() => { if (hoyReal) borrarConteos({ hoy: hoyReal }) }, [hoyReal])

  return { config, dia, cierre, cajero }
}

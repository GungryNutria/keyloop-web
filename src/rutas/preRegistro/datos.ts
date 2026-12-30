import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { cabecerasDeSondeo, useSondeoDe } from '../../api/sondeo'
import type { components } from '../../api/tipos'
import { guardarDelHistorial, leerAltaGuardada } from '../../lib/altaEnCurso'
import { exigir, useSesion } from '../../sesion/sesion'
import { regresoAlAlta, useClaveDeAlta } from '../alta/altaEnCurso'
import type { BorradorAlta } from '../alta/datos'
import { faltanAlDarDeAlta } from '../alta/reglasDocumentos'
import { leerAlta } from '../documentos/datos'
import type { DocumentosAlta } from '../documentos/textos'
import type { PorCobrar } from '../titular/porCobrar'
import { borradorDe, YA_VENCIO, type Creado, type Estado, type Retomado } from './textos'

// Spec 051: lo que la caja habla con `/pre-registros`. El token del QR y el código de 6 dígitos viajan solo en cuerpos y viven solo en el estado de su
// pantalla: ni en la dirección, ni en las claves de las consultas, ni en el navegador, ni en la consola.

export type CuerpoCrear = components['schemas']['CrearPreRegistroDto']
export type CuerpoGuardar = components['schemas']['GuardarPreRegistroDto']

const path = (id: string) => ({ params: { path: { id } } })
export const crear = (body: CuerpoCrear): Promise<Creado> => exigir(api.POST('/api/v1/pre-registros', { body }))
export const renovar = (id: string): Promise<Creado> => exigir(api.POST('/api/v1/pre-registros/{id}/enlace', path(id)))
/** El token va solo en el cuerpo. */
export const enviarPorCorreo = (id: string, body: components['schemas']['EnviarCorreoPreRegistroDto']): Promise<components['schemas']['CorreoPreRegistroDto']> =>
  exigir(api.POST('/api/v1/pre-registros/{id}/correo', { ...path(id), body }))
export const cancelar = (id: string) => exigir(api.DELETE('/api/v1/pre-registros/{id}', path(id)))
export const soltar = (id: string) => exigir(api.DELETE('/api/v1/pre-registros/{id}/toma', path(id)))
export const retomar = (codigo: string, tomar: boolean): Promise<Retomado> => exigir(api.POST('/api/v1/pre-registros/retomar', { body: { codigo, ...(tomar ? { tomar } : {}) } }))
/** Reemplaza todo lo capturado. `vehiculos` va siempre, aunque no haya: sin él la API lo rechaza. */
export const guardar = (id: string, body: CuerpoGuardar): Promise<DocumentosAlta> => exigir(api.PUT('/api/v1/pre-registros/{id}', { ...path(id), body }))

/**
 * Al dar de alta un pre-registro que venció, la API dice que falta todo (422 `DOCUMENTOS_REQUERIDOS`), y `vencidos` puede venir vacío. Se pregunta antes de
 * decirlo: subir y firmar otra vez no lo arregla. Va en el `catch` del envío; sin `id`, o si no se pudo saber, queda el error de la API.
 */
export const siVencio = (id: string | undefined) => async (e: unknown): Promise<never> => {
  if (id && faltanAlDarDeAlta(e) && (await leerAlta(id).then((a) => a.vencida, () => false))) throw new ErrorDeApi(410, { codigo: 'ALTA_VENCIDA', mensaje: YA_VENCIO })
  throw e
}

/**
 * ¿Se ofrece? Con una API sin estas rutas, no; y sin almacén en la privada, tampoco. Un id que no es un id distingue las dos cosas sin tocar ningún dato: donde
 * la ruta existe es 400, y donde no, 404 (con un id de verdad serían dos 404 iguales). `hay` en `null`: todavía no se sabe, o falló (`error`); mientras,
 * no se ofrece.
 */
export function useConPreRegistro(): { hay: boolean | null; error: unknown; reintentar: () => void } {
  const privada = useSesion().data?.privadaActiva?.id ?? ''
  const q = useQuery({
    queryKey: ['preRegistro', 'disponible', privada], enabled: privada !== '', staleTime: Infinity, gcTime: Infinity, retry: false,
    queryFn: async () => {
      const deRuta = await exigir(api.GET('/api/v1/pre-registros/{id}', path('disponible'))).then(() => 200, estadoDe)
      if (deRuta === 404) return false
      if (deRuta !== 400) throw new Error('Todavía no se sabe')
      // Encendido, un alta que no existe es 404; apagado, responde `habilitado: false`.
      return leerAlta(crypto.randomUUID()).then((a) => a.habilitado, (e: unknown) => {
        if (estadoDe(e) === 404) return true
        if (e instanceof ErrorDeApi && e.error.codigo === 'DOCUMENTOS_APAGADOS') return false
        throw e
      })
    },
  })
  return { hay: q.data ?? null, error: q.isFetching ? null : q.error, reintentar: () => void q.refetch() }
}
const estadoDe = (e: unknown): number => { if (e instanceof ErrorDeApi) return e.estado; throw e }

/** Cada cuánto se pregunta cómo va, con la pantalla a la vista. */
export const CADA_MS = 5_000
const YA_NO_CAMBIA: readonly Estado['estado'][] = ['vencido', 'registrado']
/** `vuelta`: con un QR nuevo se empieza a preguntar de cero (el anterior pudo haberse abierto). */
export function useEstado(id: string, vuelta: number) {
  const estado = useQuery({
    queryKey: ['preRegistro', 'estado', id, vuelta], networkMode: 'always', gcTime: 0, refetchOnWindowFocus: 'always',
    queryFn: (contexto) => exigir(api.GET('/api/v1/pre-registros/{id}', { ...path(id), headers: cabecerasDeSondeo(contexto) })),
  })
  useSondeoDe(estado, estado.data && YA_NO_CAMBIA.includes(estado.data.estado) ? undefined : CADA_MS)
  return estado
}

/** Abre lo retomado como un alta en curso. La referencia nueva hace que el alta empiece de nuevo aunque ya se estuviera en ella. */
export function useAbrirRetomado() {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const clave = useClaveDeAlta()
  return useCallback((r: Retomado) => {
    clientes.removeQueries({ queryKey: ['altaEnEspera', r.id] })
    const ref = crypto.randomUUID()
    const corregida = { ...borradorDe(r, leerAltaGuardada<BorradorAlta>(clave)), ref }
    guardarDelHistorial<PorCobrar>(clave, { corregida }, ref)
    navegar('/alta', { state: regresoAlAlta(ref, corregida) })
  }, [navegar, clientes, clave])
}

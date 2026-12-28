import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { exigir } from '../../sesion/sesion'
import type { ClaseFirma } from './textos'

// Spec 045: lo que se habla con la API para firmar.

export type TextoFirma = components['schemas']['TextoFirmaCajaDto']
export type CuerpoFirma = components['schemas']['FirmarDto']

const leerTexto = (titularId: string, clase: ClaseFirma): Promise<TextoFirma> => exigir(api.GET('/api/v1/titulares/{id}/firmas/{clase}/texto', { params: { path: { id: titularId, clase } } }))

/** `apertura`: cada vez que se abre se lee de nuevo, y mientras está abierto no cambia: se firma lo que se está viendo. */
export const useTextoFirma = (titularId: string, clase: ClaseFirma, apertura: number) => useQuery({
  queryKey: ['firma-texto', titularId, clase, apertura], networkMode: 'always', staleTime: Infinity, gcTime: 0, refetchOnReconnect: false,
  queryFn: () => leerTexto(titularId, clase),
})
/** El nombre y el domicilio que salen impresos, de la misma función de la API que imprime. Son los mismos en todos los documentos. */
export const useImpreso = (titularId: string, clase: ClaseFirma | undefined) => useQuery({
  queryKey: ['firma-impreso', titularId, clase], enabled: !!clase, networkMode: 'always', gcTime: 0, queryFn: () => leerTexto(titularId, clase!).then((t) => t.impreso),
})

export const firmar = (titularId: string, cuerpo: CuerpoFirma) => exigir(api.POST('/api/v1/titulares/{id}/firmas', { params: { path: { id: titularId } }, body: cuerpo }))

export interface Enlace { id: string; token: string; documentos: components['schemas']['EnlaceCreadoDto']['documentos']; /** Con `performance.now()`. */ creadoA: number; venceA: number }
/** Un código para firmar en el celular; cancela el anterior de esa persona. Cuánto dura se cuenta con el reloj del servidor: el de la caja puede estar mal. */
export async function crearEnlace(titularId: string): Promise<Enlace> {
  let servidor = NaN
  const { id, token, venceEn, documentos } = await exigir(api.POST('/api/v1/titulares/{id}/enlaces-firma', { params: { path: { id: titularId } } }).then((r) => { servidor = Date.parse(r.response.headers.get('Date') ?? ''); return r }))
  const creadoA = performance.now()
  return { id, token, documentos, creadoA, venceA: creadoA + Date.parse(venceEn) - (Number.isNaN(servidor) ? Date.now() : servidor) }
}
export const cancelarEnlace = (titularId: string) => exigir(api.DELETE('/api/v1/titulares/{id}/enlaces-firma', { params: { path: { id: titularId } } }))

/** Queda registrado qué texto se imprimió: lo que se suba después va ligado a esa impresión. */
export const pedirImpresion = async (titularId: string, clase: ClaseFirma): Promise<Blob> => {
  const datos = (await exigir(api.POST('/api/v1/titulares/{id}/firmas/impresion', { params: { path: { id: titularId } }, body: { clase }, parseAs: 'blob' }))) as unknown as Blob
  return new Blob([datos], { type: 'application/pdf' })
}

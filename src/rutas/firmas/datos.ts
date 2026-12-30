import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { exigir } from '../../sesion/sesion'
import { idDe, type Persona } from '../documentos/datos'
import type { ListaDeDocumentos } from '../documentos/textos'
import type { ClaseFirma } from './textos'

// Spec 045: lo que se habla con la API para firmar. Un titular y un alta en espera (spec 050, F2) tienen las mismas rutas, cada uno bajo la suya.

export type TextoFirma = components['schemas']['TextoFirmaCajaDto']
export type CuerpoFirma = components['schemas']['FirmarDto']

const leerTexto = (p: Persona, clase: ClaseFirma): Promise<TextoFirma> => exigir(p.titularId === undefined
  ? api.GET('/api/v1/altas-en-espera/{altaId}/firmas/{clase}/texto', { params: { path: { altaId: p.altaId, clase } } })
  : api.GET('/api/v1/titulares/{id}/firmas/{clase}/texto', { params: { path: { id: p.titularId, clase } } }))

/** `apertura`: cada vez que se abre se lee de nuevo, y mientras está abierto no cambia: se firma lo que se está viendo. */
export const useTextoFirma = (persona: Persona, clase: ClaseFirma, apertura: number) => useQuery({
  queryKey: ['firma-texto', idDe(persona), clase, apertura], networkMode: 'always', staleTime: Infinity, gcTime: 0, refetchOnReconnect: false,
  queryFn: () => leerTexto(persona, clase),
})
/** El nombre y el domicilio que salen impresos, de la misma función de la API que imprime. Son los mismos en todos los documentos. */
export const useImpreso = (persona: Persona, clase: ClaseFirma | undefined) => useQuery({
  queryKey: ['firma-impreso', idDe(persona), clase], enabled: !!clase, networkMode: 'always', gcTime: 0, queryFn: () => leerTexto(persona, clase!).then((t) => t.impreso),
})

export const firmar = (p: Persona, cuerpo: CuerpoFirma): Promise<ListaDeDocumentos> => (p.titularId === undefined
  ? exigir(api.POST('/api/v1/altas-en-espera/{altaId}/firmas', { params: { path: { altaId: p.altaId } }, body: cuerpo }))
  : exigir(api.POST('/api/v1/titulares/{id}/firmas', { params: { path: { id: p.titularId } }, body: cuerpo })))

export interface Enlace { id: string; token: string; documentos: components['schemas']['EnlaceCreadoDto']['documentos']; /** Con `performance.now()`. */ creadoA: number; venceA: number }
/** Un código para firmar en el celular; cancela el anterior de esa persona. Cuánto dura se cuenta con el reloj del servidor: el de la caja puede estar mal. */
export async function crearEnlace(p: Persona): Promise<Enlace> {
  let servidor = NaN
  const { id, token, venceEn, documentos } = await exigir((p.titularId === undefined
    ? api.POST('/api/v1/altas-en-espera/{altaId}/enlaces-firma', { params: { path: { altaId: p.altaId } } })
    : api.POST('/api/v1/titulares/{id}/enlaces-firma', { params: { path: { id: p.titularId } } })).then((r) => { servidor = Date.parse(r.response.headers.get('Date') ?? ''); return r }))
  const creadoA = performance.now()
  return { id, token, documentos, creadoA, venceA: creadoA + Date.parse(venceEn) - (Number.isNaN(servidor) ? Date.now() : servidor) }
}
export const cancelarEnlace = (p: Persona) => exigir(p.titularId === undefined
  ? api.DELETE('/api/v1/altas-en-espera/{altaId}/enlaces-firma', { params: { path: { altaId: p.altaId } } })
  : api.DELETE('/api/v1/titulares/{id}/enlaces-firma', { params: { path: { id: p.titularId } } }))

/** Queda registrado qué texto se imprimió: lo que se suba después va ligado a esa impresión. */
export const pedirImpresion = async (p: Persona, clase: ClaseFirma): Promise<Blob> => {
  const datos = (await exigir(p.titularId === undefined
    ? api.POST('/api/v1/altas-en-espera/{altaId}/firmas/impresion', { params: { path: { altaId: p.altaId } }, body: { clase }, parseAs: 'blob' })
    : api.POST('/api/v1/titulares/{id}/firmas/impresion', { params: { path: { id: p.titularId } }, body: { clase }, parseAs: 'blob' }))) as unknown as Blob
  return new Blob([datos], { type: 'application/pdf' })
}

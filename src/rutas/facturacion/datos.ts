import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import type { Client } from 'openapi-fetch'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { exigir } from '../../sesion/sesion'

// Spec 044 (F4). Todo lo que se habla con la API de facturación vive aquí. keyloop-api todavía no publica estas rutas (F1): el contrato está
// escrito a mano y se sustituye por `api/tipos.ts` cuando salga su openapi.json. Mientras `GET /catalogos/fiscales` no responda, la función
// está apagada: ni se ofrece ni se manda nada, así que esta web se puede publicar antes que esa API.

type Titular = components['schemas']['CrearTitularDto']

/** Los datos para hacer la factura. Es todo lo que sale del navegador: ni el archivo, ni la foto, ni la CURP, ni el domicilio. */
export interface DatosFiscales {
  rfc: string
  razonSocial: string
  regimenFiscal: string
  codigoPostal: string
  usoCfdi: string
  correo: string
}
export type CampoFiscal = keyof DatosFiscales

/** `datosFiscales[]` de la ficha. La API de hoy solo manda `id`, `rfc` y `razonSocial`. */
export type DatosFiscalesGuardados = Pick<DatosFiscales, 'rfc' | 'razonSocial'> & { id: string } & { [K in Exclude<CampoFiscal, 'rfc' | 'razonSocial'>]?: string | null }

export type Persona = 'fisica' | 'moral'
export interface Regimen { clave: string; nombre: string; fisica: boolean; moral: boolean }
export interface UsoCfdi { clave: string; nombre: string; /** Claves de los regímenes con los que va. */ regimenes: string[] }
export interface CatalogoFiscal { regimenes: Regimen[]; usos: UsoCfdi[] }

interface Respuesta<T> { responses: { 200: { headers: Record<string, unknown>; content: { 'application/json': T } } } }
type Rutas = {
  '/api/v1/catalogos/fiscales': { get: Respuesta<CatalogoFiscal> }
  '/api/v1/titulares/{id}/datos-fiscales': {
    put: { parameters: { path: { id: string } }; requestBody: { content: { 'application/json': DatosFiscales } } } & Respuesta<unknown>
  }
}
const fiscal = api as unknown as Client<Rutas>

const texto = (x: unknown) => typeof x === 'string' && x !== ''
/** Un catálogo a medias (otra versión de la API) cuenta como que no hay. */
function comoCatalogo(x: unknown): CatalogoFiscal {
  const c = x as Partial<CatalogoFiscal> | null
  const bueno = !!c && Array.isArray(c.regimenes) && Array.isArray(c.usos) && c.regimenes.length > 0 && c.usos.length > 0
    && c.regimenes.every((r) => texto(r.clave) && texto(r.nombre) && typeof r.fisica === 'boolean' && typeof r.moral === 'boolean')
    && c.usos.every((u) => texto(u.clave) && texto(u.nombre) && Array.isArray(u.regimenes))
  if (!bueno) throw new Error('El catálogo fiscal no trae lo que se espera.')
  return c as CatalogoFiscal
}

/** El catálogo del SAT, o `null` si la facturación está apagada (no responde, o no se le pide a este titular). */
export function useCatalogoFiscal(habilitado: boolean): CatalogoFiscal | null {
  const q = useQuery({ queryKey: ['catalogo-fiscal'], enabled: habilitado, staleTime: Infinity, queryFn: async () => comoCatalogo(await exigir(fiscal.GET('/api/v1/catalogos/fiscales'))) })
  return habilitado ? q.data ?? null : null
}

export function useGuardarDatosFiscales(titularId: string, alGuardar: () => void) {
  const clientes = useQueryClient()
  return useMutation({
    mutationFn: (datos: DatosFiscales) => exigir(fiscal.PUT('/api/v1/titulares/{id}/datos-fiscales', { params: { path: { id: titularId } }, body: datos })),
    // Se espera a la ficha nueva: al cerrar el diálogo ya se ve lo guardado.
    onSuccess: async () => {
      await clientes.invalidateQueries({ queryKey: ['titular', titularId] })
      alGuardar()
    },
  })
}

/** El alta con sus datos de facturación (`datosFiscales`). Sin ellos, el cuerpo es el de siempre. */
export const conDatosFiscales = <T extends Omit<Titular, 'vehiculos' | 'tags'>>(titular: T, datos: DatosFiscales | null): T => (datos ? { ...titular, datosFiscales: datos } : titular)

/** Solo a residentes y proveedores se les hace factura. */
export const llevaFactura = (tipo: string) => tipo === 'residente' || tipo === 'proveedor'

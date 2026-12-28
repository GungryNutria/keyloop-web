import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { ErrorDeApi } from '../../api/errores'
import { exigir } from '../../sesion/sesion'

// Spec 044. Todo lo que se habla con la API de facturación vive aquí. Si la API no tiene `GET /catalogos/fiscales`, la función está apagada: ni
// se ofrece ni se manda nada, así que esta web se puede publicar antes que esa API.

type Titular = components['schemas']['CrearTitularDto']

/** Los datos para hacer la factura. Es todo lo que sale del navegador: ni el archivo, ni la foto, ni la CURP, ni el domicilio. */
export type DatosFiscales = components['schemas']['DatosFiscalesDto']
export type CampoFiscal = keyof DatosFiscales

/** `datosFiscales[]` de la ficha. Pueden estar a medias: los de antes de la 044 no tienen correo, y una API anterior solo manda el RFC y el nombre. */
export type DatosFiscalesGuardados = Pick<DatosFiscales, 'rfc' | 'razonSocial'> & { id?: string } & { [K in Exclude<CampoFiscal, 'rfc' | 'razonSocial'>]?: string | null }

export type Persona = 'fisica' | 'moral'
export type Regimen = components['schemas']['RegimenFiscalDto']
/** `regimenes`: las claves de los regímenes con los que va. */
export type UsoCfdi = components['schemas']['UsoCfdiDto']
export type CatalogoFiscal = components['schemas']['CatalogosFiscalesDto']

export type Factura = components['schemas']['FacturaDto']
export type EstadoFactura = Factura['estado']

const texto = (x: unknown) => typeof x === 'string' && x !== ''
/** Con otra forma (otra versión de la API) cuenta como que no hay. */
function comoCatalogo(x: unknown): CatalogoFiscal | null {
  const c = x as Partial<CatalogoFiscal> | null
  const bueno = !!c && Array.isArray(c.regimenes) && Array.isArray(c.usos) && c.regimenes.length > 0 && c.usos.length > 0
    && c.regimenes.every((r) => texto(r.clave) && texto(r.nombre) && typeof r.fisica === 'boolean' && typeof r.moral === 'boolean')
    && c.usos.every((u) => texto(u.clave) && texto(u.nombre) && Array.isArray(u.regimenes))
  return bueno ? c as CatalogoFiscal : null
}
/** `null` solo si la API no tiene facturación. Un 500 o un corte no dicen eso: rechazan, y se puede reintentar. */
const leerCatalogo = () => exigir(api.GET('/api/v1/catalogos/fiscales')).then(comoCatalogo, (e: unknown) => {
  if (e instanceof ErrorDeApi && e.estado === 404) return null
  throw e
})

export interface Facturacion {
  /** El catálogo del SAT, o `null` si la facturación está apagada o todavía no se sabe. */
  catalogo: CatalogoFiscal | null
  /** Solo la primera vez: tras un fallo, releer al volver la red regresa a `isPending`, y quien esperara otra vez desmontaría lo que ya se capturó. */
  esperando: boolean
  /** No se pudo saber si hay facturación. */
  fallo: Error | null
  reintentar: () => Promise<CatalogoFiscal | null>
}
export function useFacturacion(habilitado: boolean): Facturacion {
  const q = useQuery({ queryKey: ['catalogo-fiscal'], enabled: habilitado,
    // Sin red también se intenta, y falla: en pausa parecería que la API no factura.
    networkMode: 'always', staleTime: ({ state }) => (state.data ? Infinity : 0), queryFn: leerCatalogo })
  return {
    catalogo: habilitado ? q.data ?? null : null, esperando: habilitado && q.isLoading && !q.isFetchedAfterMount, fallo: habilitado && !q.data ? q.error : null,
    reintentar: () => q.refetch().then((r) => r.data ?? null),
  }
}

/** Sirven para pedir una factura: no falta ninguno. Si no van entre sí, lo dice la API al calcular. */
export const estanCompletos = (d: DatosFiscalesGuardados | DatosFiscales | null | undefined): d is DatosFiscales & { id?: string } =>
  !!d && [d.rfc, d.razonSocial, d.regimenFiscal, d.codigoPostal, d.usoCfdi, d.correo].every(texto)

export function useGuardarDatosFiscales(titularId: string, alGuardar: () => void) {
  const clientes = useQueryClient()
  return useMutation({
    mutationFn: (datos: DatosFiscales) => exigir(api.PUT('/api/v1/titulares/{id}/datos-fiscales', { params: { path: { id: titularId } }, body: datos })),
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

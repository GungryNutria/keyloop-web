import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { exigir } from '../../sesion/sesion'

// Spec 044. Todo lo que se habla con la API de facturación vive aquí. Mientras `GET /catalogos/fiscales` no responda, la función está apagada: ni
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
/** Un catálogo a medias (otra versión de la API) cuenta como que no hay. */
function comoCatalogo(x: unknown): CatalogoFiscal {
  const c = x as Partial<CatalogoFiscal> | null
  const bueno = !!c && Array.isArray(c.regimenes) && Array.isArray(c.usos) && c.regimenes.length > 0 && c.usos.length > 0
    && c.regimenes.every((r) => texto(r.clave) && texto(r.nombre) && typeof r.fisica === 'boolean' && typeof r.moral === 'boolean')
    && c.usos.every((u) => texto(u.clave) && texto(u.nombre) && Array.isArray(u.regimenes))
  if (!bueno) throw new Error('El catálogo fiscal no trae lo que se espera.')
  return c as CatalogoFiscal
}

/**
 * El catálogo del SAT, o `null` si la facturación está apagada. `esperando`: todavía no se sabe. Solo la primera vez: tras un fallo, releer al volver la
 * red regresa a `isPending`, y quien esperara otra vez desmontaría lo que ya se capturó.
 */
export function useFacturacion(habilitado: boolean): { catalogo: CatalogoFiscal | null; esperando: boolean } {
  const q = useQuery({ queryKey: ['catalogo-fiscal'], enabled: habilitado, staleTime: Infinity, queryFn: async () => comoCatalogo(await exigir(api.GET('/api/v1/catalogos/fiscales'))) })
  return { catalogo: habilitado ? q.data ?? null : null, esperando: habilitado && q.isLoading && !q.isFetchedAfterMount }
}
export const useCatalogoFiscal = (habilitado: boolean): CatalogoFiscal | null => useFacturacion(habilitado).catalogo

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

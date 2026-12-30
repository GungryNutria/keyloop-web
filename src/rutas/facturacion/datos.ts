import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { useRef } from 'react'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { ErrorDeApi } from '../../api/errores'
import { exigir } from '../../sesion/sesion'
import { textoDeClave } from './validar'

// Spec 044. Todo lo que se habla con la API de facturación vive aquí. Si la API no tiene `GET /catalogos/fiscales`, la función está apagada: ni
// se ofrece ni se manda nada, así que esta web se puede publicar antes que esa API.

type Titular = components['schemas']['CrearTitularDto']

/** Los datos para hacer la factura. Es todo lo que sale del navegador: ni el archivo, ni la foto, ni la CURP, ni el domicilio. */
export type DatosFiscales = components['schemas']['DatosFiscalesDto']
export type CampoFiscal = keyof DatosFiscales

/** `datosFiscales[]` de la ficha. Pueden estar a medias: los de antes de la 044 no tienen correo, y una API anterior solo manda el RFC y el nombre. */
export type DatosFiscalesGuardados = Pick<DatosFiscales, 'rfc' | 'razonSocial'> & { id?: string | null } & { [K in Exclude<CampoFiscal, 'rfc' | 'razonSocial'>]?: string | null }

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
export const estanCompletos = (d: DatosFiscalesGuardados | DatosFiscales | null | undefined): d is DatosFiscales & { id?: string | null } =>
  !!d && [d.rfc, d.razonSocial, d.regimenFiscal, d.codigoPostal, d.usoCfdi, d.correo].every(texto)

type Ficha = components['schemas']['TitularFichaDto']
type Vistos = NonNullable<components['schemas']['GuardarDatosFiscalesDto']['visto']>
const CAMPOS = ['rfc', 'razonSocial', 'regimenFiscal', 'codigoPostal', 'usoCfdi', 'correo'] as const satisfies readonly CampoFiscal[]
const comoVistos = (d: DatosFiscalesGuardados | null | undefined): Vistos => Object.fromEntries(CAMPOS.map((c) => [c, d?.[c] ?? null]))
/** El 409 de quien guardó antes: cada campo que cambió dice cómo quedó, y lo escrito se conserva. */
function conSuCampo(e: ErrorDeApi, vigentes: DatosFiscalesGuardados | null, catalogo: CatalogoFiscal | null | undefined): ErrorDeApi {
  const cambiados = e.error.detalles?.campos
  if (!vigentes || !Array.isArray(cambiados)) return e
  const valor = (c: CampoFiscal) => {
    const v = vigentes[c] ?? ''
    const lista = c === 'regimenFiscal' ? catalogo?.regimenes : c === 'usoCfdi' ? catalogo?.usos : undefined
    return (v && lista ? textoDeClave(lista, v) : v) || 'nada'
  }
  const campos = CAMPOS.filter((c) => cambiados.includes(c)).map((campo) => ({ campo, codigo: 'cambio', mensaje: `Otra persona lo cambió. Ahora dice: ${valor(campo)}. Revísalo y vuelve a guardar.` }))
  return campos.length > 0 ? new ErrorDeApi(e.estado, { ...e.error, campos }) : e
}

/**
 * `reset` va al abrir el diálogo: anota los datos que la persona tiene en pantalla, y con ellos la API avisa si otra los cambió mientras tanto
 * (SCRUM-85): los que reciba o, si no, los de su ficha. Una lectura de fondo con el diálogo abierto no cuenta: el formulario sigue con los de antes.
 */
export function useGuardarDatosFiscales(titularId: string, alGuardar: (ficha: Ficha) => void) {
  const clientes = useQueryClient()
  // Sus facturas pendientes usan siempre los vigentes, en la bandeja y en el ticket.
  const refrescar = () => Promise.all([['titular', titularId], ['facturas'], ['ticket']].map((queryKey) => clientes.invalidateQueries({ queryKey })))
  const vistos = useRef<Vistos | undefined>(undefined)
  const m = useMutation({
    mutationFn: async (datos: DatosFiscales) => {
      try {
        return await exigir(api.PUT('/api/v1/titulares/{id}/datos-fiscales', { params: { path: { id: titularId } }, body: { ...datos, ...(vistos.current ? { visto: vistos.current } : {}) } }))
      } catch (e) {
        if (!(e instanceof ErrorDeApi) || e.error.codigo !== 'TITULAR_CAMBIO') throw e
        const vigentes = (e.error.detalles?.vigentes ?? null) as DatosFiscalesGuardados | null
        // Ya se le dijo cuáles son: si vuelve a guardar, los vio.
        vistos.current = comoVistos(vigentes)
        void refrescar()
        throw conSuCampo(e, vigentes, clientes.getQueryData<CatalogoFiscal | null>(['catalogo-fiscal']))
      }
    },
    // Se espera a leer lo nuevo: al cerrar el diálogo ya se ve lo guardado.
    onSuccess: async (ficha) => {
      await refrescar()
      alGuardar(ficha)
    },
  })
  const reset = (enPantalla?: DatosFiscalesGuardados | null) => {
    const ficha = clientes.getQueryData<Ficha>(['titular', titularId])
    vistos.current = enPantalla !== undefined ? comoVistos(enPantalla) : ficha && comoVistos(ficha.datosFiscales[0])
    m.reset()
  }
  return { ...m, reset }
}

/** El alta con sus datos de facturación (`datosFiscales`). Sin ellos, el cuerpo es el de siempre. */
export const conDatosFiscales = <T extends Omit<Titular, 'vehiculos' | 'tags'>>(titular: T, datos: DatosFiscales | null): T => (datos ? { ...titular, datosFiscales: datos } : titular)

/** Solo residentes y proveedores piden factura. A quien cambió de tipo, o está en baja, con una pendiente se le corrigen los datos en la bandeja (`Facturas.tsx`). */
export const llevaFactura = (tipo: string) => tipo === 'residente' || tipo === 'proveedor'

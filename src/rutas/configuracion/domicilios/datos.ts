import { useQueryClient } from '@tanstack/react-query'
import { api } from '../../../api/cliente'
import { ErrorDeApi } from '../../../api/errores'
import type { Cabeceras } from '../../../api/sondeo'
import type { components } from '../../../api/tipos'
import { exigir } from '../../../sesion/sesion'
import { mensajeDe } from '../datos'
import type { Ocupacion, Vacios, Vista } from './textos'

// Configuración › Domicilios (spec 058, E4). Las listas son las mismas de la caja (`rutas/domicilio/datos.ts`).

export type Nivel = 'colonia' | 'calle' | 'edificio' | 'interior'
export type NivelConAdentro = Exclude<Nivel, 'interior'>
type Esquemas = components['schemas']
export type Pedido = Esquemas['VistaPreviaMoverPedidoDto']
export type Pareja = Esquemas['ParejaDto']

/** Un renglón de la lista, de cualquier nivel. */
export interface Fila {
  nivel: Nivel
  id: string
  nombre: string
  calles?: number
  edificios?: number
  /** Domicilios activos adentro; en un departamento, 0. */
  domicilios: number
  residentes: number
  dentro?: boolean | null
  claveCorta?: string
  /** Donde está ahora. */
  coloniaId?: string | null
  calleId?: string
  edificioId?: string | null
}

const id = (x: string) => ({ params: { path: { id: x } } })
export const crearColonia = (nombre: string) => exigir(api.POST('/api/v1/colonias', { body: { nombre } }))
export const crearCalle = (body: Esquemas['CrearCalleDto']) => exigir(api.POST('/api/v1/calles', { body }))
export const crearEdificio = (calleId: string, body: Esquemas['CrearEdificioDto']) => exigir(api.POST('/api/v1/calles/{id}/edificios', { ...id(calleId), body }))
export const crearCasa = (body: Esquemas['CrearUnidadDto']) => exigir(api.POST('/api/v1/unidades', { body }))
export const editarColonia = (x: string, nombre: string) => exigir(api.PATCH('/api/v1/colonias/{id}', { ...id(x), body: { nombre } }))
export const editarCalle = (x: string, body: Esquemas['EditarCalleDto']) => exigir(api.PATCH('/api/v1/calles/{id}', { ...id(x), body }))
export const editarEdificio = (x: string, body: Esquemas['EditarEdificioDto']) => exigir(api.PATCH('/api/v1/edificios/{id}', { ...id(x), body }))
export const editarCasa = (x: string, interior: string) => exigir(api.PATCH('/api/v1/unidades/{id}', { ...id(x), body: { interior } }))
export const verComoQueda = (body: Pedido) => exigir(api.POST('/api/v1/domicilios/mover/vista-previa', { body }))
export const mover = (body: Esquemas['MoverPedidoDto']) => exigir(api.POST('/api/v1/domicilios/mover', { body }))

const TOPE_DE_BAJAS = 1000
/** Los que se vieron, no «todos los vacíos». Repetirlo no hace daño: las que ya están en baja no cuentan. */
export async function bajaDeVacios(unidadIds: readonly string[]): Promise<void> {
  for (let i = 0; i < unidadIds.length; i += TOPE_DE_BAJAS) await exigir(api.POST('/api/v1/unidades/baja-vacias', { body: { unidadIds: unidadIds.slice(i, i + TOPE_DE_BAJAS) } }))
}

const baja = (f: Fila, incluirVacios: boolean): Promise<unknown> => {
  const x = { ...id(f.id), body: { incluirVacios } }
  if (f.nivel === 'colonia') return exigir(api.POST('/api/v1/colonias/{id}/baja', x))
  if (f.nivel === 'calle') return exigir(api.POST('/api/v1/calles/{id}/baja', x))
  if (f.nivel === 'edificio') return exigir(api.POST('/api/v1/edificios/{id}/baja', x))
  return exigir(api.POST('/api/v1/unidades/{id}/baja', id(f.id)))
}
/** Primero se pregunta qué tiene adentro: solo se dan de baja los vacíos si son los que la persona vio. */
export async function darDeBaja(f: Fila, vistos: Vacios): Promise<void> {
  try { await baja(f, false) } catch (e) {
    const hay = vaciosDe(e)
    if (!hay || hay.calles !== vistos.calles || hay.edificios !== vistos.edificios || hay.domicilios !== vistos.domicilios) throw e
    await baja(f, true)
  }
}

export const codigoDe = (e: unknown) => (e instanceof ErrorDeApi ? e.error.codigo : undefined)
const detallesDe = <T,>(e: unknown, codigo: string): T | undefined => (e instanceof ErrorDeApi && e.error.codigo === codigo ? e.error.detalles as T | undefined : undefined)
export const vaciosDe = (e: unknown) => detallesDe<Vacios>(e, 'DOMICILIO_CON_VACIOS')
export const ocupacionDe = (e: unknown) => detallesDe<Ocupacion>(e, 'DOMICILIO_CON_RESIDENTES')
export const vistaNuevaDe = (e: unknown) => detallesDe<{ vistaPrevia?: Vista }>(e, 'DOMICILIOS_CAMBIARON')?.vistaPrevia

/** ¿Sigue donde estaba? Para saber si una baja o un movimiento se guardó cuando se perdió la respuesta. */
export async function sigueAhi(f: Fila, headers?: Cabeceras): Promise<boolean> {
  try {
    if (f.nivel === 'colonia') return (await exigir(api.GET('/api/v1/colonias', { headers }))).some((x) => x.id === f.id)
    if (f.nivel === 'calle') return (await exigir(api.GET('/api/v1/calles', { params: { query: { detalle: true } }, headers }))).some((x) => x.id === f.id && (x.coloniaId ?? null) === (f.coloniaId ?? null))
    if (f.nivel === 'edificio') return (await exigir(api.GET('/api/v1/calles/{id}/edificios', { ...id(f.calleId!), headers }))).edificios.some((x) => x.id === f.id)
    return (await exigir(api.GET('/api/v1/calles/{id}/unidades', { params: { path: { id: f.calleId! }, query: f.edificioId ? { edificioId: f.edificioId } : {} }, headers }))).some((x) => x.id === f.id)
  } catch (e) {
    // Ya no está ni el lugar donde estaba.
    if (e instanceof ErrorDeApi && e.estado === 404) return false
    throw e
  }
}

/** Como la pide la API. */
export const CLAVE_CORTA = /^[A-Z0-9]{1,10}$/
export const CLAVE_NO_SIRVE = 'De 1 a 10 letras o números, sin espacios.'
export const YA_NO_ESTA = 'Ya no está: alguien lo movió o lo dio de baja. Cierra y revisa la lista.'
/** El mensaje de un guardado que falló. Un 409 con conflictos dice cuáles; sin respuesta no se afirma que no se guardó. */
export function porQueNo(e: unknown): string | null {
  if (!(e instanceof ErrorDeApi)) return mensajeDe(e)
  const { codigo, detalles } = e.error
  if (e.estado === 0) return 'No se pudo conectar con el servidor y no se sabe si se guardó. Revisa la conexión y reintenta: no se guarda dos veces.'
  if (e.estado === 404) return YA_NO_ESTA
  const existente = (detalles?.existente as { nombre?: string } | undefined)?.nombre
  if (codigo === 'COLONIA_DUPLICADA' || codigo === 'EDIFICIO_DUPLICADO') return `Ya existe${existente ? ` «${existente}»` : ''}. Escribe otro nombre.`
  if (codigo === 'CALLE_DUPLICADA') return 'Ya existe una calle con ese nombre o con esa clave corta. Escribe otro.'
  if (codigo === 'UNIDADES_EN_CONFLICTO') {
    const lista = (detalles?.conflictos as { claveDestino: string }[] | undefined) ?? []
    const claves = lista.slice(0, 5).map((c) => c.claveDestino).join(', ')
    return `No se cambió nada: con ese nombre se repetirían domicilios que ya existen${claves && ` (${claves}${lista.length > 5 ? ` y ${lista.length - 5} más` : ''})`}.`
  }
  return mensajeDe(e)
}

// Todo lo que muestra una clave o un domicilio.
const CON_DOMICILIO = ['colonias', 'calles', 'busqueda', 'unidades-buscar', 'unidad', 'titular', 'sin-telefono', 'ticket']
export function useRefrescar(): () => Promise<unknown> {
  const clientes = useQueryClient()
  return () => Promise.all(CON_DOMICILIO.map((x) => clientes.invalidateQueries({ queryKey: [x] })))
}

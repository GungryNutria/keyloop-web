import { ErrorDeApi } from '../api/errores'
import { formatoFechaHora } from '../lib/formato'
import { errorCelular, limpiarCelular, normalizarCorreo } from '../lib/validar'
import { ID_RELACION, MSG_RELACION } from '../rutas/alta/relacion'
import { DOCUMENTO, ORDEN } from '../rutas/documentos/textos'
import { enLista, FIRMA } from '../rutas/firmas/textos'
import { camposDeEscolar } from '../rutas/titular/campos'
import type { ClaseDocumento, ClaseFirma, DatosPorGuardar, Paso, Vehiculo, Vista } from './api'
import type { Lugar } from './registro'

// Spec 051 (docs/diseno/051, sección B). Sin DOM.

export const TITULO: Record<Paso, string> = { datos: 'Tus datos', vehiculos: 'Tus vehículos', documentos: 'Tus documentos', firmas: 'Tus firmas' }
export const TIPO: Record<Vista['tipo'], string> = { residente: 'Residente', proveedor: 'Proveedor', escolar: 'Escolar' }
/** Solo a un residente se le piden documentos. */
export const pasosDe = (tipo: Vista['tipo']): Paso[] => (tipo === 'residente' ? ['datos', 'vehiculos', 'documentos', 'firmas'] : ['datos', 'vehiculos', 'firmas'])
/** El que se ve: el que se pidió, sin pasar del primero incompleto. */
export function pasoVisible(v: Vista, pedido: Paso | undefined): Paso {
  const pasos = pasosDe(v.tipo)
  const tope = Math.max(0, pasos.indexOf(v.paso))
  const i = pedido ? pasos.indexOf(pedido) : tope
  return pasos[i < 0 ? tope : Math.min(i, tope)]!
}

/**
 * Las entradas del historial para llegar al primer paso incompleto: los pasos de antes también, para que «Atrás» del celular regrese a ellos y no salga de
 * la página. Al recargar ya están (`lugar` es el de la entrada actual): solo se agregan las que falten. `true`: en lugar de la actual.
 */
export function entradasHasta(v: Vista, lugar: Lugar): [Lugar, boolean][] {
  const pasos = pasosDe(v.tipo)
  const meta = pasos.indexOf(v.paso)
  const aqui = lugar.paso ? pasos.indexOf(lugar.paso) : 0
  if (aqui < 0 || aqui >= meta) return [[aqui === meta && lugar.desde ? { paso: v.paso, desde: lugar.desde } : { paso: v.paso }, true]]
  return pasos.slice(aqui, meta + 1).map((paso, i): [Lugar, boolean] => (i === 0 ? [lugar.desde ? { paso, desde: lugar.desde } : { paso }, true] : [{ paso, desde: pasos[aqui + i - 1]! }, false]))
}

/** 429: `detalles.reintentarEn`, en segundos. */
export const segundosDeEspera = (e: unknown): number => {
  const s = e instanceof ErrorDeApi ? e.error.detalles?.reintentarEn : undefined
  return typeof s === 'number' && s > 0 ? s : 60
}
export const textoDeEspera = (e: unknown): string => {
  const m = Math.ceil(segundosDeEspera(e) / 60)
  return `Espera ${m} ${m === 1 ? 'minuto' : 'minutos'} y vuelve a intentar, o pide ayuda en la caja.`
}

// --- tus datos ---

export type Datos = Record<'nombre' | 'celular' | 'correo' | 'tenencia' | 'razonSocial' | 'puesto' | 'alumno' | 'nivel' | 'escuela', string>
export const datosDe = (v: Vista): Datos => Object.fromEntries(Object.entries(v.datos).map(([k, x]) => [k, x ?? ''])) as Datos
/** Por el `id` de cada campo, en el orden en que se ven: el foco va al primero. */
export type Errores = Record<string, string>
const CAMPO: Record<string, string> = { puesto: ID_RELACION }
const FALTA: Record<keyof Datos, string> = {
  nombre: 'Falta tu nombre.', celular: 'Escribe los 10 dígitos de tu teléfono.', tenencia: 'Elige una opción.', razonSocial: 'Revisa la razón social.', puesto: MSG_RELACION,
  alumno: 'Falta el nombre del alumno.', nivel: 'Elige el nivel.', escuela: 'Falta la escuela.', correo: 'Revisa tu correo.',
}
const ORDEN_DE_CAMPOS: (keyof Datos)[] = ['nombre', 'celular', 'tenencia', 'razonSocial', 'puesto', 'alumno', 'nivel', 'escuela', 'correo']
const erroresDe = (mal: (k: keyof Datos) => boolean): Errores => Object.fromEntries(ORDEN_DE_CAMPOS.filter(mal).map((k) => [CAMPO[k] ?? k, FALTA[k]]))

export function revisarDatos(tipo: Vista['tipo'], d: Datos): Errores {
  const vacio = (k: keyof Datos) => !d[k].trim()
  const escolares: string[] = tipo === 'escolar' ? camposDeEscolar(d.puesto) : []
  return erroresDe((k) => {
    if (k === 'nombre') return vacio(k)
    if (k === 'celular') return errorCelular(d.celular) !== null
    if (k === 'tenencia') return tipo === 'residente' && vacio(k)
    if (k === 'puesto') return tipo === 'escolar' && vacio(k)
    if (k === 'correo') return !vacio(k) && normalizarCorreo(d.correo) === null
    return escolares.includes(k) && vacio(k)
  })
}
/** Los `campos` de un 400, con las palabras de esta página. Vacío: ninguno es de aquí. */
export function erroresDeLaApi(e: unknown): Errores {
  const campos = e instanceof ErrorDeApi && e.estado === 400 ? e.error.campos ?? [] : []
  return erroresDe((k) => campos.some((c) => c.campo === k))
}
/** Solo lo de su tipo y, en escolar, lo de su relación: lo escrito para la otra no viaja. */
export function porGuardar(tipo: Vista['tipo'], d: Datos): DatosPorGuardar {
  const escolares: string[] = tipo === 'escolar' ? camposDeEscolar(d.puesto) : []
  const si = (cabe: boolean, x: string) => (cabe && x.trim() ? x.trim() : null)
  return {
    nombre: d.nombre.trim(), celular: limpiarCelular(d.celular), correo: normalizarCorreo(d.correo), tenencia: si(tipo === 'residente', d.tenencia), razonSocial: si(tipo === 'proveedor', d.razonSocial),
    puesto: si(tipo === 'escolar', d.puesto), alumno: si(escolares.includes('alumno'), d.alumno), nivel: si(escolares.includes('nivel'), d.nivel), escuela: si(escolares.includes('escuela'), d.escuela),
  }
}

// --- tus vehículos ---

export const MAX_VEHICULOS = 10
export const MAX_MARCA_MODELO = 80
export const FALTA_VEHICULO = 'Escribe la marca o las placas, o quita el vehículo.'
export const TOPE_VEHICULOS = `Son hasta ${MAX_VEHICULOS} vehículos. Si tienes más, dilo en la caja.`
export interface VehiculoEscrito { id: number; marcaModelo: string; placas: string }
export const vehiculosDe = (v: Vista): VehiculoEscrito[] => (v.vehiculos ?? []).map((x, id) => ({ id, marcaModelo: x.marcaModelo ?? '', placas: x.placas ?? '' }))
export const vehiculosPorGuardar = (vs: VehiculoEscrito[]): Vehiculo[] => vs.map((v) => ({ ...(v.marcaModelo.trim() ? { marcaModelo: v.marcaModelo.trim() } : {}), ...(v.placas.trim() ? { placas: v.placas.trim() } : {}) }))
export const estaVacio = (v: VehiculoEscrito): boolean => !v.marcaModelo.trim() && !v.placas.trim()

// --- tus documentos ---

export type Subido = Vista['documentos']['subidos'][number]
export const renglonesDe = (v: Vista): { clase: ClaseDocumento; doc: Subido | null }[] => ORDEN.filter((c) => v.documentos.requeridos.includes(c)).map((clase) => ({ clase, doc: v.documentos.subidos.find((d) => d.clase === clase) ?? null }))
/** «2 fotos · 29 dic 2026, 11:28» */
export const textoDelSubido = (d: Subido): string => `${d.paginas === null ? 'PDF' : `${d.paginas} ${d.paginas === 1 ? 'foto' : 'fotos'}`} · ${formatoFechaHora(d.subidoEn)}`
export function bloqueoDeDocumentos(v: Vista, { subiendo, caido }: { subiendo: boolean; caido: boolean }): string | null {
  if (subiendo) return 'Espera a que termine de subir.'
  const faltan = ORDEN.filter((c) => v.documentos.faltan.includes(c))
  if (faltan.length === 0) return null
  return caido ? 'No se puede seguir: tus documentos no se pueden guardar ahora.' : `Para seguir, sube ${enLista(faltan.map((c) => DOCUMENTO[c].el))}.`
}

// --- tus firmas ---

export interface RenglonFirma { clase: ClaseFirma; firmadoEn: string | null; motivo: Vista['firmasPendientes'][number]['motivo'] | null }
const FIRMAS = Object.keys(FIRMA) as ClaseFirma[]
export const firmasDe = (v: Vista): RenglonFirma[] => FIRMAS.flatMap((clase): RenglonFirma[] => {
  const pendiente = v.firmasPendientes.find((p) => p.clase === clase)
  if (pendiente) return [{ clase, firmadoEn: null, motivo: pendiente.motivo }]
  const hecha = v.firmas.find((f) => f.clase === clase)
  return hecha ? [{ clase, firmadoEn: hecha.firmadoEn, motivo: null }] : []
})
export const detalleDeFirma = (r: RenglonFirma): string => (r.firmadoEn ? `Firmado el ${formatoFechaHora(r.firmadoEn)}`
  : r.motivo === 'DATOS_CAMBIARON' ? 'Cambiaste tu nombre después de firmar.' : r.motivo === 'VERSION_NUEVA' ? 'Hay una versión nueva. Léela y fírmala.' : 'Por firmar')
export const bloqueoDeFirmas = (v: Vista): string | null => {
  const faltan = firmasDe(v).filter((r) => r.motivo)
  return faltan.length > 0 ? `Para terminar, firma ${enLista(faltan.map((r) => FIRMA[r.clase].el))}.` : null
}
export const loQueLleva = (unidad: string | null): string => (unidad ? `El documento llevará tu nombre completo, la fecha y el domicilio de ${unidad}.` : 'El documento llevará tu nombre completo y la fecha.')

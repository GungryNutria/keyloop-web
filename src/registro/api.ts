import { ErrorDeApi } from '../api/errores'
import type { components } from '../api/tipos'
import { armarFormulario, enviarFormulario, type Archivos, type OpcionesDeEnvio } from '../lib/enviarFormulario'
import { pedirPublico } from '../lib/pedirPublico'

// Spec 051: lo que habla la página del pre-registro con la API. Sin sesión; el token va en el cuerpo y, al subir, en `X-Registro-Token`.

type S = components['schemas']
export type Vista = S['RegistroDto']
export type Paso = Vista['paso']
export type ClaseDocumento = S['SubidoRegistroDto']['clase']
export type ClaseFirma = S['FirmaPendienteRegistroDto']['clase']
export type DatosPorGuardar = Omit<S['DatosRegistroDto'], 'token'>
export type Vehiculo = S['VehiculoRegistroDto']
export type Texto = S['TextoFirmaDto']

/** El 410 de `/registro/*`: el único que termina el registro. El de `/firma/*` solo pide otro enlace para firmar. */
export class RegistroNoVigente extends Error {}
const revisar = (e: unknown): never => { throw e instanceof ErrorDeApi && e.estado === 410 ? new RegistroNoVigente() : e }
const pedir = <T>(que: string, token: string, cuerpo: object = {}, topeMs = 30_000): Promise<T> => pedirPublico<T>(`registro/${que}`, { token, ...cuerpo }, topeMs).catch(revisar)

export const abrir = (token: string) => pedir<Vista>('abrir', token)
export const guardarDatos = (token: string, d: DatosPorGuardar) => pedir<Vista>('datos', token, d)
export const guardarVehiculos = (token: string, vehiculos: Vehiculo[]) => pedir<Vista>('vehiculos', token, { vehiculos })
export const leerAviso = (token: string) => pedir<Texto>('aviso', token)
export const pedirFirma = (token: string) => pedir<S['FirmaRegistroDto']>('firma', token)
export const terminar = (token: string) => pedir<Vista>('terminar', token)

/** La API corta a los 120 s lo que no terminó de llegar; después todavía arma el PDF. */
const TOPE_SUBIDA_MS = 240_000
export const subir = (token: string, campos: { clase: ClaseDocumento; reemplaza?: string }, archivos: Archivos, x: Pick<OpcionesDeEnvio, 'onAvance' | 'senal'>): Promise<Vista> =>
  enviarFormulario('/api/v1/registro/documentos', armarFormulario(campos, archivos), { ...x, cabeceras: { 'X-Registro-Token': token }, topeMs: TOPE_SUBIDA_MS }).catch(revisar) as Promise<Vista>

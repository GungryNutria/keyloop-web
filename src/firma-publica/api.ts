import type { components } from '../api/tipos'
import { pedirPublico } from '../lib/pedirPublico'

// Spec 045: lo que habla la página pública de firma con la API.

export type Vista = components['schemas']['FirmaCelularDto']
export type Texto = components['schemas']['TextoFirmaDto']
export type Clase = Vista['documentos'][number]['clase']
export type Firma = Omit<components['schemas']['FirmarEnCelularDto'], 'token'>

/** Firmar tarda más: la API arma el PDF. */
const TOPE_MS = { abrir: 30_000, texto: 30_000, firmar: 120_000 } as const
const pedir = <T>(que: keyof typeof TOPE_MS, cuerpo: object): Promise<T> => pedirPublico(`firma/${que}`, cuerpo, TOPE_MS[que])

export const abrir = (token: string) => pedir<Vista>('abrir', { token })
export const leerTexto = (token: string, clase: Clase) => pedir<Texto>('texto', { token, clase })
export const firmar = (token: string, firma: Firma) => pedir<Vista>('firmar', { token, ...firma })

import { ErrorDeApi } from '../../api/errores'
import { sobra, type Capturar } from '../../lib/captura'
import { MSG_CORREO, normalizarCorreo } from '../../lib/validar'
import type { CampoFiscal, CatalogoFiscal, DatosFiscales, DatosFiscalesGuardados, Persona, Regimen, UsoCfdi } from './datos'

// Spec 044, diseño 08: reglas de los datos de facturación, sin DOM. La API vuelve a validar.

// Como `core/rfc.ts` de keyloop-api: 12 caracteres si es empresa, 13 si es persona, con fecha válida.
const FECHA = String.raw`\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])`
const RFC_MORAL = new RegExp(`^[A-ZÑ&]{3}${FECHA}[A-Z0-9]{3}$`)
const RFC_FISICA = new RegExp(`^[A-ZÑ&]{4}${FECHA}[A-Z0-9]{3}$`)
/** Público en general y extranjeros: no son de nadie. */
const GENERICOS = new Set(['XAXX010101000', 'XEXX010101000'])

export const personaDe = (rfc: string): Persona | null => (RFC_MORAL.test(rfc) ? 'moral' : RFC_FISICA.test(rfc) ? 'fisica' : null)
export const esGenerico = (rfc: string) => GENERICOS.has(rfc)
/** Un RFC que se puede usar para facturarle a alguien. */
export const rfcUtil = (rfc: string) => personaDe(rfc) !== null && !esGenerico(rfc)

export const MAX_RFC = 13
export const DIGITOS_CP = 5
const MSG_RFC = 'El RFC lleva 13 letras y números, o 12 si es empresa.'
export const MSG_RFC_FORMATO = 'RFC con formato inválido.'
const MSG_GENERICO = 'Ese RFC es genérico: escribe el de la persona.'
const MSG_CP = 'Escribe los 5 números.'

export const MSG_RFC_PEGADO = `Lo pegado tiene más de ${MAX_RFC} letras y números.`
export const MSG_CP_PEGADO = `Lo pegado tiene más de ${DIGITOS_CP} números.`

/** Mayúsculas solas, sin espacios ni guiones. */
export const limpiarRfc = (t: string) => t.toUpperCase().replace(/[^A-ZÑ&0-9]/g, '')
export const limpiarCodigoPostal = (t: string) => t.replace(/\D/g, '')
/** Se limpia y luego se mide («EEMA-800101-AB1» cabe). Lo que no cabe no se corta (lib/captura.ts): una tecla de más se ignora y lo pegado se avisa.
 * Borrar siempre se puede, también en un valor de antes que ya pasaba del tope. */
const conTope = (limpiar: (t: string) => string, max: number): Capturar => (anterior, texto) => {
  const limpio = limpiar(texto)
  return limpio.length <= max || limpio.length < anterior.length ? { valor: limpio, noCabe: false } : sobra(anterior, texto)
}
/** 13 como máximo. */
export const capturarRfc = conTope(limpiarRfc, MAX_RFC)
/** 5 como máximo. */
export const capturarCodigoPostal = conTope(limpiarCodigoPostal, DIGITOS_CP)

/** `escribe`: aún puede completarse; `sale`: dejó el campo; `guarda`: además, vacío es error. */
export type Momento = 'escribe' | 'sale' | 'guarda'
/** Mientras se escribe solo se marca lo que ya no puede ser bueno: 13 caracteres mal, o un genérico. Con 12 malos puede faltar uno (persona). */
export function errorDeRfc(rfc: string, cuando: Momento): string | undefined {
  if (personaDe(rfc)) return esGenerico(rfc) ? MSG_GENERICO : undefined
  // Solo un valor de antes pasa del tope: se marca mientras se corrige.
  if (rfc.length > MAX_RFC) return MSG_RFC
  if (rfc.length === MAX_RFC || (cuando !== 'escribe' && rfc.length === MAX_RFC - 1)) return MSG_RFC_FORMATO
  return cuando === 'guarda' || (cuando === 'sale' && rfc) ? MSG_RFC : undefined
}
export function errorDeCodigoPostal(cp: string, cuando: Momento): string | undefined {
  if (cp.length > DIGITOS_CP) return MSG_CP
  if (/^\d{5}$/.test(cp) || cuando === 'escribe' || (cuando === 'sale' && !cp)) return undefined
  return MSG_CP
}
/** La ayuda discreta de un RFC bueno: de quién es. */
export const ayudaDeRfc = (rfc: string) => (rfcUtil(rfc) ? (personaDe(rfc) === 'moral' ? 'RFC de empresa' : 'RFC de persona') : undefined)

/** Los guardados, como los pide el formulario: lo que falta va vacío. */
export const paraEditar = (g: DatosFiscalesGuardados): DatosFiscales =>
  ({ rfc: g.rfc, razonSocial: g.razonSocial, regimenFiscal: g.regimenFiscal ?? '', codigoPostal: g.codigoPostal ?? '', usoCfdi: g.usoCfdi ?? '', correo: g.correo ?? '' })

export const conClave = (x: { clave: string; nombre: string }) => `${x.clave} · ${x.nombre}`
export const textoDeClave = (lista: { clave: string; nombre: string }[], clave: string) => {
  const x = lista.find((r) => r.clave === clave)
  return x ? conClave(x) : clave
}

/** Los que van con esa persona; si la constancia trae varios, solo esos. Si no queda ninguno (se corrigió el RFC), todos los de la persona. */
export function regimenesPara(catalogo: CatalogoFiscal, rfc: string, deLaConstancia: string[]): Regimen[] {
  const persona = personaDe(rfc)
  const suyos = persona ? catalogo.regimenes.filter((r) => r[persona]) : catalogo.regimenes
  const enConstancia = suyos.filter((r) => deLaConstancia.includes(r.clave))
  return enConstancia.length > 0 ? enConstancia : suyos
}

const van = (u: UsoCfdi, regimen: string) => u.regimenes.includes(regimen)
/** Primero los que van con el régimen. */
export const usosPara = (catalogo: CatalogoFiscal, regimen: string): UsoCfdi[] =>
  regimen ? [...catalogo.usos.filter((u) => van(u, regimen)), ...catalogo.usos.filter((u) => !van(u, regimen))] : catalogo.usos

export type ErroresFiscales = Partial<Record<CampoFiscal, string>>
/** En el orden de la pantalla: el foco va al primero. */
export const ORDEN: CampoFiscal[] = ['rfc', 'codigoPostal', 'razonSocial', 'regimenFiscal', 'usoCfdi', 'correo']

/** Los datos limpios, o el error de cada campo. */
export function revisarDatos(d: DatosFiscales, catalogo: CatalogoFiscal, deLaConstancia: string[]): { datos: DatosFiscales } | { errores: ErroresFiscales } {
  const e: ErroresFiscales = {}
  const rfc = errorDeRfc(d.rfc, 'guarda')
  if (rfc) e.rfc = rfc
  const cp = errorDeCodigoPostal(d.codigoPostal, 'guarda')
  if (cp) e.codigoPostal = cp
  const razonSocial = d.razonSocial.trim().replace(/\s+/g, ' ')
  if (!razonSocial) e.razonSocial = 'Falta el nombre.'
  const regimen = regimenesPara(catalogo, d.rfc, deLaConstancia).find((r) => r.clave === d.regimenFiscal)
  if (!regimen) e.regimenFiscal = 'Elige el régimen.'
  const uso = catalogo.usos.find((u) => u.clave === d.usoCfdi)
  if (!uso) e.usoCfdi = 'Elige el uso.'
  else if (regimen && !van(uso, regimen.clave)) {
    const si = catalogo.usos.filter((u) => van(u, regimen.clave))
    const propuesto = si.find((u) => u.clave === 'S01') ?? si[0]
    e.usoCfdi = `No va con el régimen ${regimen.clave}.${propuesto ? ` Elige ${conClave(propuesto)}.` : ''}`
  }
  const correo = normalizarCorreo(d.correo)
  if (!d.correo.trim()) e.correo = 'Falta el correo para la factura.'
  else if (!correo) e.correo = MSG_CORREO
  if (Object.keys(e).length > 0) return { errores: e }
  return { datos: { rfc: d.rfc, razonSocial, regimenFiscal: d.regimenFiscal, codigoPostal: d.codigoPostal, usoCfdi: d.usoCfdi, correo: correo! } }
}

/** Los `campos` del 400 de la API, en los campos del diálogo (`rfc` o `datosFiscales.rfc`). */
export function erroresDeLaApi(error: unknown): ErroresFiscales {
  const e: ErroresFiscales = {}
  if (error instanceof ErrorDeApi) {
    for (const c of error.error.campos ?? []) {
      const campo = c.campo.split('.').at(-1) as CampoFiscal
      if (ORDEN.includes(campo)) e[campo] ??= c.mensaje
    }
  }
  return e
}

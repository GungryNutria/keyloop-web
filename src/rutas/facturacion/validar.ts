import { ErrorDeApi } from '../../api/errores'
import type { Capturar } from '../../lib/captura'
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

/** Mayúsculas solas, sin espacios ni guiones. */
export const capturarRfc: Capturar = (_, texto) => ({ valor: texto.toUpperCase().replace(/[^A-ZÑ&0-9]/g, ''), noCabe: false })
export const capturarCodigoPostal: Capturar = (_, texto) => ({ valor: texto.replace(/\D/g, ''), noCabe: false })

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
  if (personaDe(d.rfc) === null) e.rfc = 'El RFC lleva 13 letras y números, o 12 si es empresa.'
  else if (esGenerico(d.rfc)) e.rfc = 'Ese RFC es genérico: escribe el de la persona.'
  if (!/^\d{5}$/.test(d.codigoPostal)) e.codigoPostal = 'Escribe los 5 números.'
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

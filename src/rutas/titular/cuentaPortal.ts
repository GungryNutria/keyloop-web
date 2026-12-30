import type { components } from '../../api/tipos'
import { celularValido, limpiarCelular } from '../../lib/validar'

// SCRUM-84: qué pasa con la cuenta del portal al cambiar el teléfono de un residente. Lógica pura, sin React. Los textos de la pregunta solo están aquí.

type Ficha = components['schemas']['TitularFichaDto']
export type CuentaPortal = NonNullable<components['schemas']['EditarTitularDto']['cuentaPortal']>

export const PREGUNTA = '¿Es la misma persona o el número estaba mal?'
export const DECISIONES: readonly (readonly [CuentaPortal, string, string])[] = [
  ['conservar', 'Es la misma persona, cambió de número', 'Conserva su cuenta y su contraseña.'],
  ['retirar', 'El número estaba mal', 'La cuenta no se pasa: la persona crea la suya con el número correcto.'],
]
export const REVISA_EL_NUMERO = 'Revisa el número: quien lo use verá los TAGs y pagos de este titular.'
export const MSG_SIN_DECIDIR = 'Indica si es la misma persona.'

/** `exigida`: la API la pidió aunque esta ficha, ya vieja, dijera que no usa el portal. Con el número a medias todavía no se pregunta. */
export const preguntaPorLaCuenta = (f: Pick<Ficha, 'tipo' | 'celular' | 'portal'>, escrito: string, exigida: boolean) =>
  f.tipo === 'residente' && celularValido(escrito) && (exigida || (!!f.portal?.activadoEn && limpiarCelular(escrito) !== f.celular))

const CAMBIO: Record<NonNullable<Ficha['portalCambio']>, string> = {
  movida: 'Teléfono guardado. Entra al portal con el número nuevo y su misma contraseña.',
  separada: 'Teléfono guardado. Entra al portal con el número nuevo y su misma contraseña. El anterior sigue sirviendo a los demás titulares que lo usan.',
  ya_tenia: 'Teléfono guardado. Ese número ya tenía cuenta: entra con la contraseña de esa cuenta.',
  sin_cuenta: 'Teléfono guardado. Para entrar al portal, crea su contraseña con el número nuevo.',
  retirada: 'Teléfono guardado. La cuenta no se pasó: la persona crea la suya con el número correcto.',
}
/** Se pidió conservarla y no se pudo: el número también es de alguien que no ha creado su cuenta, p. ej. en otra privada. */
const NO_SE_PUDO_CONSERVAR = 'Teléfono guardado. La cuenta no se pudo pasar: para entrar al portal, crea su contraseña con el número nuevo.'
/** Qué decirle a la persona tras guardar; nada si no cambió el teléfono o si la privada no usa el portal (sin `portal` en la ficha). */
export const avisoDelPortal = (f: Pick<Ficha, 'portal' | 'portalCambio'>, decision: CuentaPortal | null) =>
  !f.portal || !f.portalCambio ? null : f.portalCambio === 'retirada' && decision === 'conservar' ? NO_SE_PUDO_CONSERVAR : CAMBIO[f.portalCambio]

/** Dado de baja o al dejar de ser residente, la API le quita su acceso al portal: se dice antes de confirmar. */
export const usaElPortal = (f: Pick<Ficha, 'tipo' | 'portal'>) => f.tipo === 'residente' && !!f.portal?.activadoEn
export const PIERDE_EL_PORTAL = 'Pierde su acceso al portal.'

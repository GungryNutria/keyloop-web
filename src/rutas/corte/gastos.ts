import type { components } from '../../api/tipos'
import { ErrorDeApi } from '../../api/errores'
import { formatoMoneda } from '../../lib/formato'

// Spec 010 (diseño 010-012/spec/01): lógica pura de Gastos en `/corte`, sin DOM.

export type Gasto = components['schemas']['GastoDto']

export const LARGO_CONCEPTO = 120
export const LARGO_AUTORIZO = 80
export const LARGO_MOTIVO = 300

/** API-3: "Cancelación pendiente" = hay solicitud abierta y el gasto sigue registrado. */
export const cancelacionPendiente = (g: Gasto) => g.estado === 'registrado' && g.solicitudCancelacionId !== null

/** Solo un gasto registrado sin solicitud abierta se puede mandar a cancelar (UX-D4: siempre por solicitud). */
export const cancelable = (g: Gasto) => g.estado === 'registrado' && g.solicitudCancelacionId === null

/** La lista va por folio descendente; la API la entrega ascendente. */
export const porFolioDescendente = (items: readonly Gasto[]) => [...items].sort((a, b) => b.folio - a.folio)

/** `k` de "Total del día $X · k gastos": los cancelados no cuentan (R-5). */
export function gastosQueCuentan(items: readonly Gasto[]): number {
  return items.filter((g) => g.estado === 'registrado').length
}

export const textoDeAgregado = (g: Gasto) => `Gasto ${g.folio} agregado · ${formatoMoneda(g.montoCentavos)}.`

export const textoDeGastos = (k: number) => `${k} ${k === 1 ? 'gasto' : 'gastos'}`

/** El gasto de un envío sin respuesta: uno que no estaba antes de mandarlo, de esa persona y con los mismos datos. */
export const gastoQueSeGuardo = (items: readonly Gasto[], antes: ReadonlySet<string>, c: { montoCentavos: number; concepto: string; autorizo?: string }, usuarioId: string): Gasto | null =>
  porFolioDescendente(items).find((g) => !antes.has(g.id) && g.registradoPor.id === usuarioId && g.montoCentavos === c.montoCentavos && g.concepto === c.concepto && g.autorizo === (c.autorizo ?? null)) ?? null

/** La línea de la tarjeta en celular. El cajero solo ve los suyos: no dice quién registró. */
export const lineaDeTarjeta = (g: Gasto, hora: string, conRegistro: boolean): string =>
  [`Folio ${g.folio}`, hora, conRegistro ? g.registradoPor.nombre : null, g.autorizo ? `Autorizó: ${g.autorizo}` : null].filter(Boolean).join(' · ')

export type CampoGasto = 'monto' | 'concepto' | 'autorizo'
export type ErroresGasto = Partial<Record<CampoGasto, string>>

/** Validación en cliente al enviar (frame 03). `monto` en centavos o `null` si está vacío o no es un monto. */
export function validarGasto({ monto, concepto }: { monto: number | null; concepto: string }): ErroresGasto {
  const errores: ErroresGasto = {}
  if (monto === null) errores.monto = 'Escribe el monto del gasto.'
  else if (monto <= 0) errores.monto = 'El monto debe ser mayor que $0.00.'
  if (!concepto.trim()) errores.concepto = 'Escribe el concepto.'
  return errores
}

export const resumenDeErrores = (n: number) => `Revisa ${n} ${n === 1 ? 'campo marcado' : 'campos marcados'}.`

const CAMPO_DEL_CODIGO: Record<string, CampoGasto> = { MONTO_INVALIDO: 'monto', CONCEPTO_REQUERIDO: 'concepto' }
const CAMPO_DE_LA_API: Record<string, CampoGasto> = { montoCentavos: 'monto', concepto: 'concepto', autorizo: 'autorizo' }

export type ErrorAlRegistrar =
  | { tipo: 'diaCerrado' }
  | { tipo: 'campos'; errores: ErroresGasto }
  | { tipo: 'general'; mensaje: string }

/**
 * Dónde se muestra un error de `POST /gastos`: 409 `DIA_CERRADO` tiene su propia alerta (frame 04); los 422 de monto y concepto y
 * los `campos[]` de la validación van al campo con el `mensaje` de la API; lo demás, a la caja de alerta.
 */
export function errorAlRegistrar(e: unknown): ErrorAlRegistrar {
  if (!(e instanceof ErrorDeApi)) return { tipo: 'general', mensaje: 'Algo salió mal. Reintenta.' }
  if (e.error.codigo === 'DIA_CERRADO') return { tipo: 'diaCerrado' }
  const porCodigo = CAMPO_DEL_CODIGO[e.error.codigo]
  if (porCodigo) return { tipo: 'campos', errores: { [porCodigo]: e.message } }
  const errores: ErroresGasto = {}
  for (const c of e.error.campos ?? []) {
    const campo = CAMPO_DE_LA_API[c.campo]
    if (campo && !errores[campo]) errores[campo] = c.mensaje
  }
  if (Object.keys(errores).length) return { tipo: 'campos', errores }
  return { tipo: 'general', mensaje: e.message }
}

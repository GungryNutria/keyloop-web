import type { components } from '../../api/tipos'
import { formatoMes, formatoNumero, formatoRangoMeses } from '../../lib/formato'

// Historial de pagos en la vista previa de importación (SPEC 015, D-9 y D-11; docs/diseno/015/spec.md).
// La unidad es la celda (un TAG en un mes); el historial nunca se suma en `conteos`.

export type Historial = components['schemas']['HistorialResumenDto']
type Resumen = components['schemas']['ResumenImportacionDto']

export const MAX_TAGS_INEXISTENTES = 20

/** Celdas que entran: incluye las que pasan a cero y las que no cambian. */
export const celdasQueEntran = (h: Historial | undefined) => (h ? h.nuevas + h.actualizadas + h.aCero + h.sinCambios : 0)

/** "Celda inválida" agrupa el TAG que no es de 8 dígitos, el mes que no es AAAA-MM y el valor fuera de 0..120. */
export const celdasInvalidas = (h: Historial) => h.omitidas.valorInvalido + h.omitidas.tagInvalido + h.omitidas.mesInvalido

export const celdasQueNoEntran = (h: Historial) => Object.values(h.omitidas).reduce((a, n) => a + n, 0)

/** El archivo solo trae la hoja Historial: ninguna fila de Calles, Titulares, Vehiculos ni Tags, ni siquiera con error. */
export function esSoloHistorial(r: Resumen): boolean {
  const c = r.conteos
  return !!r.historial && c.nuevas + c.actualizadas + c.sinCambios + c.conError === 0
}

export interface Renglon {
  etiqueta: string
  n: number
  /** En "No entran" las cifras > 0 van en negrita, salvo el traslape, que es esperado. */
  esperado?: boolean
}

export const renglonesEntran = (h: Historial): Renglon[] => [
  { etiqueta: 'Nuevas', n: h.nuevas },
  { etiqueta: 'Actualizadas', n: h.actualizadas },
  { etiqueta: 'Pasan a cero', n: h.aCero },
  { etiqueta: 'Sin cambios', n: h.sinCambios },
]

export const renglonesNoEntran = (h: Historial): Renglon[] => [
  { etiqueta: 'Traslape con tickets', n: h.omitidas.traslape, esperado: true },
  { etiqueta: 'TAG inexistente', n: h.omitidas.tagInexistente },
  { etiqueta: 'Celda inválida', n: celdasInvalidas(h) },
  { etiqueta: 'Anterior a mar 2022', n: h.omitidas.anteriorA2022 },
  { etiqueta: 'TAG repetido', n: h.omitidas.tagRepetido },
]

export const textoMesesDelArchivo = (h: Historial) => (h.rango ? formatoRangoMeses(h.rango.desde, h.rango.hasta) : 'Ninguna celda válida')

export function textoSeGuardan(h: Historial): string {
  if (h.rango && h.hastaGuardado) return formatoRangoMeses(h.rango.desde, h.hastaGuardado)
  return h.rango && h.arranque ? 'Ningún mes: todos son de tickets' : 'Ningún mes'
}

export const textoTicketsArranque = (tickets: number) => `${formatoNumero(tickets)} ${tickets === 1 ? 'ticket' : 'tickets'} de servicio en ese mes`

export function notaArranque(h: Historial, privada: string): string {
  if (!h.arranque) return h.rango ? 'Todavía no hay tickets de servicio: se guarda todo el archivo.' : 'Todavía no hay tickets de servicio.'
  return `El mes de arranque es el del primer ticket de servicio de ${privada} y se calcula solo. Desde ese mes los pagos salen de los tickets: los meses del archivo de ${formatoMes(h.arranque.mes)} en adelante no se guardan.`
}

// El 0 no es inválido: es "sin pago ese mes" y pasa a cero lo guardado (D-11).
export const NOTA_CELDAS =
  'Cada celda es un TAG en un mes. Pasan a cero los meses que ya estaban guardados y que el archivo trae en 0 o ya no trae para ese TAG. Una celda inválida trae un TAG que no es de 8 dígitos, un mes que no es AAAA-MM o, en meses_pagados, texto, decimales, un número negativo o mayor que 120.'

const enLista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)

/** "4 TAGs no existen en Demo Norte:", "a, b, c y d" y "Dalos de alta…"; con más de 20 (o más de los que manda la API), "y N más". */
export function textoTagsInexistentes(h: Historial, privada: string): { encabezado: string; lista: string; accion: string } | null {
  const total = Math.max(h.tagsInexistentesTotal, h.tagsInexistentes.length)
  if (total === 0) return null
  const visibles = h.tagsInexistentes.slice(0, MAX_TAGS_INEXISTENTES)
  const resto = total - visibles.length
  const lista = resto > 0 ? `${visibles.join(', ')} y ${formatoNumero(resto)} más` : enLista(visibles)
  const uno = total === 1
  return {
    encabezado: `${formatoNumero(total)} ${uno ? 'TAG no existe' : 'TAGs no existen'} en ${privada}:`,
    lista,
    accion: `${uno ? 'Dalo de alta en la hoja Tags o corrígelo' : 'Dalos de alta en la hoja Tags o corrígelos'} en el Excel.`,
  }
}

const filasValidas = (n: number) => `${formatoNumero(n)} ${n === 1 ? 'fila válida' : 'filas válidas'}`

/** Qué se va a importar: decide el botón, el diálogo y el atajo Enter (`validas > 0 || historialEntra`). */
export type Modo = 'filas' | 'historial' | 'ambos' | 'nada'

export function modoImportacion(validas: number, h: Historial | undefined): Modo {
  const entra = celdasQueEntran(h) > 0
  return validas > 0 ? (entra ? 'ambos' : 'filas') : entra ? 'historial' : 'nada'
}

export function textoBotonImportar(modo: Modo, validas: number, conAdvertencia: number, soloHistorial: boolean): string {
  if (modo === 'historial' || (modo === 'nada' && soloHistorial)) return 'Importar el historial de pagos'
  const advertencias = conAdvertencia > 0 ? ` (${conAdvertencia} con ${conAdvertencia === 1 ? 'advertencia' : 'advertencias'})` : ''
  return `Importar ${filasValidas(validas)}${advertencias}${modo === 'ambos' ? ' y el historial' : ''}`
}

export const textoNadaQueImportar = (h: Historial | undefined) =>
  h ? 'No hay filas ni celdas válidas: corrige el archivo y súbelo de nuevo.' : 'No hay filas válidas: corrige el archivo y súbelo de nuevo.'

export function tituloDialogo(modo: Modo, validas: number, privada: string): string {
  if (modo === 'historial') return `Importar el historial de pagos a ${privada}`
  return `Importar ${filasValidas(validas)}${modo === 'ambos' ? ' y el historial' : ''} a ${privada}`
}

const deHasta = (h: Historial) => (h.rango && h.hastaGuardado ? ` de ${formatoMes(h.rango.desde)} a ${formatoMes(h.hastaGuardado)}` : '')

const celdas = (n: number) => `${formatoNumero(n)} ${n === 1 ? 'celda' : 'celdas'}`

/** "81 no entran: 74 por traslape con tickets, 4 de un TAG que no existe y 3 inválidas." Solo los motivos > 0. */
function textoNoEntran(h: Historial): string {
  const total = celdasQueNoEntran(h)
  if (total === 0) return ''
  const o = h.omitidas
  const inv = celdasInvalidas(h)
  const tags = Math.max(h.tagsInexistentesTotal, h.tagsInexistentes.length)
  const partes = [
    o.traslape > 0 && `${formatoNumero(o.traslape)} por traslape con tickets`,
    o.tagInexistente > 0 && `${formatoNumero(o.tagInexistente)} de ${tags === 1 ? 'un TAG que no existe' : `${formatoNumero(tags)} TAGs que no existen`}`,
    inv > 0 && `${formatoNumero(inv)} ${inv === 1 ? 'inválida' : 'inválidas'}`,
    o.anteriorA2022 > 0 && `${formatoNumero(o.anteriorA2022)} ${o.anteriorA2022 === 1 ? 'anterior' : 'anteriores'} a mar 2022`,
    o.tagRepetido > 0 && `${formatoNumero(o.tagRepetido)} ${o.tagRepetido === 1 ? 'repetida' : 'repetidas'}`,
  ].filter((p): p is string => !!p)
  return ` ${formatoNumero(total)} no ${total === 1 ? 'entra' : 'entran'}: ${enLista(partes)}.`
}

const filasConError = (n: number) => (n === 0 ? '' : n === 1 ? ' La fila con error tampoco entra.' : ` Las ${n} filas con error tampoco entran.`)

/** Diálogo del modo 'historial'; `conError` son las filas de las otras hojas que no entran (puede haberlas sin filas válidas). */
export const cuerpoDialogoHistorial = (h: Historial, conError: number) =>
  `Se guardan ${celdas(celdasQueEntran(h))}${deHasta(h)}, todas juntas o ninguna.${textoNoEntran(h)}${filasConError(conError)} Desde InnovAccess no se deshace.`

export const agregadoDialogoAmbos = (h: Historial) => ` El historial se guarda en la misma operación: ${celdas(celdasQueEntran(h))}${deHasta(h)}.`

export const textoFinalHistorial = (h: Historial) =>
  `Historial de pagos: ${celdas(h.nuevas)} ${h.nuevas === 1 ? 'nueva' : 'nuevas'}, ${formatoNumero(h.actualizadas)} ${h.actualizadas === 1 ? 'actualizada' : 'actualizadas'} y ${formatoNumero(h.aCero)} en cero${deHasta(h) && `,${deHasta(h)}`}.`

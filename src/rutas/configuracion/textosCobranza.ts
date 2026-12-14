import { formatoFecha, formatoMes } from '../../lib/formato'
import { sumarMeses } from '../../lib/meses'

// Textos y cambios de Configuración > Cobranza (spec 007). El día D es el último día al corriente (D-7).

export interface ValoresCobranza {
  diaInicioPeriodo: number
  mesesGracia: number
  diasAviso: number
}

const CAMPOS: { clave: keyof ValoresCobranza; etiqueta: string }[] = [
  { clave: 'diaInicioPeriodo', etiqueta: 'Día de inicio del periodo' },
  { clave: 'mesesGracia', etiqueta: 'Meses de gracia' },
  { clave: 'diasAviso', etiqueta: 'Días de aviso' },
]

export interface Cambio {
  clave: keyof ValoresCobranza
  etiqueta: string
  antes: number
  despues: number
}

/** Lo que cambia del guardado al borrador, en el orden de los campos de la pantalla. */
export function cambiosDeCobranza(guardado: ValoresCobranza, borrador: ValoresCobranza): Cambio[] {
  return CAMPOS.filter((c) => guardado[c.clave] !== borrador[c.clave]).map((c) => ({ ...c, antes: guardado[c.clave], despues: borrador[c.clave] }))
}

/** "15" → 15; fuera de 1 a 28 o no entero, `null`. */
export function diaValido(texto: string): number | null {
  if (!/^\d+$/.test(texto.trim())) return null
  const n = Number(texto)
  return n >= 1 && n <= 28 ? n : null
}

const dosDigitos = (n: number) => String(n).padStart(2, '0')

/** Ayuda del periodo; el ejemplo usa el periodo en curso de la privada ("AAAA-MM", de la API). */
export function textoPeriodo(dia: number, periodoEnCurso: string): string {
  if (dia === 1) return 'Cada periodo es un mes de calendario; quien pagó un mes sigue al corriente hasta el día 1 del mes siguiente.'
  const inicio = `${periodoEnCurso}-${dosDigitos(dia)}`
  const fin = `${sumarMeses(periodoEnCurso, 1)}-${dosDigitos(dia)}`
  return `Cada periodo va del ${dia} al ${dia} del mes siguiente y lleva el nombre del mes en que empieza. Por ejemplo, ${formatoMes(periodoEnCurso)} va del ${formatoFecha(inicio)} al ${formatoFecha(fin)}; desde el ${dia + 1} ya hay atraso.`
}

export const textoAviso = (dias: number, dia: number): string =>
  `Con ${dias} días de aviso, un TAG que vence el día ${dia} o en los próximos ${dias} días queda en AVISAR.`

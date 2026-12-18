import { formatoFecha, formatoMes } from '../../lib/formato'
import { sumarMeses } from '../../lib/meses'

// Textos y cambios de Configuración > Cobranza (spec 007 y spec 017 ola 1). El día D es el último día al corriente (D-7);
// N días para pagar mueven el corte (sale de la carga) al día D + N + 1 (spec 017, D-1). AVISAR y el vencimiento no cambian.
// Decisión del Chief (2026-12-16): estos textos no nombran los estados MOROSO ni SUSPENDER.

export interface ValoresCobranza {
  diaInicioPeriodo: number
  diasParaPagar: number
  mesesGracia: number
  diasAviso: number
}

// Orden de la rejilla 2×2 (UX-W1-1): día | días para pagar / gracia | aviso.
const CAMPOS: { clave: keyof ValoresCobranza; etiqueta: string }[] = [
  { clave: 'diaInicioPeriodo', etiqueta: 'Día de inicio del periodo' },
  { clave: 'diasParaPagar', etiqueta: 'Días para pagar' },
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

/** Último día posible del corte (D + N ≤ 28, D-2 del T-0, igual que el CHECK de la API). */
const TOPE_DIA_MAS_DIAS = 28

/**
 * Días para pagar escritos con el día de inicio del borrador (`null` si el día no es válido: entonces solo se pide el entero).
 * El error va siempre en este campo, aunque se haya movido el día, como `campos[diasParaPagar]` de la API (UX-W1-2).
 */
export function diasParaPagarValido(texto: string, dia: number | null): { valor: number } | { error: string } {
  if (!/^\d+$/.test(texto.trim())) return { error: 'Escribe un entero, 0 o más.' }
  const n = Number(texto)
  if (dia !== null && dia + n > TOPE_DIA_MAS_DIAS) return { error: `Con el día de inicio ${dia}, son máximo ${TOPE_DIA_MAS_DIAS - dia} días para pagar.` }
  return { valor: n }
}

/** Máximo de días para pagar con el día D (atributo `max` del campo). */
export const maximoDiasParaPagar = (dia: number) => TOPE_DIA_MAS_DIAS - dia

const dosDigitos = (n: number) => String(n).padStart(2, '0')

/** Ayuda del periodo; el ejemplo usa el periodo en curso de la privada ("AAAA-MM", de la API). */
export function textoPeriodo(dia: number, periodoEnCurso: string): string {
  if (dia === 1) return 'Cada periodo es un mes de calendario.'
  const inicio = `${periodoEnCurso}-${dosDigitos(dia)}`
  const fin = `${sumarMeses(periodoEnCurso, 1)}-${dosDigitos(dia)}`
  return `Cada periodo va del ${dia} al ${dia} del mes siguiente y lleva el nombre del mes en que empieza. Por ejemplo, ${formatoMes(periodoEnCurso)} va del ${formatoFecha(inicio)} al ${formatoFecha(fin)}.`
}

/** Día del periodo en que es el corte: D + N + 1. */
const diaDeCorte = (dias: number, dia: number) => dia + dias + 1

const conDias = (dias: number) => `Con ${dias} ${dias === 1 ? 'día' : 'días'} para pagar`

/** Ayuda de los días para pagar (UX-W1-4.2). Con gracia, la ventana ya no es "debe el periodo en curso": solo se da el día del corte. */
export function textoDiasParaPagar(dias: number, dia: number, gracia: number): string {
  const corte = diaDeCorte(dias, dia)
  if (gracia >= 1) return dias === 0 ? `Sin días para pagar, el corte es el día ${corte} de cada periodo.` : `${conDias(dias)}, el corte es el día ${corte} de cada periodo.`
  if (dias === 0) return `Sin días para pagar, quien no pagó el periodo que empezó el ${dia} sale de la carga el ${corte}.`
  const ventana = dias === 1 ? `El ${dia + 1}` : `Del ${dia + 1} al ${dia + dias}`
  return `${conDias(dias)}, quien no pagó el periodo que empezó el ${dia} sale de la carga el ${corte}. ${ventana} debe el periodo, pero sigue en la carga.`
}

/** Ayuda de los meses de gracia (UX-W1-4.3): el corte sale de `suspendeEl` = día 1 de P + g + 1, más D + N (D-1). */
export function textoGracia(gracia: number, dia: number, dias: number): string {
  const corte = diaDeCorte(dias, dia)
  if (gracia === 0) return `Sin meses de gracia: en el corte del ${corte} sale quien deba el periodo en curso.`
  const uno = gracia === 1
  return `Con ${gracia} ${uno ? 'mes' : 'meses'} de gracia, en el corte del ${corte} sale quien deba más de ${gracia} ${uno ? 'periodo' : 'periodos'}, contando el que empezó el ${dia}. Quien deba hasta ${gracia} sigue en la carga.`
}

export const textoAviso = (dias: number, dia: number): string =>
  `Con ${dias} días de aviso, un TAG que vence el día ${dia} o en los próximos ${dias} días se marca como próximo a vencer; en pantalla sigue «Al corriente».`

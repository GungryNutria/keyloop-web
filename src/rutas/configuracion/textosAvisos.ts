import { formatoMes } from '../../lib/formato'

// Spec 021 (T-5, D-2 y D-8 de docs/diseno/021/spec/021-recordatorios.md): la tarjeta «Avisos por WhatsApp» de Configuración › Cobranza.
// Lógica pura: cambios, validación y el ejemplo de fechas con el periodo en curso. El vencimiento es el día D del periodo y el último
// día para pagar es D + N (spec 017, D-1).

export interface ValoresAvisos {
  recordatoriosActivos: boolean
  recordatoriosHora: number
  avisoVenceDias: number
  avisoPlazoActivo: boolean
  avisoPlazoDias: number
}

export const HORAS = Array.from({ length: 15 }, (_, i) => i + 6)
export const textoHora = (hora: number) => `${hora}:00`

export const VENCE_MAXIMO = 10

const CAMPOS: { clave: keyof ValoresAvisos; etiqueta: string }[] = [
  { clave: 'recordatoriosActivos', etiqueta: 'Enviar avisos' },
  { clave: 'recordatoriosHora', etiqueta: 'Hora de envío' },
  { clave: 'avisoVenceDias', etiqueta: 'Avisar días antes del vencimiento' },
  { clave: 'avisoPlazoActivo', etiqueta: 'Segundo aviso' },
  { clave: 'avisoPlazoDias', etiqueta: 'Días antes del último día para pagar' },
]

export interface CambioDeAvisos {
  clave: keyof ValoresAvisos
  etiqueta: string
  antes: string
  despues: string
}

const legible = (clave: keyof ValoresAvisos, v: number | boolean): string =>
  typeof v === 'boolean' ? (v ? 'encendido' : 'apagado') : clave === 'recordatoriosHora' ? textoHora(v) : String(v)

/** Lo que cambia del guardado al borrador, en el orden de la tarjeta, con los valores ya escritos para la confirmación. */
export function cambiosDeAvisos(guardado: ValoresAvisos, borrador: ValoresAvisos): (CambioDeAvisos & { valor: number | boolean })[] {
  return CAMPOS.filter((c) => guardado[c.clave] !== borrador[c.clave]).map((c) => ({
    ...c, antes: legible(c.clave, guardado[c.clave]), despues: legible(c.clave, borrador[c.clave]), valor: borrador[c.clave],
  }))
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** Días antes del vencimiento: entero de 1 a 10. */
export function venceDiasValido(texto: string): { valor: number } | { error: string } {
  const n = /^\d+$/.test(texto.trim()) ? Number(texto) : null
  return n !== null && n >= 1 && n <= VENCE_MAXIMO ? { valor: n } : { error: `Escribe de 1 a ${VENCE_MAXIMO} días.` }
}

/** Días antes del último día para pagar: de 1 a los días para pagar de la privada. */
export function plazoDiasValido(texto: string, diasParaPagar: number): { valor: number } | { error: string } {
  if (diasParaPagar < 1) return { error: 'Sin días para pagar no hay segundo aviso.' }
  const n = /^\d+$/.test(texto.trim()) ? Number(texto) : null
  return n !== null && n >= 1 && n <= diasParaPagar ? { valor: n } : { error: `Escribe de 1 a ${plural(diasParaPagar, 'día', 'días')}.` }
}

export const ayudaPlazo = (diasParaPagar: number) =>
  diasParaPagar < 1 ? 'Sin días para pagar no hay segundo aviso.' : `De 1 a ${plural(diasParaPagar, 'día', 'días')} (tus días para pagar).`

const DIAS_SEMANA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const

/** Un día del calendario, en UTC para que nunca se corra por la zona del navegador. */
function dia(periodo: string, diaDelMes: number, desplazamiento: number): Date {
  const [anio, mes] = periodo.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(anio, mes - 1, diaDelMes + desplazamiento))
}

/** "sáb 12 dic" (sin año: el ejemplo ya nombra el periodo). */
export const fechaDelEjemplo = (d: Date) => `${DIAS_SEMANA[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`

export interface Ejemplo {
  /** "Ejemplo con dic 2026, que vence el mar 15 dic: el primer aviso sale el" */
  antesPrimero: string
  /** "sáb 12 dic a las 9:00" (en negritas) */
  primero: string
  /** ", 3 días antes, a quien tenga un TAG o la casa que vence ese periodo." */
  despuesPrimero: string
  /** "Con 9 días para pagar, su último día es el jue 24 dic." más lo del segundo aviso. */
  antesSegundo: string
  segundo: string | null
  despuesSegundo: string
}

/** El ejemplo de fechas de la tarjeta (D-2), con el periodo en curso ("AAAA-MM") y los valores del borrador. */
export function ejemploDeAvisos(v: ValoresAvisos, c: { periodoEnCurso: string; diaInicioPeriodo: number; diasParaPagar: number }): Ejemplo {
  const vence = dia(c.periodoEnCurso, c.diaInicioPeriodo, 0)
  const ultimo = dia(c.periodoEnCurso, c.diaInicioPeriodo, c.diasParaPagar)
  const hora = textoHora(v.recordatoriosHora)
  const base = {
    antesPrimero: `Ejemplo con ${formatoMes(c.periodoEnCurso)}, que vence el ${fechaDelEjemplo(vence)}: el primer aviso sale el`,
    primero: `${fechaDelEjemplo(dia(c.periodoEnCurso, c.diaInicioPeriodo, -v.avisoVenceDias))} a las ${hora}`,
    despuesPrimero: `, ${plural(v.avisoVenceDias, 'día', 'días')} antes, a quien tenga un TAG o la casa que vence ese periodo.`,
  }
  const conDias = `Con ${plural(c.diasParaPagar, 'día', 'días')} para pagar, su último día es el ${fechaDelEjemplo(ultimo)}.`
  if (!v.avisoPlazoActivo || c.diasParaPagar < 1) {
    return { ...base, antesSegundo: `${conDias} Sin segundo aviso: después del primero ya no se le escribe.`, segundo: null, despuesSegundo: '' }
  }
  return {
    ...base,
    antesSegundo: `${conDias} Quien siga sin pagar recibe el segundo aviso el`,
    segundo: `${fechaDelEjemplo(dia(c.periodoEnCurso, c.diaInicioPeriodo, c.diasParaPagar - v.avisoPlazoDias))} a las ${hora}`,
    despuesSegundo: `, ${plural(v.avisoPlazoDias, 'día', 'días')} antes.`,
  }
}

/** Las 2 plantillas de utilidad (D-8, decisión 2 del Chief: «Paga en la caja de tu privada»), con los datos del ejemplo. */
export const PLANTILLAS = {
  vence: {
    titulo: 'Aviso de vencimiento',
    cuando: (dias: number) => `${plural(dias, 'día', 'días')} antes de que venza el periodo.`,
    encabezado: 'Aviso de pago',
    lineas: ['Tu pago vence el', 'Puedes pagar hasta el', 'Total:'],
    total: 'lo del periodo que vence',
  },
  plazo: {
    titulo: 'Aviso de último día',
    cuando: (dias: number) => `${plural(dias, 'día', 'días')} antes del último día para pagar, si sigue sin pagar.`,
    encabezado: 'Último día para pagar',
    lineas: ['Tu pago venció el', 'Tu último día para pagar es el', 'Total pendiente:'],
    total: 'todo lo que debe',
  },
} as const

export const CIERRE_PLANTILLA = ['Paga en la caja de tu privada.', 'Para dejar de recibirlos, pídelo en caja o en el portal.'] as const

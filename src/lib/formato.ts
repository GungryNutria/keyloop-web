// Formatos de DESIGN.md (Tono del microcopy): moneda `$1,500.00`, fechas `5 dic 2026` y meses `dic 2026`, siempre con año.
// Los montos llegan de la API en centavos enteros; las fechas y los meses, como texto ISO.

export const ZONA_POR_OMISION = 'America/Monterrey'

const DIAS_SEMANA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const

const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })

export function formatoMoneda(centavos: number): string {
  if (!Number.isSafeInteger(centavos)) throw new RangeError(`Los centavos deben ser un entero: ${centavos}`)
  return moneda.format(centavos / 100)
}

/** Con signo explícito (ajustes y efectos en la caja, spec 011): `+$45.50`, `-$600.00` y `$0.00` (sin signo en cero). */
export function formatoMonedaConSigno(centavos: number): string {
  return centavos > 0 ? `+${formatoMoneda(centavos)}` : formatoMoneda(centavos)
}

function nombreMes(mes: number): string {
  const nombre = MESES[mes - 1]
  if (nombre === undefined) throw new RangeError(`Mes fuera de rango: ${mes}`)
  return nombre
}

// Fecha sin hora ("2026-12-05"): no pasa por zona horaria, para que nunca se corra un día.
function partesDeFecha(iso: string): { anio: number; mes: number; dia: number } {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(iso)
  if (!m) throw new RangeError(`Fecha ISO inválida: ${iso}`)
  return { anio: Number(m[1]), mes: Number(m[2]), dia: Number(m[3] ?? 1) }
}

/** "2026-12-05" → "5 dic 2026". */
export function formatoFecha(iso: string): string {
  const { anio, mes, dia } = partesDeFecha(iso)
  return `${dia} ${nombreMes(mes)} ${anio}`
}

/** "2026-12-14" → "lun 14 dic 2026" (encabezados de día, spec 010). El día de la semana sale de la fecha, sin zona. */
export function formatoFechaConDia(iso: string): string {
  const { anio, mes, dia } = partesDeFecha(iso)
  return `${DIAS_SEMANA[new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()]} ${formatoFecha(iso)}`
}

/** "2026-12" o "2026-12-01" → "dic 2026". */
export function formatoMes(iso: string): string {
  const { anio, mes } = partesDeFecha(iso)
  return `${nombreMes(mes)} ${anio}`
}

/** "2026-10" o "2026-10-01" → "oct" (etiquetas de la gráfica de gasto por mes, spec 012). */
export function mesAbreviado(iso: string): string {
  return nombreMes(partesDeFecha(iso).mes)
}

/**
 * Un decimal en porcentajes y promedios (H-8, D-3 de la spec 012). La API ya redondeó a décimas enteras; aquí solo se escribe,
 * para que el redondeo pase una sola vez. 449 → "44.9 %"; `null` (total en 0, sin dividir entre cero) → "—".
 */
export function formatoPorcentaje(decimas: number | null): string {
  return decimas === null ? '—' : `${formatoDecimas(decimas)} %`
}

/** Un promedio en décimas enteras con un decimal: 24 → "2.4", 0 → "0.0". */
export function formatoDecimas(decimas: number): string {
  if (!Number.isSafeInteger(decimas)) throw new RangeError(`Las décimas deben ser un entero: ${decimas}`)
  const signo = decimas < 0 ? '-' : ''
  const n = Math.abs(decimas)
  return `${signo}${Math.floor(n / 10)}.${n % 10}`
}

/**
 * Adeudo anterior de un TAG (SPEC 005, R-7): "sep–nov 2026 (3 meses)", "sep 2026 (1 mes)" o, si cruza de año,
 * "nov 2026–ene 2027 (3 meses)". La raya es U+2013.
 */
export function formatoAdeudo({ desde, hasta, meses }: { desde: string; hasta: string; meses: number }): string {
  const a = partesDeFecha(desde)
  const b = partesDeFecha(hasta)
  const rango = a.anio === b.anio && a.mes === b.mes ? formatoMes(desde)
    : a.anio === b.anio ? `${nombreMes(a.mes)}–${formatoMes(hasta)}` : `${formatoMes(desde)}–${formatoMes(hasta)}`
  return `${rango} (${meses} ${meses === 1 ? 'mes' : 'meses'})`
}

const numero = new Intl.NumberFormat('es-MX')

/** Conteo con separador de miles: 1284 → "1,284". */
export const formatoNumero = (n: number): string => numero.format(n)

/** Rango de meses con su largo (SPEC 015): "mar 2022–nov 2026 (57 meses)", con el mismo formato que `formatoAdeudo`. */
export function formatoRangoMeses(desde: string, hasta: string): string {
  const a = partesDeFecha(desde)
  const b = partesDeFecha(hasta)
  const meses = (b.anio - a.anio) * 12 + b.mes - a.mes + 1
  if (meses < 1) throw new RangeError(`Rango de meses invertido: ${desde} a ${hasta}`)
  return formatoAdeudo({ desde, hasta, meses })
}

/** Un instante con zona (p. ej. el `creadoEn` de un ticket) → "5 dic 2026, 14:30" en la zona de la privada. */
export function formatoFechaHora(instante: string | Date, zona: string = ZONA_POR_OMISION): string {
  const fecha = typeof instante === 'string' ? new Date(instante) : instante
  if (Number.isNaN(fecha.getTime())) throw new RangeError(`Instante inválido: ${String(instante)}`)
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: zona,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(fecha)
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? ''
  return `${valor('day')} ${nombreMes(Number(valor('month')))} ${valor('year')}, ${valor('hour')}:${valor('minute')}`
}

/** Día y mes sin año ("19 dic") de un instante, en la zona de la privada (devoluciones a la tarjeta, T-0 019). */
export function formatoFechaCorta(instante: string | Date, zona: string = ZONA_POR_OMISION): string {
  return formatoFechaHora(instante, zona).split(', ')[0]!.replace(/ \d{4}$/, '')
}

/** Solo la hora ("14:30") de un instante, en la zona de la privada. */
export function formatoHora(instante: string | Date, zona: string = ZONA_POR_OMISION): string {
  return formatoFechaHora(instante, zona).split(', ')[1]!
}

/**
 * Lee un monto escrito en un campo: acepta `50`, `50.00`, `$50.00` y `$1,500.5` (AC-UX-16) y devuelve
 * centavos enteros, o `null` si no es un monto válido (letras, más de dos decimales, negativo).
 */
export function leerMonto(texto: string): number | null {
  const limpio = texto.trim().replace(/^\$\s*/, '').replace(/,/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return null
  const [enteros, decimales = ''] = limpio.split('.')
  return Number(enteros) * 100 + Number(decimales.padEnd(2, '0'))
}

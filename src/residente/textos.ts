import { ErrorDeApi } from '../api/errores'
import type { components } from '../api/tipos'
import { formatoMes, formatoRangoMeses } from '../lib/formato'

// Lógica pura del portal del residente (spec 020, F1): formatos, frases de estatus y estados de la entrada.

export type TagResidente = components['schemas']['TagResidenteDto']
export type ConceptoAdeudo = components['schemas']['ConceptoAdeudoDto']

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const

/**
 * Los 10 dígitos de un celular de México, como los acepta la API (`normalizarCelularMx`): admite espacios, guiones, paréntesis y la
 * lada `52`, `+52` o `521`. `null` si no son 10 dígitos.
 */
export function normalizarCelular(texto: string): string | null {
  const d = texto.replace(/[\s\-().+]/g, '')
  if (!/^\d+$/.test(d)) return null
  const sinLada = d.length === 13 && d.startsWith('521') ? d.slice(3) : d.length === 12 && d.startsWith('52') ? d.slice(2) : d
  return /^\d{10}$/.test(sinLada) ? sinLada : null
}

/** "5512345678" → "55 1234 5678". Otra cosa se deja como vino. */
export function formatoCelular(celular: string): string {
  return /^\d{10}$/.test(celular) ? `${celular.slice(0, 2)} ${celular.slice(2, 6)} ${celular.slice(6)}` : celular
}

/** "2026-12-25" → "25 dic" (el último día para pagar, dentro del periodo en curso). */
export function fechaCorta(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  const mes = m ? MESES[Number(m[2]) - 1] : undefined
  if (!m || !mes) throw new RangeError(`Fecha ISO inválida: ${iso}`)
  return `${Number(m[3])} ${mes}`
}

/**
 * Los meses de un concepto, cortos para el desglose: "dic 2026", "oct, nov y dic 2026" (hasta 3 del mismo año) o, si son más o cruzan
 * de año, el rango con su largo ("nov 2026–ene 2027 (3 meses)").
 */
export function mesesDelConcepto({ desdeMes, hastaMes }: Pick<ConceptoAdeudo, 'desdeMes' | 'hastaMes'>): string {
  if (desdeMes === hastaMes) return formatoMes(desdeMes)
  const [a1, m1] = desdeMes.split('-').map(Number) as [number, number]
  const [a2, m2] = hastaMes.split('-').map(Number) as [number, number]
  const n = (a2 - a1) * 12 + m2 - m1 + 1
  if (a1 !== a2 || n > 3) return formatoRangoMeses(desdeMes, hastaMes)
  const nombres = Array.from({ length: n }, (_, i) => MESES[m1 - 1 + i])
  return `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)} ${a1}`
}

/** D1 del Chief: quien debe el periodo en curso dentro de sus días para pagar. "Paga dic 2026 a más tardar el 25 dic". */
export function avisoDePago(c: Pick<ConceptoAdeudo, 'desdeMes' | 'hastaMes' | 'ultimoDiaPago'>): string | null {
  return c.ultimoDiaPago ? `Paga ${mesesDelConcepto(c)} a más tardar el ${fechaCorta(c.ultimoDiaPago)}` : null
}

/** La frase de estatus de un TAG: qué pasa en la pluma y qué hacer. El concepto es lo que debe ese TAG (si debe). */
export function fraseDelTag(t: Pick<TagResidente, 'estadoAdmin' | 'estadoCobranza' | 'pagadoHasta' | 'sinCobro' | 'suspendido'>, concepto?: ConceptoAdeudo): string | null {
  // Un TAG que la caja todavía no activa no abre, esté como esté su cobranza.
  if (t.estadoAdmin === 'pendiente_activar') return 'Aún no abre la pluma. Acércate a la caja.'
  if (t.suspendido?.vigente) return 'No abre la pluma ni genera cobro mientras esté suspendido.'
  if (t.sinCobro) return null
  switch (t.estadoCobranza) {
    case 'SUSPENDER':
      return 'No abre la pluma. Paga para reactivarlo.'
    case 'MOROSO': {
      const aviso = concepto ? avisoDePago(concepto) : null
      return aviso ? `Abre la pluma. ${aviso}.` : 'Abre la pluma.'
    }
    case 'SIN_PAGO':
      return 'Aún no tiene pagos. Acércate a la caja.'
    default:
      return t.pagadoHasta ? `Abre la pluma. Pagado hasta ${formatoMes(t.pagadoHasta)}.` : 'Abre la pluma.'
  }
}

/** "0002 7781": el número del TAG en grupos de 4, como en la tarjeta física. */
export const numeroDeTag = (n: string): string => (/^\d{8}$/.test(n) ? `${n.slice(0, 4)} ${n.slice(4)}` : n)

const METODOS: Record<string, string> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia', en_linea: 'En línea' }
export const textoDeMetodo = (m: string): string => METODOS[m] ?? m

/** "Ana López Ruiz" → "Ana". */
export const primerNombre = (nombre: string): string => nombre.trim().split(/\s+/)[0] ?? nombre

/** Reglas de la contraseña (REQ-R21, las mismas que valida la API). */
export function reglasDeContrasena(c: string) {
  return { largo: c.length >= 8 && c.length <= 128, numero: /\d/.test(c) }
}

/** El límite de intentos con contraseña (429, spec 031): hasta cuándo (ms) y su texto, sin el mensaje de la API. */
export interface LimiteDeIntentos { hasta: number | null; texto: string }

export const esLimiteDeIntentos = (error: unknown): boolean => error instanceof ErrorDeApi && error.estado === 429

/** Los topes por red duran hasta 24 horas: pasada una hora, la hora sola engaña (puede ser la de mañana). */
const UNA_HORA = 3600
export const MAS_TARDE = 'Intenta de nuevo más tarde o pide ayuda en la caja.'

export function limiteDeIntentos(error: unknown, ahora: Date = new Date()): LimiteDeIntentos | null {
  if (!(error instanceof ErrorDeApi) || error.estado !== 429) return null
  const s = error.error.detalles?.reintentarEnSegundos
  if (typeof s !== 'number') return { hasta: null, texto: 'Espera unos minutos y vuelve a intentar.' }
  // Sin `hasta`, el botón no se frena: desde otra red (sus datos en vez del WiFi de la caja) sí puede pasar.
  if (s > UNA_HORA) return { hasta: null, texto: MAS_TARDE }
  const hasta = ahora.getTime() + s * 1000
  return { hasta, texto: `Podrás intentar de nuevo a las ${horaLocal(new Date(hasta))}.` }
}

export const NO_COINCIDEN = 'Las contraseñas no coinciden.'

export const mensajeDe = (e: unknown): string => (e instanceof ErrorDeApi ? e.message : 'Algo salió mal. Reintenta.')

/** El mensaje de la API para un campo (400 `VALIDACION`), si lo trae. */
export const errorDeCampo = (e: unknown, campo: string): string | undefined =>
  e instanceof ErrorDeApi ? e.error.campos?.find((c) => c.campo === campo)?.mensaje : undefined

/** Qué muestra la pantalla del código según el error de la API. */
export type EstadoDelCodigo =
  | { tipo: 'incorrecto'; mensaje: string }
  /** El código ya no sirve (agotado, vencido o sin código): se pide uno nuevo. */
  | { tipo: 'sinCodigo'; mensaje: string }
  /** La espera entre códigos (1 cada 60 s): el código que llegó sigue sirviendo; "Reenviar" cuenta los segundos. */
  | { tipo: 'espera'; segundos: number }
  /** Límite de envíos por hora o por día: "Podrás pedir otro a las 18:40". */
  | { tipo: 'limite'; mensaje: string; hora: string | null }
  /** WhatsApp no salió (502 ENVIO_FALLIDO) u otro error: su propio mensaje. */
  | { tipo: 'error'; mensaje: string }

const horaLocal = (fecha: Date) =>
  new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(fecha)

/** Segundos entre un código y el siguiente (límite de la API). */
export const ESPERA_ENTRE_CODIGOS = 60

export function estadoDelCodigo(error: unknown, ahora: Date = new Date()): EstadoDelCodigo {
  if (!(error instanceof ErrorDeApi)) return { tipo: 'error', mensaje: 'Algo salió mal. Reintenta.' }
  const { codigo, mensaje, detalles } = error.error
  switch (codigo) {
    case 'CODIGO_INCORRECTO':
      return { tipo: 'incorrecto', mensaje }
    case 'CODIGO_AGOTADO':
    case 'CODIGO_VENCIDO':
    case 'SIN_CODIGO':
    case 'VERIFICACION_INVALIDA':
      return { tipo: 'sinCodigo', mensaje }
    case 'DEMASIADOS_ENVIOS':
    case 'DEMASIADOS_INTENTOS': {
      const s = typeof detalles?.reintentarEnSegundos === 'number' ? detalles.reintentarEnSegundos : null
      // 60 s o menos en un envío es la espera entre códigos, no el límite por hora (la API usa el mismo 429).
      if (codigo === 'DEMASIADOS_ENVIOS' && s !== null && s <= ESPERA_ENTRE_CODIGOS) return { tipo: 'espera', segundos: s }
      return { tipo: 'limite', mensaje, hora: s === null ? null : horaLocal(new Date(ahora.getTime() + s * 1000)) }
    }
    default:
      return { tipo: 'error', mensaje }
  }
}

/** "0:42": la cuenta regresiva de "Reenviar código". */
export function cuentaRegresiva(segundos: number): string {
  const s = Math.max(0, Math.ceil(segundos))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * La línea de la tarjeta «Avisos» del Perfil (spec 021, D-7). Los avisos por WhatsApp siguen apagados (spec 055): se guarda el permiso, sin prometer
 * ninguno.
 */
export function textoDeAvisos(acepta: boolean, celular: string | null): string {
  if (!celular) return 'Sin celular registrado. Para recibirlos, acércate a la caja.'
  return acepta ? 'Guardamos tu permiso. Todavía no enviamos avisos.' : 'Todavía no enviamos avisos. Puedes dejar tu permiso desde ahora.'
}

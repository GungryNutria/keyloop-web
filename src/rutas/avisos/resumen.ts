import type { components } from '../../api/tipos'
import { formatoHora } from '../../lib/formato'

// Spec 021 (T-5, D-6 de docs/diseno/021/spec/021-recordatorios.md): el resumen diario de avisos en Caja. Lógica pura, sin React.

export type Resumen = components['schemas']['ResumenRecordatoriosDto']
export type Pendiente = components['schemas']['PendienteRecordatorioDto']

/** Igual que `MAX_INTENTOS` del job de keyloop-api: un fallido se intenta hasta 3 veces. */
export const MAX_INTENTOS = 3

/** El cajero no lo ve (`recordatorios.ver`), ni aparece si la privada tiene los avisos apagados o el servidor no tiene WhatsApp. */
export const veResumen = (rol: string, c: { recordatoriosActivos: boolean; recordatoriosDisponibles: boolean }) =>
  (rol === 'supervisor' || rol === 'administrador') && c.recordatoriosActivos && c.recordatoriosDisponibles

/** "09:05" → "9:05", como en las maquetas. */
const hora = (instante: string, zona: string) => formatoHora(instante, zona).replace(/^0(\d)/, '$1')

export type Estado = { tipo: 'pendiente'; texto: string } | { tipo: 'nada'; texto: string } | { tipo: 'corrida'; encabezado: string }

/** Maquetas 11 y 12: antes de la corrida, una corrida sin nadie a quien avisar, o el encabezado con las horas. */
export function estadoDelResumen(r: Resumen, horaDeEnvio: number, zona: string): Estado {
  if (!r.corrida) return { tipo: 'pendiente', texto: `Hoy salen a las ${horaDeEnvio}:00.` }
  const total = r.enviados + r.fallidos + r.inciertos + r.sinCelular + r.noAceptan + r.pendientes.length
  if (total === 0) return { tipo: 'nada', texto: 'Hoy no tocaba avisar a nadie.' }
  const inicio = hora(r.corrida.iniciadaEn, zona)
  const verbo = r.corrida.terminadaEn ? 'Salieron' : 'Empezaron a salir'
  return { tipo: 'corrida', encabezado: `${verbo} a las ${inicio} · actualizado ${hora(r.corrida.actualizadaEn, zona)}` }
}

/** Decisión 3 del Chief: «aviso de último día». */
export const textoAviso = (tipo: Pendiente['tipo']) => (tipo === 'vence' ? 'Vencimiento' : 'Último día')

/** Qué pasó, en palabras de la caja. `error` es el código que guardó el job (`400 (meta 131026)`, `429`, `timeout`, `red`, `celular`…). */
export function quePaso(p: Pendiente): string {
  if (p.estado === 'incierto') return 'Meta no respondió a tiempo.'
  const e = p.error ?? ''
  if (e.includes('131026')) return 'El número no tiene WhatsApp.'
  if (e === 'celular') return 'El celular no es válido.'
  if (e.startsWith('429')) return 'Meta pidió esperar.'
  return 'Meta rechazó el envío.'
}

export function textoReintento(p: Pendiente): string {
  if (p.estado === 'incierto') return 'No se reintenta, para no mandarlo dos veces.'
  if (p.seReintenta) return `${p.intentos} de ${MAX_INTENTOS}: se reintenta en la siguiente hora.`
  return `${p.intentos} de ${MAX_INTENTOS}: ya no se reintenta. Revisa el teléfono.`
}

/** La API manda `••• ••• 4410`; la maqueta, `•••• 4410`. */
export const celularDelPendiente = (celular: string) => celular.replace(/^[•\s]+/, '•••• ')

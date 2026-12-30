import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { enDuda } from '../../lib/accionDirecta'
import { formatoFechaHora, formatoHora } from '../../lib/formato'
import type { BorradorAlta } from '../alta/datos'
import { diaDe } from '../documentos/textos'

// Spec 051 (docs/diseno/051, sección A): el pre-registro que llena la persona en su celular, visto desde la caja. Sin DOM.

type Esquemas = components['schemas']
export type TipoPre = Esquemas['CrearPreRegistroDto']['tipo']
export type Creado = Esquemas['PreRegistroCreadoDto']
export type Estado = Esquemas['EstadoPreRegistroDto']
export type Retomado = Esquemas['PreRegistroRetomadoDto']

/** Quien no se firma no se pre-registra: visita programada y personal especial se dan de alta por caja. */
export const TIPOS_PRE: readonly TipoPre[] = ['residente', 'proveedor', 'escolar']
export const seLlenaEnCelular = (tipo: string): tipo is TipoPre => (TIPOS_PRE as readonly string[]).includes(tipo)

/** Tope de la API; el alta por caja no tiene. */
export const MAX_VEHICULOS = 10
export const TOPE_VEHICULOS = `Un pre-registro lleva ${MAX_VEHICULOS} vehículos como máximo. Los demás se agregan después, en su ficha.`

/** Lo que la caja sabe de un pre-registro en pantalla. El token solo está recién creado: al recargar o volver ya no se puede saber. */
export type EnPantalla = Pick<Creado, 'id' | 'tipo' | 'unidad' | 'venceEn'> & { token: string | null; correoDisponible?: boolean }

/** El `state` de `/alta` con un QR en pantalla: solo su id, que la API vuelve a comprobar. */
export interface EstadoDelQr { qr: string }
export const qrDe = (state: unknown): string | null => { const q = (state as Partial<EstadoDelQr> | null)?.qr; return typeof q === 'string' && q ? q : null }

const con = (e: unknown, codigo: string) => (e instanceof ErrorDeApi && e.error.codigo === codigo ? e.error.detalles ?? {} : null)
const nombreDe = (x: unknown): string | null => { const n = (x as { nombre?: unknown } | null | undefined)?.nombre; return typeof n === 'string' && n ? n : null }

/** 409 `PRE_REGISTRO_PERDIDO`: esta sesión ya no lo tiene y no se guardó nada. */
export interface Perdida { motivo: 'OTRA_CAJA' | 'OTRA_SESION' | 'SIN_TOMAR'; por: string | null }
export function perdidaDe(e: unknown): Perdida | null {
  const d = con(e, 'PRE_REGISTRO_PERDIDO')
  if (!d) return null
  return { motivo: d.motivo === 'OTRA_SESION' || d.motivo === 'SIN_TOMAR' ? d.motivo : 'OTRA_CAJA', por: nombreDe(d.tomadoPor) }
}
export function textoDePerdida(p: Perdida): { titulo: string; texto: string } {
  // Lo capturado aquí vive en esta pestaña y se borra al salir, a las 2 horas o al empezar otra alta: no se promete.
  const siSigues = 'Al retomarlo revisa los TAGs, la nota y la factura: quizá haya que capturarlos otra vez.'
  if (p.motivo === 'OTRA_SESION') return { titulo: 'Este pre-registro se abrió en otro equipo con tu usuario.', texto: `Aquí ya no se guarda. Para seguir aquí, retómalo otra vez con su código. ${siSigues}` }
  if (p.motivo === 'SIN_TOMAR') return { titulo: 'Este pre-registro ya no está abierto en esta caja.', texto: `Retómalo otra vez con su código. ${siSigues}` }
  return { titulo: 'Otra caja tomó este pre-registro.', texto: `Lo tiene ${p.por ?? 'otra persona'}. Aquí ya no se guarda.` }
}

/** 409 `PRE_REGISTRO_TOMADO` al retomarlo: quién lo tiene y desde cuándo. */
export function tomadoDe(e: unknown): { por: string; desde: string | null } | null {
  const d = con(e, 'PRE_REGISTRO_TOMADO')
  return d && { por: nombreDe(d.por) ?? 'otra persona', desde: typeof d.desde === 'string' ? d.desde : null }
}
/** «desde las 11:32» o, si fue otro día, «desde el 28 dic 2026, 11:32». */
export function desdeCuando(iso: string | null, zona: string | undefined, ahora = new Date()): string {
  if (!iso) return ''
  return diaDe(iso, zona) === diaDe(ahora.toISOString(), zona) ? ` desde las ${formatoHora(iso, zona)}` : ` desde el ${formatoFechaHora(iso, zona)}`
}

/** 429: los segundos que faltan. */
export function esperaDe(e: unknown): number | null {
  const d = con(e, 'DEMASIADOS_INTENTOS')
  return d && (typeof d.reintentarEn === 'number' && d.reintentarEn > 0 ? d.reintentarEn : 300)
}
export const textoDeEspera = (segundos: number): string => { const m = Math.max(1, Math.ceil(segundos / 60)); return `Espera ${m} ${m === 1 ? 'minuto' : 'minutos'} y vuelve a intentar.` }

export const NO_SIRVE = 'Ese código no sirve. Revísalo con la persona. Si pasaron 48 horas, hay que empezar otro.'
export const esCodigoMalo = (e: unknown): boolean => con(e, 'CODIGO_NO_SIRVE') !== null

/** Al confirmar o guardar un pre-registro vencido. */
export const YA_VENCIO = 'Este pre-registro ya venció. No se guardó el alta y no se cobró nada. Hay que empezar otro.'

/** Por qué no se pudo, para decirlo bajo su título. */
export function porQueNo(e: unknown): string {
  const espera = esperaDe(e)
  if (espera !== null) return textoDeEspera(espera)
  return e instanceof ErrorDeApi && e.estado > 0 ? e.message : 'No se pudo conectar. Reintenta.'
}

/** Spec 051 E4: por qué no salió el correo. Sin respuesta, o con un 502, pudo llegar: no se afirma que no. */
export function porQueNoSeEnvio(e: unknown): { titulo: string; texto: string } {
  if (!(e instanceof ErrorDeApi) || enDuda(e)) return { titulo: 'No pudimos confirmar el envío.', texto: 'Pregúntale si le llegó. Si no, revisa que el correo esté bien escrito e intenta otra vez, o usa el QR.' }
  return { titulo: 'No se envió el correo.', texto: porQueNo(e) }
}

export const soloDigitos = (x: string): string => x.replace(/\D/g, '')

/**
 * Lo retomado, como un alta en curso que abre en TAGs. El código no va: solo sirvió para tomarlo. `previo`: lo que esta misma caja ya había capturado de este
 * pre-registro, si lo perdió y lo vuelve a tomar; los TAGs, la nota y la factura no viven en la API.
 */
export function borradorDe(r: Retomado, previo: BorradorAlta | null): BorradorAlta {
  const antes = previo?.preRegistro?.id === r.id ? previo : null
  const vehiculos = r.vehiculos.map((v) => ({ marcaModelo: v.marcaModelo ?? '', placas: v.placas ?? '' }))
  const mismos = JSON.stringify(antes?.vehiculos) === JSON.stringify(vehiculos)
  return {
    tipo: r.tipo, unidad: r.unidad, vehiculos, altaId: r.id, preRegistro: { id: r.id, venceEn: r.venceEn }, paso: 'TAGs',
    d: { nombre: r.nombre ?? '', celular: r.celular ?? '', correo: r.correo ?? '', tenencia: r.tenencia ?? '', razonSocial: r.razonSocial ?? '', puesto: r.puesto ?? '', alumno: r.alumno ?? '', nivel: r.nivel ?? '', escuela: r.escuela ?? '', nota: antes?.d.nota ?? '' },
    // Un TAG apunta a su vehículo por el lugar: si cambiaron, se vuelve a elegir.
    tags: (antes?.tags ?? []).map((t) => (mismos ? t : { ...t, vehiculo: '' })),
    fiscales: antes?.fiscales ?? null,
  }
}

/** De un pre-registro que ya no tiene esta caja: solo lo que se capturó aquí. Lo de la persona se queda en la API, y el vehículo de cada TAG se vuelve a elegir. */
export const soloDeLaCaja = (b: BorradorAlta): BorradorAlta => ({
  tipo: b.tipo, unidad: null, vehiculos: [], altaId: b.altaId, ref: b.ref, preRegistro: b.preRegistro, paso: 'TAGs',
  d: { nota: b.d.nota ?? '' }, tags: b.tags.map((t) => ({ ...t, vehiculo: '' })), fiscales: b.fiscales ?? null,
})

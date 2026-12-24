import type { components } from '../api/tipos'
import { ENTRA_AL_REABRIR } from './accesoPadres'
import { formatoMes } from './formato'
import { aIndice, sumarMeses } from './meses'
import { rangoSinConteo, type Objetivo } from './suspension'

// Spec 036: reanudar solo surte efecto al confirmar el cobro. Reglas y textos sin DOM del diálogo, el cobro y el ticket (docs/diseno/036).

export type Reanuda = components['schemas']['ReanudaDto']
type Adeudo = Reanuda['adeudoPrevio']

export const LARGO_MOTIVO = 300

/** Lo que el diálogo le pasa al cobro en el `state` de la navegación. Nada más se guarda: salir del cobro no cambia nada. */
export type PorReanudar = { tagId: string; motivo: string } | { casa: true; motivo: string }

/** El `state` lo conserva el navegador al recargar. Si falta o no trae motivo no se reanuda: el cobro queda como el de «Cobrar». */
export function leerPorReanudar(x: unknown): PorReanudar | null {
  if (typeof x !== 'object' || x === null) return null
  const { tagId, casa, motivo } = x as Record<string, unknown>
  if (typeof motivo !== 'string' || !motivo.trim()) return null
  if (casa === true) return { casa: true, motivo: motivo.trim() }
  return typeof tagId === 'string' && tagId ? { tagId, motivo: motivo.trim() } : null
}

type Tarifa = Pick<components['schemas']['TarifaDto'], 'mensualResidente' | 'mensualProveedor' | 'mensualPersonalEspecial' | 'cicloEscolar'>

/** Lo que cuesta el servicio de un TAG de ese tipo de titular; $0 = no hay nada que cobrar y se reanuda directo (como la API). */
export function precioDelServicio(tipo: string, t: Tarifa): number {
  switch (tipo) {
    case 'residente': return t.mensualResidente
    case 'proveedor': return t.mensualProveedor
    case 'personal_especial': return t.mensualPersonalEspecial
    case 'escolar': return t.cicloEscolar
    default: return 0
  }
}

/** Los meses que hay que pagar como mínimo para reactivar: hasta el periodo en curso. */
export const minimoParaReanudar = (desdeMes: string, periodoEnCurso: string): number => Math.max(1, aIndice(periodoEnCurso) - aIndice(desdeMes) + 1)

/** Lo que la tira pinta como pagado: lo de antes de suspenderse. Lo pagado de más ya no cuenta. */
export function pagadoAntesDeSuspender({ pagadoHasta, desde }: Pick<Reanuda, 'pagadoHasta' | 'desde'>): string | null {
  if (pagadoHasta === null) return null
  const tope = sumarMeses(desde, -1)
  return aIndice(pagadoHasta) > aIndice(tope) ? tope : pagadoHasta
}

const o = (x: Objetivo) => (x.tipo === 'tag' ? 'o' : 'a')
const nombreDe = (x: Objetivo) => (x.tipo === 'tag' ? `el TAG ${x.numero}` : `la casa ${x.clave}`)
const conMayuscula = (t: string) => t[0]!.toUpperCase() + t.slice(1)
const rangoDe = (a: NonNullable<Adeudo>) => rangoSinConteo(a.desde, a.hasta)

/** Diálogo «Reanudar» (03 a 05 y 20). `directo`: no hay a quién cobrarle y se reactiva desde el diálogo. */
export function textoReanudar(x: Objetivo, { desde, pagadoHasta, adeudoPrevio, periodoEnCurso, escolar = false, directo = false }: Reanuda & { periodoEnCurso: string; escolar?: boolean; directo?: boolean }) {
  const titulo = `Reanudar ${nombreDe(x)}`
  if (directo) return { titulo, fuerte: '', resto: 'Aquí no hay nada que cobrar: se reactiva al darle Reanudar.', nota: null }
  const mes = formatoMes(periodoEnCurso)
  const nota = escolar
    ? { fuerte: 'Se le cobra otra vez el ciclo escolar completo,', resto: 'aunque ya lo haya pagado.' }
    : {
        fuerte: `Se le cobra desde ${mes}, el mes en curso.`,
        resto: ['Los meses suspendidos no se deben.',
          adeudoPrevio && `También se ${adeudoPrevio.meses === 1 ? 'cobra' : 'cobran'} ${rangoDe(adeudoPrevio)}, que debía desde antes de la suspensión.`,
          pagadoHasta !== null && aIndice(pagadoHasta) >= aIndice(desde) && 'Lo que ya había pagado no se toma en cuenta.'].filter(Boolean).join(' '),
      }
  return { titulo, fuerte: `Sigue suspendid${o(x)} hasta que confirmes el cobro.`, resto: 'Si sales sin cobrar, no cambia nada.', nota }
}

/** Nota de la tarjeta en el cobro (06, 07, 09 y 21). */
export function notaDelCobro(x: Objetivo, adeudo: Adeudo, periodoEnCurso: string, escolar = false): { fuerte: string; resto: string; detalle: string | null } {
  const detalle = escolar ? 'Paga otra vez el ciclo escolar completo.'
    : !adeudo ? null
    : `Son ${adeudo.meses + 1} meses: ${rangoDe(adeudo)}, que debía desde antes de la suspensión, y ${formatoMes(periodoEnCurso)}. Para reactivarl${o(x)} hay que ${adeudo.meses === 1 ? 'pagar los dos' : 'pagarlos todos'}.`
  return { fuerte: 'Se reactiva al confirmar.', resto: x.tipo === 'tag' ? 'Si sales sin cobrar, sigue suspendido.' : 'Si sales sin cobrar, la casa sigue suspendida.', detalle }
}

const EN_LA_CARGA = 'en la siguiente carga'
const tagsDeLaCasa = (n: number) => (n === 1 ? 'su TAG entra' : `sus ${n} TAGs entran`)

/** Lo que pasará al confirmar, en el talón. `sinAcceso` (spec 028): padre de familia con el acceso suspendido. */
export function efectoDeReanudar(x: Objetivo, sinAcceso = false): string {
  const entra = x.tipo === 'casa' ? (x.tags > 0 ? ` y ${tagsDeLaCasa(x.tags)} ${EN_LA_CARGA}` : '') : ` y ${sinAcceso ? ENTRA_AL_REABRIR : `entra ${EN_LA_CARGA}`}`
  return `Al confirmar, ${nombreDe(x)} se reactiva${entra}.`
}

/** «El TAG 10000001 sigue suspendido.»: al salir del cobro y al quitarlo del ticket. */
export const sigueSuspendido = (x: Objetivo): string => `${conMayuscula(nombreDe(x))} sigue suspendid${o(x)}.`

/** Aviso al anular el ticket que lo había reactivado (14). */
export const quedoSuspendido = (x: Objetivo): string => `${conMayuscula(nombreDe(x))} quedó suspendid${o(x)}.`

/** Lo que dice el ticket de lo que reactivó (10, 11 y 24). `carga`: a dónde entra; `null` al reabrirlo, porque pudo cambiar. */
export const estabaSuspendido = (x: Objetivo, desde: string, carga: string | null): string =>
  `Estaba suspendid${o(x)} desde ${formatoMes(desde)}${carga ? ` · ${carga}` : ''}`

export const cargaDeLaCasa = (n: number): string | null => (n > 0 ? `${tagsDeLaCasa(n)} ${EN_LA_CARGA}` : null)

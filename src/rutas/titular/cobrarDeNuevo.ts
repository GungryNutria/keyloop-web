import type { components } from '../../api/tipos'
import { sumarMeses } from '../../lib/meses'
import type { Fila } from './Cobro'
import type { Ficha, Propuesta, TicketDetalle } from './datos'
import { TOPE_MESES } from './SelectorMeses'

// Spec 043 (sección 5) y parte B de la 040: con qué abre el cobro que sustituye a un ticket anulado. Lógica pura, sin React.
// Trae lo que llevaba el anulado, con sus mismos meses: con 1 mes, el sistema propondría devolver dinero de más. Los porta tag no se copian.

type Aviso = Propuesta['avisos'][number]
// El openapi.json pierde el `| null` de `repone`: es nulo si el TAG al que reponía ya no está activo.
type Reutilizable = Omit<components['schemas']['TagReutilizableDto'], 'repone'> & { repone: { tagId: string; numero: string } | null }
type Servicio = { esquema: 'mensual'; meses: number } | { esquema: 'anual' } | { esquema: 'ciclo'; vigenteHasta: string | null }

const DEBEN = ['MOROSO', 'SUSPENDER', 'SIN_PAGO']

/** Lo que el ticket cobró por el servicio de un TAG, buscado por cualquiera de sus números (en una reposición, el viejo o el nuevo). */
function servicioDe(t: Pick<TicketDetalle, 'renglones'>, numeros: string[], ids: string[]): Servicio | null {
  const suyos = t.renglones.filter((r) => (r.numero !== null && numeros.includes(r.numero)) || (r.tagId !== null && ids.includes(r.tagId)))
  if (suyos.some((r) => r.tipo === 'anual')) return { esquema: 'anual' }
  const ciclo = suyos.find((r) => r.tipo === 'ciclo')
  if (ciclo) return { esquema: 'ciclo', vigenteHasta: ciclo.vigenteHasta }
  const meses = suyos.filter((r) => r.tipo === 'mensual').reduce((n, r) => n + (r.mesesCubiertos ?? r.cantidad), 0)
  return meses > 0 ? { esquema: 'mensual', meses } : null
}

/** Pone en la fila lo que cobraba el anulado. Si el titular cambió de tipo y ya no le toca ese esquema, se queda lo propuesto. */
function conServicio(f: Fila, s: Servicio | null): Fila {
  if (!s) return f.esquema === 'ciclo' ? f : { ...f, esquema: 'mensual', meses: 0 }
  if (s.esquema === 'ciclo') return f.original === 'ciclo' ? { ...f, vigenteHasta: s.vigenteHasta ?? f.vigenteHasta } : f
  if (f.original === 'ciclo') return f
  if (s.esquema === 'anual') return f.anualidad ? { ...f, esquema: 'anual' } : f
  return { ...f, esquema: 'mensual', meses: Math.min(s.meses, TOPE_MESES) }
}

/** Un TAG al corriente no viene en la propuesta si otro del titular debe: la fila sale de su ficha. */
function filaDeFicha(t: Ficha['tags'][number], tipo: string, hoy: string): Fila {
  const desde = t.pagadoHasta ? sumarMeses(t.pagadoHasta, 1) : hoy
  const escolar = tipo === 'escolar'
  return {
    clave: t.id, tagId: t.id, altaIndice: null, numero: t.numero, estadoActual: t.estadoCobranza, suspensionActual: null, reanuda: null, vencidas: null,
    original: escolar ? 'ciclo' : 'mensual', esquema: escolar ? 'ciclo' : 'mensual', desdeMes: escolar ? null : desde, meses: 0, vigenteHasta: '',
    anualidad: tipo === 'residente' && desde >= hoy ? { desde, hasta: sumarMeses(desde, 11) } : null,
  }
}

export interface PuntoDePartida {
  filas: Fila[]
  /** Id del TAG que se repone → número nuevo. */
  reponiendo: Record<string, string>
  /** Meses de la cuota de la casa que llevaba el anulado; `null` si no la cobraba. */
  mesesCasa: number | null
  avisos: Aviso[]
  /** Los números que canceló la anulación y se pueden usar otra vez aquí. */
  numeros: string[]
  /** Reposiciones que ya no se pueden armar: el TAG anterior dejó de estar activo. */
  sinRearmar: string[]
}

export function puntoDePartida({ anulado, propuestas, avisos, ficha, tipo, hoy, enCasa, nueva }: {
  anulado: Pick<TicketDetalle, 'renglones' | 'tags' | 'tagsReutilizables'>
  /** Las filas de la propuesta de siempre. */
  propuestas: Fila[]
  avisos: Aviso[]
  ficha: Pick<Ficha, 'tags' | 'vehiculos'>
  tipo: string; hoy: string
  /** El titular paga la cuota de su casa: sus TAGs no llevan meses propios. */
  enCasa: boolean
  /** La fila de un TAG nuevo de este titular. */
  nueva: (clave: string, numero: string) => Fila
}): PuntoDePartida {
  const reutilizables = (anulado.tagsReutilizables ?? []) as Reutilizable[]
  const numeros = reutilizables.map((x) => x.numero)
  const noSeCobra = new Set(avisos.map((a) => a.tagId))
  const filaDelTag = (tagId: string): Fila | null => {
    if (enCasa || noSeCobra.has(tagId)) return null
    const enFicha = ficha.tags.find((t) => t.id === tagId)
    return propuestas.find((f) => f.tagId === tagId) ?? (enFicha ? filaDeFicha(enFicha, tipo, hoy) : null)
  }

  const reponiendo: Record<string, string> = {}
  const armadas = new Map<string, Fila>()
  for (const x of reutilizables) {
    if (x.origen !== 'reposicion' || !x.repone) continue
    // En una casa el TAG que se repone está en la lista de la cuota, sin fila propia.
    const fila = filaDelTag(x.repone.tagId)
    if (!fila && !enCasa) continue
    reponiendo[x.repone.tagId] = x.numero
    if (fila) armadas.set(x.repone.tagId, conServicio(fila, servicioDe(anulado, [x.numero, x.repone.numero], [x.tagId, x.repone.tagId])))
  }
  for (const t of anulado.tags) {
    if (!t.tagId || !t.numero || numeros.includes(t.numero) || armadas.has(t.tagId)) continue
    const fila = filaDelTag(t.tagId)
    if (fila) armadas.set(t.tagId, conServicio(fila, servicioDe(anulado, [t.numero], [t.tagId])))
  }
  // De lo demás, solo lo que debe: lo que está al corriente no era parte del anulado.
  const otras = propuestas.filter((f) => f.tagId && !armadas.has(f.tagId) && (f.reanuda || DEBEN.includes(f.estadoActual)))
  const nuevas = reutilizables.filter((x) => x.origen === 'nuevo').map((x, i): Fila => {
    const fila = nueva(`reuso-${i}`, x.numero)
    const vehiculo = ficha.vehiculos.some((v) => v.id === x.vehiculoId) ? x.vehiculoId! : ''
    return { ...(enCasa ? { ...fila, meses: 0 } : conServicio(fila, servicioDe(anulado, [x.numero], [x.tagId]) ?? { esquema: 'mensual', meses: 1 })), nuevo: { vehiculo, marcaModelo: '', placas: '', porta: null } }
  })
  const cuota = anulado.renglones.find((r) => r.tipo === 'cuota_unidad')
  return {
    filas: [...armadas.values(), ...otras].sort((a, b) => a.numero.localeCompare(b.numero)).concat(nuevas),
    reponiendo, numeros,
    mesesCasa: cuota ? cuota.mesesCubiertos ?? cuota.cantidad : null,
    // «Está cancelado» no se dice de un TAG que aquí sí se puede usar.
    avisos: avisos.filter((a) => !numeros.includes(a.numero)),
    sinRearmar: reutilizables.filter((x) => x.origen === 'reposicion' && !Object.values(reponiendo).includes(x.numero)).map((x) => x.numero),
  }
}

/** Con el TAG anterior inactivo no se sabe a quién repone: lo decide quien cobra. */
export const textoSinRearmar = (numero: string): string => `El TAG ${numero} reponía a uno que ya no está activo, así que no viene puesto. Si se le va a dar, agrégalo como TAG nuevo.`

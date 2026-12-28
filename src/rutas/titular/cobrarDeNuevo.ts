import type { components } from '../../api/tipos'
import { sumarMeses } from '../../lib/meses'
import type { Fila } from './Cobro'
import type { Ficha, Propuesta, TicketDetalle } from './datos'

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
  // Sin tope: los 12 meses son solo de «+». Recortar aquí propondría devolver meses que sí se cobraron.
  return { ...f, esquema: 'mensual', meses: s.meses }
}

/** Un TAG al corriente no viene en la propuesta si otro del titular debe: la fila sale de su ficha. */
export function filaDeFicha(t: Ficha['tags'][number], tipo: string, hoy: string): Fila {
  const desde = t.pagadoHasta ? sumarMeses(t.pagadoHasta, 1) : hoy
  const escolar = tipo === 'escolar'
  return {
    clave: t.id, tagId: t.id, altaIndice: null, numero: t.numero, estadoActual: t.estadoCobranza, suspensionActual: null, reanuda: null, vencidas: null,
    original: escolar ? 'ciclo' : 'mensual', esquema: escolar ? 'ciclo' : 'mensual', desdeMes: escolar ? null : desde, meses: 0, vigenteHasta: '',
    anualidad: tipo === 'residente' && desde >= hoy ? { desde, hasta: sumarMeses(desde, 11) } : null,
  }
}

/** `repone` nulo: el TAG anterior ya no está activo. `motivo`: por qué no se cobra el anterior. */
export interface SinRearmar { numero: string; repone: string | null; motivo: Aviso['motivo'] | null }

export interface PuntoDePartida {
  filas: Fila[]
  /** Id del TAG que se repone → número nuevo. */
  reponiendo: Record<string, string>
  /** Meses de la cuota de la casa que llevaba el anulado; `null` si no la cobraba. */
  mesesCasa: number | null
  avisos: Aviso[]
  /** Los números que canceló la anulación y se pueden usar otra vez aquí. */
  numeros: string[]
  /** Reposiciones que no se pueden armar, con el TAG anterior y por qué. */
  sinRearmar: SinRearmar[]
  /** Los porta tag que llevaba el anulado. */
  portaTags: number
  /** Spec 042: en una entrega, lo que el anulado sí cobró (`cobrados` del cobro). En $0.00, el sistema propondría devolver ese dinero. */
  cobrados: Record<string, boolean>
}

export function puntoDePartida({ anulado, propuestas, avisos, ficha, tipo, hoy, enCasa, entrega = false, nueva }: {
  anulado: Pick<TicketDetalle, 'renglones' | 'tags' | 'tagsReutilizables'>
  /** Las filas de la propuesta de siempre. */
  propuestas: Fila[]
  avisos: Aviso[]
  ficha: Pick<Ficha, 'tags' | 'vehiculos'>
  tipo: string; hoy: string
  /** El titular paga la cuota de su casa: sus TAGs no llevan meses propios. */
  enCasa: boolean
  /** Spec 042: no paga mensualidad; sus filas no llevan meses y «sin cobro» no impide nada. */
  entrega?: boolean
  /** La fila de un TAG nuevo de este titular. */
  nueva: (clave: string, numero: string) => Fila
}): PuntoDePartida {
  const reutilizables = (anulado.tagsReutilizables ?? []) as Reutilizable[]
  const numeros = reutilizables.map((x) => x.numero)
  const impedimentos = entrega ? avisos.filter((a) => a.motivo !== 'SIN_COBRO') : avisos
  const noSeCobra = new Set(impedimentos.map((a) => a.tagId))
  const servicio = (f: Fila, s: Servicio | null): Fila => (entrega ? { ...f, esquema: 'mensual', meses: 0 } : conServicio(f, s))
  const filaDelTag = (tagId: string): Fila | null => {
    if (enCasa || noSeCobra.has(tagId)) return null
    const enFicha = ficha.tags.find((t) => t.id === tagId)
    return propuestas.find((f) => f.tagId === tagId) ?? (enFicha ? filaDeFicha(enFicha, tipo, hoy) : null)
  }

  const reponiendo: Record<string, string> = {}
  const sinRearmar: SinRearmar[] = []
  const armadas = new Map<string, Fila>()
  for (const x of reutilizables) {
    if (x.origen !== 'reposicion') continue
    if (!x.repone) { sinRearmar.push({ numero: x.numero, repone: null, motivo: null }); continue }
    // Lo que cubre la casa se repone desde su lista; lo suspendido o con una anulación por autorizar, no.
    const impide = impedimentos.find((a) => a.tagId === x.repone!.tagId && a.motivo !== 'CUBIERTO_POR_CASA')?.motivo
    if (impide) { sinRearmar.push({ numero: x.numero, repone: x.repone.numero, motivo: impide }); continue }
    // En una casa el TAG que se repone está en la lista de la cuota, sin fila propia.
    const fila = filaDelTag(x.repone.tagId)
    if (!fila && !enCasa) { sinRearmar.push({ numero: x.numero, repone: x.repone.numero, motivo: null }); continue }
    reponiendo[x.repone.tagId] = x.numero
    if (fila) armadas.set(x.repone.tagId, servicio(fila, servicioDe(anulado, [x.numero, x.repone.numero], [x.tagId, x.repone.tagId])))
  }
  for (const t of entrega ? [] : anulado.tags) {
    if (!t.tagId || !t.numero || numeros.includes(t.numero) || armadas.has(t.tagId)) continue
    const fila = filaDelTag(t.tagId)
    if (fila) armadas.set(t.tagId, conServicio(fila, servicioDe(anulado, [t.numero], [t.tagId])))
  }
  // De lo demás, solo lo que debe: lo que está al corriente no era parte del anulado.
  const otras = propuestas.filter((f) => f.tagId && !armadas.has(f.tagId) && (f.reanuda || DEBEN.includes(f.estadoActual)))
  const nuevas = reutilizables.filter((x) => x.origen === 'nuevo').map((x, i): Fila => {
    const fila = nueva(`reuso-${i}`, x.numero)
    const vehiculo = ficha.vehiculos.some((v) => v.id === x.vehiculoId) ? x.vehiculoId! : ''
    return { ...(enCasa ? { ...fila, meses: 0 } : servicio(fila, servicioDe(anulado, [x.numero], [x.tagId]) ?? { esquema: 'mensual', meses: 1 })), nuevo: { vehiculo, marcaModelo: '', placas: '', porta: null } }
  })
  const cobrados: Record<string, boolean> = {}
  if (entrega) {
    const cobradas = (tipo: string) => anulado.renglones.filter((r) => r.tipo === tipo && r.importeCentavos > 0)
    // El ticket dice cuántos TAGs nuevos se cobraron, no cuáles: todos cuestan lo mismo.
    const plasticos = cobradas('nuevo_tag').reduce((n, r) => n + r.cantidad, 0)
    for (const f of nuevas.slice(0, plasticos)) cobrados[f.clave] = true
    for (const [tagId, numero] of Object.entries(reponiendo)) if (cobradas('reposicion').some((r) => r.numero === numero)) cobrados[`repone-${tagId}`] = true
  }
  const cuota = anulado.renglones.find((r) => r.tipo === 'cuota_unidad')
  return {
    filas: [...armadas.values(), ...otras].sort((a, b) => a.numero.localeCompare(b.numero)).concat(nuevas),
    reponiendo, numeros, cobrados,
    mesesCasa: cuota ? cuota.mesesCubiertos ?? cuota.cantidad : null,
    // «Está cancelado» no se dice de un TAG que aquí sí se puede usar.
    avisos: avisos.filter((a) => !numeros.includes(a.numero)),
    sinRearmar,
    portaTags: anulado.renglones.filter((r) => r.tipo === 'porta_tag').reduce((n, r) => n + r.cantidad, 0),
  }
}

/** Por qué no viene puesta una reposición. Solo si el TAG anterior ya no está activo tiene sentido dar el otro como nuevo. */
export function textoSinRearmar({ numero, repone, motivo }: SinRearmar): string {
  if (repone === null) return `El TAG ${numero} reponía a uno que ya no está activo, así que no viene puesto. Si se le va a dar, agrégalo como TAG nuevo.`
  const base = `El TAG ${numero} reponía al ${repone}`
  if (motivo === 'SUSPENDIDO') return `${base}, que está suspendido, así que no viene puesto. Primero hay que reactivar el ${repone}.`
  if (motivo === 'ANULACION_PENDIENTE') return `${base}, que tiene una anulación por autorizar, así que no viene puesto. Espera a que se resuelva.`
  return `${base}, que no se puede cobrar aquí, así que no viene puesto. Revisa el ${repone} en la ficha.`
}

/** `puestos`: los que ya trae el cobro (con la promo, cada TAG nuevo lleva el suyo). `null` si no falta ninguno. */
export function textoDePortaTags(folio: number | null, llevaba: number, puestos: number): string | null {
  const faltan = llevaba - puestos
  if (faltan <= 0) return null
  const base = `El ticket ${folio} llevaba ${llevaba} porta ${llevaba === 1 ? 'tag' : 'tags'}; `
  return `${base}${faltan < llevaba ? `${faltan} ` : ''}${faltan === 1 ? 'no viene puesto' : 'no vienen puestos'}.`
}

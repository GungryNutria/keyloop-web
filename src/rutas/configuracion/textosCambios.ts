import type { components } from '../../api/tipos'

// Spec 046: a quién le cambiaría los datos la importación. Sin DOM.

type DeLaApi = components['schemas']['TitularesQueCambianDto']
type PersonaDeLaApi = DeLaApi['lista'][number]
/** `conserva` falta en una API o una vista previa anterior: no se dice nada. */
export type PersonaQueCambia = Omit<PersonaDeLaApi, 'conserva'> & Partial<Pick<PersonaDeLaApi, 'conserva'>>
export type Cambios = Omit<DeLaApi, 'lista'> & { lista: PersonaQueCambia[] }
type Campo = PersonaQueCambia['campos'][number]

const CAMPO: Record<Campo, string> = { nombre: 'Nombre', celular: 'Teléfono', casa: 'Casa', tenencia: 'Tipo de residente', correo: 'Correo', razonSocial: 'Razón social', claveExterna: 'Clave' }
const ORDEN = Object.keys(CAMPO) as Campo[]
const OTRO: Record<PersonaQueCambia['otrosDatos'][number], string> = {
  escuela: 'escuela', puesto: 'puesto', alumno: 'alumno', nivel: 'nivel escolar', dependenciaMotivo: 'motivo', conFactura: 'si pide factura', comentarios: 'comentarios',
}
const ORDEN_OTROS = Object.keys(OTRO) as (keyof typeof OTRO)[]
const TENENCIA: Record<string, string> = { propietario: 'Propietario', inquilino: 'Inquilino' }
const enLista = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} y ${x.at(-1)}`)

const valor = (campo: Campo, v: string | null) => (!v ? 'Sin dato' : campo === 'tenencia' ? TENENCIA[v] ?? v : v)
/** La casa cambia pero se lee igual: el archivo la trae en una calle con otra clave. Texto exacto: la coma separa el edificio, y sin ella es otra casa. */
const mismaDireccion = (p: PersonaQueCambia) => p.antes.casa !== null && p.antes.casa === p.despues.casa
export interface Renglon { campo: Campo; dato: string; antes: string; despues: string }
export const renglonesDe = (p: PersonaQueCambia): Renglon[] => ORDEN.filter((c) => p.campos.includes(c)).map((campo) => ({ campo, dato: CAMPO[campo], antes: valor(campo, p.antes[campo]), despues: campo === 'casa' && mismaDireccion(p) ? 'Misma dirección, otra clave de calle' : valor(campo, p.despues[campo]) }))
/** De estos la API solo dice cuáles. */
export const otrosDe = (p: PersonaQueCambia): string | null => {
  const n = ORDEN_OTROS.filter((c) => p.otrosDatos.includes(c)).map((c) => OTRO[c])
  if (n.length === 0) return null
  return `${n.length > 1 ? 'También cambian' : 'También cambia'}: ${enLista(n)}.`
}

const CONSERVA: Record<PersonaDeLaApi['conserva'][number], string> = { datosFacturacion: 'los datos de facturación', documentos: 'los documentos', firmas: 'las firmas' }
const ORDEN_CONSERVA = Object.keys(CONSERVA) as (keyof typeof CONSERVA)[]
/** Con otro nombre, lo que ya se guardó sigue siendo de la persona de antes. Si es la misma, es lo normal y no se dice. */
export function conservaDe(p: PersonaQueCambia): string | null {
  const n = ORDEN_CONSERVA.filter((c) => p.conserva?.includes(c)).map((c) => CONSERVA[c])
  return p.otraPersona && n.length > 0 ? `Conserva ${enLista(n)} de ${p.antes.nombre}.` : null
}

export interface Marca { tono: 'otra' | 'baja'; texto: string; porque: string }
export function marcasDe(p: PersonaQueCambia): Marca[] {
  const m: Marca[] = []
  const ajeno = p.tagAjeno ? `El TAG ${p.tagAjeno} de esa fila es de alguien más.` : ''
  if (p.otraPersona) m.push({ tono: 'otra', texto: 'Parece otra persona', porque: ajeno || (p.tag ? `Se le reconoció por el TAG ${p.tag}.` : '') })
  else if (p.tagAjeno) m.push({ tono: 'otra', texto: 'Trae el TAG de otra persona', porque: ajeno })
  if (p.enBaja) m.push({ tono: 'baja', texto: 'Dada de baja', porque: 'Importar no la reactiva.' })
  return m
}

/** Lo que hay que revisar va primero; dentro de cada grupo, en el orden del archivo. */
const turno = (p: PersonaQueCambia) => (p.otraPersona || p.tagAjeno ? 0 : p.enBaja ? 1 : 2)
export const ordenadas = (lista: PersonaQueCambia[]): PersonaQueCambia[] => [...lista].sort((a, b) => turno(a) - turno(b) || a.fila - b.fila)

/** Nulo si no hay ninguna que revisar con cuidado. Cada persona cuenta una vez: la baja de quien ya se contó se dice aparte. */
export function porRevisar({ lista }: Cambios): string | null {
  const otras = lista.filter((p) => p.otraPersona).length
  const ajenos = lista.filter((p) => !p.otraPersona && p.tagAjeno).length
  const bajas = lista.filter((p) => turno(p) === 1).length
  const tambien = lista.filter((p) => turno(p) === 0 && p.enBaja).length
  const total = otras + ajenos + bajas
  if (total === 0) return null
  const partes = [
    ...(otras ? [`${otras} ${otras === 1 ? 'parece' : 'parecen'} otra persona`] : []),
    ...(ajenos ? [`${ajenos} ${ajenos === 1 ? 'trae' : 'traen'} el TAG de otra persona`] : []),
    ...(bajas ? [`${bajas} ${bajas === 1 ? 'está dada' : 'están dadas'} de baja`] : []),
  ]
  const baja = tambien === 0 ? '' : total === 1 ? ' También está dada de baja.' : ` De las primeras, ${tambien} también ${tambien === 1 ? 'está dada' : 'están dadas'} de baja.`
  return `${enLista(partes)}: ${total === 1 ? 'va primero. Revísala' : 'van primero. Revísalas'} antes de importar.${baja}`
}

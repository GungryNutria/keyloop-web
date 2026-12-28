import type { components } from '../../api/tipos'

// Spec 046: a quién le cambiaría los datos la importación. Sin DOM.

export type Cambios = components['schemas']['TitularesQueCambianDto']
export type PersonaQueCambia = Cambios['lista'][number]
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
export interface Renglon { campo: Campo; dato: string; antes: string; despues: string }
export const renglonesDe = (p: PersonaQueCambia): Renglon[] => ORDEN.filter((c) => p.campos.includes(c)).map((campo) => ({ campo, dato: CAMPO[campo], antes: valor(campo, p.antes[campo]), despues: valor(campo, p.despues[campo]) }))
/** De estos la API solo dice cuáles. */
export const otrosDe = (p: PersonaQueCambia): string | null => {
  const n = ORDEN_OTROS.filter((c) => p.otrosDatos.includes(c)).map((c) => OTRO[c])
  if (n.length === 0) return null
  return `${n.length > 1 ? 'También cambian' : 'También cambia'}: ${enLista(n)}.`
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

/** Nulo si no hay ninguna que revisar con cuidado. */
export function porRevisar({ otraPersona, lista }: Cambios): string | null {
  const ajenos = lista.filter((p) => !p.otraPersona && p.tagAjeno).length
  const bajas = lista.filter((p) => p.enBaja).length
  const partes = [
    ...(otraPersona ? [`${otraPersona} ${otraPersona === 1 ? 'parece' : 'parecen'} otra persona`] : []),
    ...(ajenos ? [`${ajenos} ${ajenos === 1 ? 'trae' : 'traen'} el TAG de otra persona`] : []),
    ...(bajas ? [`${bajas} ${bajas === 1 ? 'está dada' : 'están dadas'} de baja`] : []),
  ]
  if (partes.length === 0) return null
  const una = otraPersona + ajenos + bajas === 1
  return `${enLista(partes)}: ${una ? 'va primero. Revísala' : 'van primero. Revísalas'} antes de importar.`
}

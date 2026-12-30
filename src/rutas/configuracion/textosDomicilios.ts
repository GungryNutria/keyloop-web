import type { components } from '../../api/tipos'
import { formatoNumero } from '../../lib/formato'

// Domicilios en la vista previa de la importación (spec 058, E2): quién entra, quién queda fuera y qué cambia en las listas.

type Resumen = components['schemas']['ResumenImportacionDto']
type FilaConError = Resumen['errores'][number]
type NoNormalizada = Resumen['noNormalizadas'][number]

/** La API lo manda desde antes de la E2, pero no lo declara en su `openapi.json`: si un día falta, no se dice cuántas personas entran. */
interface ConPorHoja { porHoja?: Partial<Record<string, { nuevas: number; actualizadas: number; sinCambios: number }>> }

const cuantos = (n: number, uno: string, varios: string) => `${formatoNumero(n)} ${n === 1 ? uno : varios}`
const filasDe = (errores: FilaConError[], hoja: string) => new Set(errores.filter((e) => e.hoja === hoja).map((e) => e.fila)).size

export interface QuienEntra {
  /** Nulo: la API no lo dijo. */
  entran: number | null
  fuera: number
  tagsFuera: number
}

/** Las personas son las filas de Titulares. Una fila puede traer varios errores y se cuenta una vez. */
export function quienEntra(r: Resumen): QuienEntra {
  const { porHoja } = r as Resumen & ConPorHoja
  const t = porHoja?.Titulares ?? { nuevas: 0, actualizadas: 0, sinCambios: 0 }
  return { entran: porHoja ? t.nuevas + t.actualizadas + t.sinCambios : null, fuera: filasDe(r.errores, 'Titulares'), tagsFuera: filasDe(r.errores, 'Tags') }
}

/** "5 personas y 7 TAGs"; vacío si todo entra. */
export const textoFuera = ({ fuera, tagsFuera }: QuienEntra) =>
  [fuera > 0 && cuantos(fuera, 'persona', 'personas'), tagsFuera > 0 && cuantos(tagsFuera, 'TAG', 'TAGs')].filter(Boolean).join(' y ')

export const tituloNoCoinciden = (n: number) => cuantos(n, 'domicilio no coincide', 'domicilios no coinciden')

/** Los motivos con cuántas filas tiene cada uno, primero el más repetido. */
export function motivosDe(filas: NoNormalizada[]): [string, number][] {
  const n = new Map<string, number>()
  for (const f of filas) n.set(f.motivo, (n.get(f.motivo) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1])
}

const DE_DOMICILIO = new Set(['domicilio_id', 'colonia', 'calle', 'edificio', 'interior'])
/** Los errores que no salen ya en «Domicilios que no coinciden». */
export function erroresAparte(r: Resumen): FilaConError[] {
  if (!r.noCoinciden) return r.errores
  const filas = new Set(r.noNormalizadas.map((d) => d.fila))
  return r.errores.filter((e) => !(e.hoja === 'Titulares' && filas.has(e.fila) && DE_DOMICILIO.has(e.columna)))
}

/** Lo que agrega o cambia la hoja Domicilios, por nivel; solo lo que no es cero. */
export function cambiosDeDomicilios(d: components['schemas']['DomiciliosResumenDto']): string[] {
  return ([
    [d.coloniasNuevas, 'colonia nueva', 'colonias nuevas'],
    [d.callesNuevas, 'calle nueva', 'calles nuevas'],
    [d.callesActualizadas, 'calle cambia', 'calles cambian'],
    [d.edificiosNuevos, 'edificio nuevo', 'edificios nuevos'],
    [d.edificiosActualizados, 'edificio cambia', 'edificios cambian'],
    [d.domiciliosNuevos, 'departamento o casa nuevo', 'departamentos o casas nuevos'],
  ] as const).filter(([n]) => n > 0).map(([n, uno, varios]) => cuantos(n, uno, varios))
}

const MAX_CLAVES = 20
/** "A, B y 5,157 más": con miles de claves no se escriben todas. */
export function muestraDeClaves(claves: string[]): string {
  const resto = claves.length - MAX_CLAVES
  return resto > 0 ? `${claves.slice(0, MAX_CLAVES).join(', ')} y ${formatoNumero(resto)} más` : claves.join(', ')
}

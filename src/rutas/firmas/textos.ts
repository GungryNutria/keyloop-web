import { formatoFechaHora } from '../../lib/formato'
import { diaDe, type ListaDeDocumentos } from '../documentos/textos'

// Spec 045 (docs/diseno/045, secciones 1, 3, 5 y 6). Sin DOM.

export type Firma = ListaDeDocumentos['firmas'][number]
export type Pendiente = ListaDeDocumentos['firmasPendientes'][number]
export type ClaseFirma = Firma['clase']

interface Textos { corto: string; el: string; del: string; declaracion: string }
export const FIRMA: Record<ClaseFirma, Textos> = {
  aviso_privacidad: { corto: 'Aviso de privacidad', el: 'el aviso de privacidad', del: 'del aviso de privacidad', declaracion: 'Leí el aviso de privacidad.' },
  reglamento: { corto: 'Reglamento', el: 'el reglamento', del: 'del reglamento', declaracion: 'Leí el reglamento y lo acepto.' },
}
const CLASES = Object.keys(FIRMA) as ClaseFirma[]

// --- lo que le falta a la privada ---

export const enLista = (x: string[]): string => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} y ${x.at(-1)}`)

/**
 * Los reglamentos llevan el nombre de la privada tal cual, así que no hay ningún dato que capturar. Una API anterior todavía puede detener la firma por un
 * dato (el nombre del fraccionamiento, las casetas o la asociación de colonos): se dice, sin mandar a capturarlo, porque ya no hay dónde.
 */
export const FALTA_DATO = { titulo: 'Falta actualizar el sistema.', resto: 'No es un dato que se capture aquí.', pide: 'Avisa a soporte.' } as const

// --- los renglones ---

export interface RenglonDeFirma { clase: ClaseFirma; pendiente: Pendiente | null; firma: Firma | null }
/** Uno por documento, con lo que falta o lo que vale hoy; y aparte lo que firmó antes (otra versión, u otro tipo de persona), que se puede abrir. */
export function renglonesDeFirma(d: ListaDeDocumentos, tipo: string): { actuales: RenglonDeFirma[]; anteriores: Firma[] } {
  const actuales = CLASES.flatMap((clase): RenglonDeFirma[] => {
    const pendiente = d.firmasPendientes.find((p) => p.clase === clase) ?? null
    if (pendiente) return [{ clase, pendiente, firma: null }]
    const suyas = d.firmas.filter((f) => f.clase === clase && (clase === 'aviso_privacidad' || f.tipoPersona === tipo))
    const firma = suyas.find((f) => f.alCorriente)
    return firma ? [{ clase, pendiente: null, firma }] : []
  })
  return { actuales, anteriores: d.firmas.filter((f) => !actuales.some((r) => r.firma === f)) }
}

/** Impreso y todavía vale: solo falta subirlo. */
export const porSubir = (p: Pendiente): boolean => p.impreso?.vale === true
/** Le falta un dato a la privada, así que ni se firma ni se imprime. */
export const detenido = (p: Pendiente): boolean => p.faltanDatos.length > 0 && !porSubir(p)

/** Lo impreso ya no vale: con la misma versión, lo que cambió fue el nombre o el domicilio (solo en un alta, spec 050). */
export const porQueReimprimir = (p: Pendiente): string => (p.impreso?.version === p.version ? 'Cambiaron los datos impresos. Imprímelo otra vez.' : `Hay una versión nueva ${FIRMA[p.clase].del}. Imprímela otra vez.`)

/** En el alta (spec 050, frames 15 y 26): ya lo había firmado y no cuenta. `vencio`: se firmó en la ancla que venció. Si ya se imprimió otra vez, solo falta subirlo. */
export function otraVez(p: Pendiente, vencio: boolean): 'Volver a firmar' | 'Venció' | null {
  if (porSubir(p)) return null
  if (p.motivo === 'DATOS_CAMBIARON') return 'Volver a firmar'
  return vencio && !p.volverAFirmar ? 'Venció' : null
}
const POR_QUE = {
  'Volver a firmar': 'Cambió el nombre o la unidad después de firmar. Esa firma ya no sirve.',
  Venció: 'Las firmas se guardan 24 horas y se borraron. Hay que firmar otra vez.',
} as const

export function detalleDePendiente(p: Pendiente, firmas: Firma[], zona?: string, vencio = false): string {
  if (porSubir(p)) return `Impreso el ${diaDe(p.impreso!.en, zona)}. Falta subir el firmado.`
  const nota = otraVez(p, vencio)
  if (nota) return POR_QUE[nota]
  if (p.faltanDatos.length > 0) return 'Todavía no se puede firmar.'
  if (p.impreso) return porQueReimprimir(p)
  const antes = p.volverAFirmar ? firmas.find((f) => f.titulo === p.titulo) : undefined
  return antes ? `Firmó la versión ${antes.version}. Hay una nueva.` : p.volverAFirmar ? 'Firmó una versión anterior. Hay una nueva.' : 'Por firmar'
}

/** «12:10» */
export const horaDe = (iso: string, zona?: string): string => formatoFechaHora(iso, zona).split(', ')[1]!

export function detalleDeFirma(f: Firma, enFicha: boolean, zona?: string): { fuerte: string; resto: string } {
  const cuando = enFicha ? diaDe(f.firmadoEn, zona) : formatoFechaHora(f.firmadoEn, zona)
  if (f.medio !== 'papel') return { fuerte: '', resto: `Firmado ${f.medio === 'celular' ? 'en su celular ' : ''}el ${cuando}` }
  // La hora de la firma con pluma no se conoce.
  if (enFicha) return { fuerte: '', resto: `Firmado en papel · subido el ${cuando}` }
  return { fuerte: 'Firmado en papel', resto: ` · ${f.paginas === null ? 'PDF' : `${f.paginas} ${f.paginas === 1 ? 'foto' : 'fotos'}`} · ${cuando} · ${f.atendio.nombre}` }
}

/** Sin casa registrada, el renglón del PDF sale vacío. */
export const textoDelDomicilio = (domicilio: string | null): string => domicilio ?? 'sin casa registrada, sale vacío'

export const MUY_CORTA = 'La firma quedó muy corta. Repítela.'

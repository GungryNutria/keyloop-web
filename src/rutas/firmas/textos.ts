import { formatoFechaHora } from '../../lib/formato'
import { diaDe, type ListaDeDocumentos } from '../documentos/textos'

// Spec 045 (docs/diseno/045, secciones 1, 3, 5 y 6). Sin DOM.

export type Firma = ListaDeDocumentos['firmas'][number]
export type Pendiente = ListaDeDocumentos['firmasPendientes'][number]
export type ClaseFirma = Firma['clase']
export type DatoPrivada = Pendiente['faltanDatos'][number]

interface Textos { corto: string; el: string; del: string; declaracion: string }
export const FIRMA: Record<ClaseFirma, Textos> = {
  aviso_privacidad: { corto: 'Aviso de privacidad', el: 'el aviso de privacidad', del: 'del aviso de privacidad', declaracion: 'Leí el aviso de privacidad.' },
  reglamento: { corto: 'Reglamento', el: 'el reglamento', del: 'del reglamento', declaracion: 'Leí el reglamento y lo acepto.' },
}
const CLASES = Object.keys(FIRMA) as ClaseFirma[]

// --- lo que le falta a la privada ---

const DATO: Record<DatoPrivada, string> = {
  fraccionamientoNombre: 'el nombre del fraccionamiento', casetaResidentes: 'la caseta de residentes', casetaVisitas: 'la caseta de visitas', asociacionColonos: 'la asociación de colonos',
}
export const enLista = (x: string[]): string => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} y ${x.at(-1)}`)
export const nombresDe = (faltan: DatoPrivada[]): string => enLista(faltan.map((k) => DATO[k]))
/** «lo», «la», «los» o «las». */
export const pronombre = (faltan: DatoPrivada[]): string => `${faltan.every((k) => DATO[k].startsWith('la ')) ? 'la' : 'lo'}${faltan.length > 1 ? 's' : ''}`

export function loQueFalta(faltan: DatoPrivada[], privada: string) {
  const varios = faltan.length > 1
  const p = pronombre(faltan)
  return {
    titulo: `A ${privada} le ${varios ? 'faltan' : 'falta'} ${nombresDe(faltan)},`, resto: `que ${varios ? 'van' : 'va'} en el texto.`,
    pide: `Pide a un administrador que ${p} capture en Configuración, Privadas.`, enlace: `Capturar${p} ahora`,
  }
}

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

export function detalleDePendiente(p: Pendiente, firmas: Firma[], zona?: string): string {
  if (porSubir(p)) return `Impreso el ${diaDe(p.impreso!.en, zona)}. Falta subir el firmado.`
  if (p.faltanDatos.length > 0) return 'Todavía no se puede firmar.'
  if (p.impreso) return `Hay una versión nueva ${FIRMA[p.clase].del}. Imprímela otra vez.`
  const antes = p.volverAFirmar ? firmas.find((f) => f.titulo === p.titulo) : undefined
  return antes ? `Firmó la versión ${antes.version}. Hay una nueva.` : p.volverAFirmar ? 'Firmó una versión anterior. Hay una nueva.' : 'Por firmar'
}

export function detalleDeFirma(f: Firma, enFicha: boolean, zona?: string): { fuerte: string; resto: string } {
  const cuando = enFicha ? diaDe(f.firmadoEn, zona) : formatoFechaHora(f.firmadoEn, zona)
  if (f.medio !== 'papel') return { fuerte: '', resto: `Firmado ${f.medio === 'celular' ? 'en su celular ' : ''}el ${cuando}` }
  // La hora de la firma con pluma no se conoce.
  if (enFicha) return { fuerte: '', resto: `Firmado en papel · subido el ${cuando}` }
  return { fuerte: 'Firmado en papel', resto: ` · ${f.paginas === null ? 'PDF' : `${f.paginas} ${f.paginas === 1 ? 'foto' : 'fotos'}`} · ${cuando} · ${f.atendio.nombre}` }
}

/** Como lo imprime la API: calle, edificio, interior y privada. Sin casa, vacío. */
export const domicilioDe = (u: { calle: string; edificio: string | null; interior: string }, privada: string): string =>
  [u.calle, u.edificio && `edificio ${u.edificio}`, u.interior && `int. ${u.interior}`, privada].filter(Boolean).join(', ')

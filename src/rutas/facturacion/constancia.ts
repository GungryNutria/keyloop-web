import { rfcUtil } from './validar'

// Spec 044: qué se toma del texto de una Constancia de Situación Fiscal. Sin DOM ni pdf.js.
// La constancia trae además CURP, domicilio completo, obligaciones y el idCIF: aquí se quedan. Lo único que sale es `LeidoDeConstancia`.
// El formato no está documentado y se escribió sin ver una constancia real: se busca por etiquetas, no por posición, y lo dudoso (falta,
// está repetido con otro valor, sigue en otro renglón) se deja vacío para que lo escriba la persona.

/** Un pedazo de texto del PDF: dónde empieza, dónde termina y a qué altura (hacia arriba), en puntos. */
export interface Trozo { texto: string; x: number; fin: number; y: number; alto: number }

export interface LeidoDeConstancia { rfc: string; razonSocial: string; codigoPostal: string; /** Los regímenes vigentes, por su clave. */ regimenes: string[] }

/** Entre celdas del mismo renglón. No aparece en un texto normal. */
const CELDA = '\t'

/** Junta los trozos de una página en renglones, de arriba abajo; las celdas separadas quedan con un tabulador. */
export function renglonesDe(trozos: Trozo[]): string[] {
  const filas: Trozo[][] = []
  for (const t of trozos.filter((x) => x.texto.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const fila = filas.at(-1)
    if (fila && Math.abs(fila[0]!.y - t.y) <= Math.max(2, t.alto * 0.4)) fila.push(t)
    else filas.push([t])
  }
  return filas.map((fila) => {
    let renglon = ''
    let fin: number | null = null
    for (const t of fila.sort((a, b) => a.x - b.x)) {
      const hueco: number = fin === null ? 0 : t.x - fin
      renglon += (hueco > t.alto * 1.5 ? CELDA : hueco > t.alto * 0.15 ? ' ' : '') + t.texto
      fin = Math.max(fin ?? t.fin, t.fin)
    }
    return renglon.normalize('NFC').replace(/ +/g, ' ').trim()
  })
}

/** Sin acentos y en minúsculas, letra por letra: las posiciones son las mismas que en el original. */
const plano = (s: string) => Array.from(s, (c) => { const p = c.normalize('NFD')[0]!.toLowerCase(); return p.length === c.length ? p : c }).join('')

// Los espacios entre palabras son opcionales: hay PDF que los pierden.
const E = String.raw`\s*`
const etiqueta = (...palabras: string[]) => palabras.join(E)
const ETIQUETAS = {
  rfc: 'rfc',
  denominacion: etiqueta('denominacion', '/', 'razon', 'social'),
  nombre: etiqueta('nombre', String.raw`\(`, 's', String.raw`\)`),
  primerApellido: etiqueta('primer', 'apellido'),
  segundoApellido: etiqueta('segundo', 'apellido'),
  codigoPostal: etiqueta('codigo', 'postal'),
} as const

const buscar = (patron: string) => new RegExp(`(?<![a-z])${patron}${E}:`, 'g')
const distintos = <T>(x: T[]): T[] => [...new Set(x)]

/** Lo que sigue a cada aparición de una etiqueta, hasta el fin del renglón. */
const trasEtiqueta = (renglones: string[], patron: string) =>
  renglones.flatMap((renglon, i) => Array.from(plano(renglon).matchAll(buscar(patron)), (m) => ({ resto: renglon.slice(m.index + m[0].length), i })))

/** Un dato de forma fija (RFC, código postal): el único que aparece tras su etiqueta en todo el documento; '' si falta o hay dos distintos. */
function fijo(renglones: string[], patron: string, forma: RegExp): string {
  const hallados = distintos(trasEtiqueta(renglones, patron).flatMap(({ resto }) => forma.exec(resto.trim().toUpperCase())?.[0] ?? []))
  return hallados.length === 1 ? hallados[0]! : ''
}

/** Los valores de texto libre de una etiqueta, sin repetir. `null` en uno: no se sabe dónde acaba. */
const libres = (renglones: string[], patron: string): (string | null)[] =>
  distintos(trasEtiqueta(renglones, patron).map(({ resto, i }) => {
    const celda = resto.trimStart().split(CELDA)[0]!.trim()
    // Lo que sigue es otra etiqueta: en otra celda, este dato viene vacío; pegada, no se sabe dónde acaba el valor.
    if (celda.includes(':')) return /^ *\t/.test(resto) ? '' : null
    // Si el renglón de abajo no es otra etiqueta, el valor puede seguir ahí: medio nombre parecería completo.
    const abajo = renglones[i + 1]
    return celda !== '' && abajo !== undefined && !abajo.includes(':') && !ENCABEZADO.test(plano(abajo)) ? null : celda
  }))
const ENCABEZADO = /^(datos |actividades|regimen|obligaciones|pagina|sus datos)/

const CURP = /[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z\d]\d/i
/** Un nombre nunca lleva etiquetas ni una CURP. */
const nombreLimpio = (s: string) => (s.length > 254 || CURP.test(s) ? '' : s.replace(/\s+/g, ' ').trim())

function nombreDe(renglones: string[]): string {
  const empresa = libres(renglones, ETIQUETAS.denominacion)
  if (empresa.length > 0) return empresa.length === 1 ? nombreLimpio(empresa[0] ?? '') : ''
  const partes = [ETIQUETAS.nombre, ETIQUETAS.primerApellido, ETIQUETAS.segundoApellido].map((e) => libres(renglones, e))
  // El segundo apellido puede venir vacío; que falte su etiqueta, o que no se entienda, es otra cosa.
  if (partes.some((p) => p.length !== 1 || p[0] === null) || !partes[0]![0] || !partes[1]![0]) return ''
  return nombreLimpio(partes.map((p) => p[0]).filter(Boolean).join(' '))
}

/**
 * Cómo se llama cada régimen del SAT en la constancia: trae el nombre, no la clave. Basta la parte que ningún otro lleva. Las claves que el
 * catálogo de la API no tenga se descartan al mostrarlas.
 */
const REGIMENES: [clave: string, parte: string][] = [
  ['601', 'general de ley personas morales'], ['603', 'personas morales con fines no lucrativos'], ['605', 'sueldos y salarios'], ['606', 'arrendamiento'],
  ['607', 'enajenacion o adquisicion de bienes'], ['608', 'demas ingresos'], ['610', 'residentes en el extranjero'], ['611', 'dividendos'],
  ['612', 'actividades empresariales y profesionales'], ['614', 'ingresos por intereses'], ['615', 'obtencion de premios'], ['616', 'sin obligaciones fiscales'],
  ['620', 'sociedades cooperativas de produccion'], ['621', 'incorporacion fiscal'], ['622', 'actividades agricolas'], ['623', 'opcional para grupos de sociedades'],
  ['624', 'coordinados'], ['625', 'plataformas tecnologicas'], ['626', 'simplificado de confianza'],
]
const FECHA = /\d{2}\/\d{2}\/\d{4}/g

/** La tabla «Regímenes»: nombre, fecha de inicio y, si ya terminó, fecha de fin. Vacío si algo no se entiende. */
function regimenesDe(renglones: string[]): string[] {
  const planos = renglones.map(plano)
  const inicio = planos.findIndex((r) => /^regimenes\s*:?$/.test(r))
  if (inicio < 0) return []
  const largo = planos.slice(inicio + 1).findIndex((r) => /^(obligaciones|sus datos|actividades|datos )/.test(r))
  const tabla = planos.slice(inicio + 1, largo < 0 ? undefined : inicio + 1 + largo)
  const filas: { nombre: string; fechas: number }[] = []
  for (const r of tabla) {
    // El encabezado de la tabla, que se repite si cambia de página.
    if (/fecha\s*inicio/.test(r) || /^regimen$/.test(r)) continue
    const fechas = r.match(FECHA)?.length ?? 0
    const nombre = r.replace(FECHA, ' ').replace(/\s+/g, ' ').trim()
    if (fechas > 0) filas.push({ nombre, fechas })
    // Un nombre largo sigue en el renglón de abajo; antes de la primera fila es otra cosa.
    else if (filas.length > 0) filas.at(-1)!.nombre += ` ${nombre}`
  }
  const claves: string[] = []
  for (const f of filas) {
    if (f.fechas > 1) continue // ya terminó
    const hallados = REGIMENES.filter(([, parte]) => f.nombre.includes(parte))
    if (hallados.length !== 1) return []
    claves.push(hallados[0]![0])
  }
  return distintos(claves)
}

/** Lo que se pudo leer con certeza, o `null` si no es una constancia o no se le pudo leer nada. */
export function leerConstancia(renglones: string[]): LeidoDeConstancia | null {
  const todo = renglones.map(plano).join(' ').replace(/\s+/g, '')
  if (!/constanciadesituacionfiscal|ceduladeidentificacionfiscal/.test(todo)) return null
  const rfc = fijo(renglones, ETIQUETAS.rfc, /^[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3}(?![A-Z\d])/)
  const leido: LeidoDeConstancia = {
    rfc: rfcUtil(rfc) ? rfc : '',
    razonSocial: nombreDe(renglones),
    codigoPostal: fijo(renglones, ETIQUETAS.codigoPostal, /^\d{5}(?!\d)/),
    regimenes: regimenesDe(renglones),
  }
  return leido.rfc || leido.razonSocial || leido.codigoPostal || leido.regimenes.length > 0 ? leido : null
}

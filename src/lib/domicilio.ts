// Domicilios (spec 058): buscar en las listas, reconocer lo que ya existe y decir un domicilio en palabras.

/** Como `normalizarTexto` de keyloop-api (core/unidad.ts): minúsculas, sin acentos, con espacios colapsados. */
export const normalizar = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

export type Nivel = 'colonia' | 'calle' | 'edificio' | 'interior'
export const NIVELES: readonly Nivel[] = ['colonia', 'calle', 'edificio', 'interior']

// Los de edificio e interior son los que quita la API para saber si dos nombres son el mismo.
const PREFIJO: Record<Nivel, RegExp> = {
  colonia: /^(colonia|col\.)\s+/,
  calle: /^calle\s+/,
  edificio: /^(torre|edificio|edif\.?|bloque)\s+/,
  interior: /^(departamento|depto\.?|dpto\.?|casa|interior|int\.?|numero|num\.?|no\.?|#)\s*/,
}

/** Lo que identifica a un nombre en su nivel: «Torre 4» y «Edificio 4» son el mismo. */
export function identidad(nivel: Nivel, nombre: string): string {
  const n = normalizar(nombre).replace(PREFIJO[nivel], '')
  return nivel === 'interior' ? n.replace(/^0+(?=\d)/, '') : n
}

/** 2 antes que 10. */
const enOrden = (a: string, b: string) => a.localeCompare(b, 'es', { numeric: true })

/** 0 igual, 1 empieza con, 2 contiene; `null`, no coincide. Una sola letra solo busca al inicio: «1» no trae el 21. */
function cercania(nombre: string, texto: string): number | null {
  if (!texto) return null
  if (nombre === texto) return 0
  if (nombre.startsWith(texto)) return 1
  return texto.length > 1 && nombre.includes(texto) ? 2 : null
}

/** Las opciones que coinciden con lo escrito, de la más parecida a la menos. Sin texto, todas en orden natural. */
export function buscar<T extends { nombre: string }>(nivel: Nivel, opciones: readonly T[], texto: string): T[] {
  const entero = normalizar(texto)
  const corto = identidad(nivel, texto)
  return opciones
    .map((o) => {
      // También con su prefijo: a medio escribir «torre» todavía no dice cuál.
      const c = entero ? [cercania(identidad(nivel, o.nombre), corto), cercania(normalizar(o.nombre), entero)].filter((x) => x !== null) : [0]
      return { o, c: c.length ? Math.min(...c) : null }
    })
    .filter((x): x is { o: T; c: number } => x.c !== null)
    .sort((a, b) => a.c - b.c || enOrden(a.o.nombre, b.o.nombre))
    .map((x) => x.o)
}

function distancia(a: string, b: string): number {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i]
    for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(fila[j]! + 1, nueva[j - 1]! + 1, fila[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    fila = nueva
  }
  return fila[b.length]!
}

// «Prol. Gavia» y «Prolongación Gavia» no se parecen por letras, y es como más se repite una calle.
const ABREVIATURAS: [RegExp, string][] = [[/\bprol\b\.?/g, 'prolongacion'], [/\bav\b\.?/g, 'avenida'], [/\bblvd\b\.?/g, 'boulevard'], [/\bpriv\b\.?/g, 'privada']]
const sinAbreviar = (x: string) => ABREVIATURAS.reduce((t, [de, a]) => t.replace(de, a), x)
const numeros = (x: string) => (x.match(/\d+/g) ?? []).join(' ')

/** Si pueden ser el mismo escrito distinto. Con otro número no lo son («Torre 3» y «Torre 4»), ni con una o dos letras («Torre A» y «Torre B»). */
function seParecen(nivel: Nivel, uno: string, otro: string): boolean {
  const a = sinAbreviar(identidad(nivel, uno))
  const b = sinAbreviar(identidad(nivel, otro))
  if (a === b) return true
  if (numeros(a) !== numeros(b)) return false
  const [corto, largo] = a.length <= b.length ? [a, b] : [b, a]
  if (corto.replace(/[^a-zñ]/g, '').length < 3) return false
  if (corto.length >= 4 && largo.includes(corto)) return true
  return distancia(a, b) <= (largo.length <= 5 ? 1 : 2)
}

/** El que ya existe con ese nombre o, si no, hasta tres que se le parecen. */
export function yaEsta<T extends { nombre: string }>(nivel: Nivel, opciones: readonly T[], nombre: string): { igual: T | null; parecidos: T[] } {
  const id = identidad(nivel, nombre)
  if (!id) return { igual: null, parecidos: [] }
  const igual = opciones.find((o) => normalizar(o.nombre) === normalizar(nombre)) ?? opciones.find((o) => identidad(nivel, o.nombre) === id) ?? null
  if (igual) return { igual, parecidos: [] }
  const cerca = (o: T) => distancia(identidad(nivel, o.nombre), id)
  return { igual: null, parecidos: opciones.filter((o) => seParecen(nivel, o.nombre, nombre)).sort((a, b) => cerca(a) - cerca(b)).slice(0, 3) }
}

/** Un domicilio en palabras. `colonia` sin definir: no se sabe (la ficha de una casa no la trae); nula: no tiene. */
export interface Domicilio { colonia?: string | null; calle: string; edificio: string | null; interior: string }

const VIA = /^(calle|avenida|av\.?|prolongacion|prol\.?|privada|priv\.?|boulevard|blvd\.?|andador|camino|circuito|cerrada|paseo|calzada|carretera|retorno|plaza)\s/
const minuscula = (x: string) => x.charAt(0).toLowerCase() + x.slice(1)

/** «Torre 4, depto 204» y «Calle Lucero, Prado Azul». */
export function enPalabras(d: Domicilio): { casa: string; donde: string } {
  const interior = d.interior.trim()
  const conPrefijo = PREFIJO.interior.test(normalizar(interior))
  const edificio = d.edificio?.trim()
  const torre = edificio && (/^[\p{L}\d-]{1,3}$/u.test(edificio) ? `Edificio ${edificio}` : edificio)
  const casa = torre ? `${torre}, ${conPrefijo ? minuscula(interior) : `depto ${interior}`}` : conPrefijo ? interior.charAt(0).toUpperCase() + interior.slice(1) : `Casa ${interior}`
  const calle = d.calle.trim()
  return { casa, donde: [VIA.test(`${normalizar(calle)} `) ? calle : `Calle ${calle}`, d.colonia].filter(Boolean).join(', ') }
}

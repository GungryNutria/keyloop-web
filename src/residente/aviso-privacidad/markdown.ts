// Lector mínimo del Markdown del aviso (spec 023, Q2 ⭐): encabezados, párrafos, citas, listas, negritas y ligas. Nada más.
// Devuelve datos, no HTML: TextoAviso los pinta como elementos de React, así que cualquier HTML del archivo se ve como texto.

export type EnLinea =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'negrita'; hijos: EnLinea[] }
  | { tipo: 'liga'; texto: string; href: string }

export type NivelDeTitulo = 1 | 2 | 3 | 4 | 5 | 6

export type Bloque =
  | { tipo: 'titulo'; nivel: NivelDeTitulo; hijos: EnLinea[] }
  | { tipo: 'parrafo'; hijos: EnLinea[] }
  | { tipo: 'lista'; ordenada: boolean; elementos: EnLinea[][] }
  | { tipo: 'cita'; bloques: Bloque[] }

const TITULO = /^(#{1,6})\s+(.*?)\s*#*\s*$/
const CITA = /^>\s?(.*)$/
const VINETA = /^\s*[-*+]\s+(.*)$/
const NUMERO = /^\s*\d+[.)]\s+(.*)$/

const iniciaBloque = (l: string) => TITULO.test(l) || CITA.test(l) || VINETA.test(l) || NUMERO.test(l)

export function leerMarkdown(texto: string): Bloque[] {
  const lineas = texto.replace(/\r\n?/g, '\n').split('\n')
  const bloques: Bloque[] = []
  let i = 0
  while (i < lineas.length) {
    const l = lineas[i]!
    if (!l.trim()) {
      i++
      continue
    }
    const titulo = TITULO.exec(l)
    if (titulo) {
      bloques.push({ tipo: 'titulo', nivel: titulo[1]!.length as NivelDeTitulo, hijos: leerEnLinea(titulo[2]!) })
      i++
      continue
    }
    if (CITA.test(l)) {
      const cita: string[] = []
      while (i < lineas.length && CITA.test(lineas[i]!)) cita.push(CITA.exec(lineas[i++]!)![1]!)
      bloques.push({ tipo: 'cita', bloques: leerMarkdown(cita.join('\n')) })
      continue
    }
    const ordenada = !VINETA.test(l) && NUMERO.test(l)
    if (ordenada || VINETA.test(l)) {
      const re = ordenada ? NUMERO : VINETA
      const elementos: EnLinea[][] = []
      while (i < lineas.length && re.test(lineas[i]!)) elementos.push(leerEnLinea(re.exec(lineas[i++]!)![1]!))
      bloques.push({ tipo: 'lista', ordenada, elementos })
      continue
    }
    const parrafo: string[] = []
    while (i < lineas.length && lineas[i]!.trim() && !iniciaBloque(lineas[i]!)) parrafo.push(lineas[i++]!.trim())
    bloques.push({ tipo: 'parrafo', hijos: leerEnLinea(parrafo.join(' ')) })
  }
  return bloques
}

const EN_LINEA = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g
// Solo ligas web, de correo o del mismo sitio: un `javascript:` (o cualquier otro esquema) queda como texto, y `//host` o `/\host`
// también (el navegador los lee como otro sitio).
const HREF_PERMITIDO = /^(https?:\/\/|mailto:|\/(?![/\\]))/i

export function leerEnLinea(texto: string): EnLinea[] {
  const salida: EnLinea[] = []
  let desde = 0
  for (const m of texto.matchAll(EN_LINEA)) {
    if (m.index > desde) salida.push({ tipo: 'texto', texto: texto.slice(desde, m.index) })
    if (m[1] !== undefined) salida.push({ tipo: 'negrita', hijos: leerEnLinea(m[1]) })
    else if (HREF_PERMITIDO.test(m[3]!)) salida.push({ tipo: 'liga', texto: m[2]!, href: m[3]! })
    else salida.push({ tipo: 'texto', texto: m[2]! })
    desde = m.index + m[0].length
  }
  if (desde < texto.length) salida.push({ tipo: 'texto', texto: texto.slice(desde) })
  return salida
}

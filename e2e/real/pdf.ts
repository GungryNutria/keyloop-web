import { inflateSync } from 'node:zlib'

/**
 * El texto de un PDF de keyloop-api (pdfkit), sin dependencias: infla cada flujo y traduce los glifos con el `ToUnicode` de su fuente. Los
 * renglones van separados por un espacio, así que una frase que se parte en dos líneas se lee completa.
 */
export function textoDePdf(pdf: Buffer): string {
  const crudo = pdf.toString('latin1')
  const objetos = new Map([...crudo.matchAll(/(?:^|\n)(\d+) 0 obj\n([\s\S]*?)\nendobj/g)].map((m) => [m[1]!, m[2]!]))
  const flujo = (o: string): string => {
    const m = /stream\r?\n([\s\S]*?)\r?\nendstream/.exec(o)
    if (!m) return ''
    const bytes = Buffer.from(m[1]!, 'latin1')
    return (o.includes('/FlateDecode') ? inflateSync(bytes) : bytes).toString('latin1')
  }
  const utf16 = (hex: string) => (hex.match(/.{4}/g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join('')
  const glifos = new Map<string, string[]>()
  for (const [, nombre, id] of crudo.matchAll(/\/(F\d+) (\d+) 0 R/g)) {
    const mapa = /\/ToUnicode (\d+) 0 R/.exec(objetos.get(id!) ?? '')
    if (!mapa) continue
    const tabla: string[] = []
    for (const [, desde, lista] of flujo(objetos.get(mapa[1]!)!).matchAll(/<([0-9a-f]+)> <[0-9a-f]+> \[([^\]]*)\]/gi)) {
      ;[...lista!.matchAll(/<([0-9a-f ]*)>/gi)].forEach((x, i) => { tabla[parseInt(desde!, 16) + i] = utf16(x[1]!.replace(/ /g, '')) })
    }
    glifos.set(nombre!, tabla)
  }
  const lineas: string[] = []
  for (const o of objetos.values()) {
    const contenido = flujo(o)
    if (!contenido.includes(' Tf')) continue
    let tabla: string[] | undefined
    for (const [, fuente, partes] of contenido.matchAll(/\/(F\d+) [\d.]+ Tf|\[([^\]]*)\] TJ/g)) {
      if (fuente) { tabla = glifos.get(fuente); continue }
      const hex = [...partes!.matchAll(/<([0-9a-f]*)>/gi)].map((x) => x[1]!).join('')
      lineas.push(tabla ? (hex.match(/.{4}/g) ?? []).map((h) => tabla![parseInt(h, 16)] ?? '').join('') : Buffer.from(hex, 'hex').toString('latin1'))
    }
  }
  return lineas.join(' ').replace(/\s+/g, ' ')
}

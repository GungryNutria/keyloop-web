// Gráficas del reporte de cierre en SVG propio, sin dependencia (spec 012, D-1). Solo geometría, sin DOM: los componentes
// `Pastel` y `Columnas` pintan lo que sale de aquí. Diseño: docs/diseno/010-012/spec/03-reporte-pantalla.md (B2 y B5).

export interface PorcionDePastel<K extends string = string> {
  clave: K
  centavos: number
}

/** Una porción dibujada: un sector (`d` de un `path`) o el círculo completo cuando un solo método suma el 100 %. */
export type Sector<K extends string = string> = { clave: K; circulo: true } | { clave: K; circulo: false; d: string }

const redondo = (n: number) => Math.round(n * 100) / 100

/**
 * Sectores del pastel, desde arriba y en sentido horario, en el orden recibido (el de `METODOS`). Las porciones en 0 no se
 * dibujan; un total en 0 no da sectores (el componente pinta "Sin cobros").
 */
export function sectores<K extends string>(porciones: readonly PorcionDePastel<K>[], cx: number, cy: number, r: number): Sector<K>[] {
  const total = porciones.reduce((s, p) => s + p.centavos, 0)
  if (total <= 0) return []
  const conValor = porciones.filter((p) => p.centavos > 0)
  if (conValor.length === 1) return [{ clave: conValor[0]!.clave, circulo: true }]
  let a = 0
  return conValor.map((p): Sector<K> => {
    const b = a + (2 * Math.PI * p.centavos) / total
    const x0 = redondo(cx + r * Math.sin(a))
    const y0 = redondo(cy - r * Math.cos(a))
    const x1 = redondo(cx + r * Math.sin(b))
    const y1 = redondo(cy - r * Math.cos(b))
    const grande = b - a > Math.PI ? 1 : 0
    a = b
    return { clave: p.clave, circulo: false, d: `M${cx},${cy} L${x0},${y0} A${r},${r} 0 ${grande} 1 ${x1},${y1} Z` }
  })
}

export interface BarraDeEntrada {
  /** `null` = mes sin datos registrados: sin barra y con la etiqueta atenuada. */
  valorCentavos: number | null
}

export interface BarraDibujada {
  /** Centro de la columna (etiquetas). */
  cx: number
  /** Rectángulo de la barra, o `null` si no se dibuja (sin datos o en 0). */
  rect: { x: number; y: number; ancho: number; alto: number } | null
}

export interface GeometriaDeColumnas {
  /** Línea base (y). */
  base: number
  barras: BarraDibujada[]
}

/**
 * Columnas de gasto por mes (B5): escala lineal sobre el máximo, sin eje Y. Margen de 8 a cada lado; la barra mide el 62 % del
 * paso; la línea base queda 28 por encima del borde (los meses van debajo) y la barra más alta deja 24 arriba para su %:
 * la altura útil es el alto − 52.
 */
export function columnas(barras: readonly BarraDeEntrada[], ancho: number, alto: number): GeometriaDeColumnas {
  const base = alto - 28
  const altoMax = base - 24
  const maximo = Math.max(0, ...barras.map((b) => b.valorCentavos ?? 0))
  const paso = (ancho - 16) / Math.max(1, barras.length)
  const anchoBarra = paso * 0.62
  return {
    base,
    barras: barras.map((b, i) => {
      const x = 8 + i * paso + (paso - anchoBarra) / 2
      const cx = redondo(x + anchoBarra / 2)
      if (!b.valorCentavos || maximo === 0) return { cx, rect: null }
      const h = (altoMax * b.valorCentavos) / maximo
      return { cx, rect: { x: redondo(x), y: redondo(base - h), ancho: redondo(anchoBarra), alto: redondo(h) } }
    }),
  }
}

import { describe, expect, it } from 'vitest'
import { agregarPunto, caminoDe, esMuyCorta, MAX_LINEAS, MAX_PUNTOS, paraEnviar, puntoEn, type Linea } from './trazo'

const HOJA = { ancho: 900, alto: 300 }
const linea = (...p: [number, number][]): Linea => p

/** Lo que revisa la API (`revisarTrazo`, keyloop-api `src/core/firmas.ts`). */
function vale(t: ReturnType<typeof paraEnviar>) {
  const puntos = t.lineas.flat()
  return t.lineas.length > 0 && t.lineas.length <= 300 && puntos.length <= 5_000 && t.lineas.every((l) => l.length > 0) && t.ancho > 0 && t.alto > 0
    && puntos.every((p) => p.length === 2 && p[0]! >= 0 && p[0]! <= t.ancho && p[1]! >= 0 && p[1]! <= t.alto)
}

describe('dónde cae un punto', () => {
  it('sin girar, donde se tocó', () => {
    expect(puntoEn({ x: 110, y: 70 }, { left: 10, top: 20, width: 900, height: 300 }, HOJA)).toEqual([100, 50])
  })
  it('girado, la firma se ve completa, centrada y sin deformar, y lo nuevo cae donde se toca', () => {
    // De 900 × 300 a 450 × 300: la firma se ve a la mitad y queda 75 px más abajo.
    const caja = { left: 0, top: 0, width: 450, height: 300 }
    expect(puntoEn({ x: 0, y: 75 }, caja, HOJA)).toEqual([0, 0])
    expect(puntoEn({ x: 225, y: 150 }, caja, HOJA)).toEqual([450, 150])
    // Arriba de lo que era el recuadro: sigue valiendo.
    expect(puntoEn({ x: 225, y: 0 }, caja, HOJA)).toEqual([450, -150])
  })
})

describe('lo que se guarda al dibujar', () => {
  it('un punto casi encima del anterior no se agrega', () => {
    const l = linea([10, 10])
    expect(agregarPunto(l, [10.4, 10.4])).toBe(false)
    expect(agregarPunto(l, [12, 10])).toBe(true)
    expect(l).toEqual([[10, 10], [12, 10]])
  })
  it('el camino se dibuja con líneas; un punto solo también se ve', () => {
    expect(caminoDe([linea([1, 2], [3, 4]), linea([5, 6])])).toBe('M1 2L3 4M5 6l0 0')
  })
})

describe('lo que se manda', () => {
  it('a un decimal y con la medida del recuadro; el mismo dibujo da siempre lo mismo', () => {
    const lineas = [linea([10.123456, 20.987654], [300.05, 100])]
    expect(paraEnviar(lineas, HOJA)).toEqual({ ancho: 900, alto: 300, lineas: [[[10.1, 21], [300.1, 100]]] })
    expect(JSON.stringify(paraEnviar(lineas, HOJA))).toBe(JSON.stringify(paraEnviar(lineas, HOJA)))
  })
  it('lo que quedó fuera del recuadro original agranda la medida, no se corta ni se deforma', () => {
    const t = paraEnviar([linea([-20.04, 10], [950.26, 400])], HOJA)
    expect(t).toEqual({ ancho: 970.3, alto: 400, lineas: [[[0, 10], [970.3, 400]]] })
    expect(vale(t)).toBe(true)
  })
  it('nunca pasa de 5,000 puntos ni de los 100 KB, y conserva dónde empieza y termina cada línea', () => {
    const larga = Array.from({ length: 9_001 }, (_, i): [number, number] => [(i * 7.3) % 1200, (i * 3.1) % 700])
    const t = paraEnviar([linea([1, 1]), larga, linea([5, 5], [80, 90])], { ancho: 1200, alto: 700 })
    expect(vale(t)).toBe(true)
    expect(t.lineas.flat().length).toBeGreaterThan(MAX_PUNTOS / 3)
    expect([t.lineas[0], t.lineas[1]![0], t.lineas[2]]).toEqual([[[1, 1]], [0, 0], [[5, 5], [80, 90]]])
    expect(t.lineas[1]!.at(-1)).toEqual(larga.at(-1)!.map((n) => Math.round(n * 10) / 10))
    expect(JSON.stringify(t).length).toBeLessThan(90_000)
  })
  it('muy corta: lo mismo que rechaza la API', () => {
    expect(esMuyCorta([], HOJA)).toBe(true)
    expect(esMuyCorta([linea([5, 5])], HOJA)).toBe(true)
    expect(esMuyCorta([linea([5, 5], [20, 5])], HOJA)).toBe(true)
    expect(esMuyCorta([linea([5, 5], [40, 5])], HOJA)).toBe(false)
    expect(esMuyCorta([linea([5, 5], [20, 5]), linea([50, 5], [70, 5])], HOJA)).toBe(false)
  })
  it('el tope de líneas es el de la API', () => expect(MAX_LINEAS).toBe(300))
})

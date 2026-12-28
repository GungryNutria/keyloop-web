import type { components } from '../../api/tipos'

// Spec 045: la firma dibujada. Sin DOM. Los puntos se guardan en la medida que tenía el recuadro al empezar (`Hoja`): al girar el iPad cambia cómo se
// ve, no lo que se firmó. Solo posiciones: ni tiempos ni presión.

export type Punto = [number, number]
export type Linea = Punto[]
export interface Hoja { ancho: number; alto: number }
type TrazoDto = components['schemas']['TrazoDto']

export const MAX_LINEAS = 300
export const MAX_PUNTOS = 5_000
/** Menos que esto entre dos puntos no se nota. */
const PASO = 1

/** De la pantalla a la hoja: se ve completa, centrada y sin deformar (`xMidYMid meet`). Con el recuadro girado puede caer fuera de ella, y vale. */
export function puntoEn(t: { x: number; y: number }, caja: { left: number; top: number; width: number; height: number }, hoja: Hoja): Punto {
  const escala = Math.min(caja.width / hoja.ancho, caja.height / hoja.alto)
  return [(t.x - caja.left - (caja.width - hoja.ancho * escala) / 2) / escala, (t.y - caja.top - (caja.height - hoja.alto * escala) / 2) / escala]
}

export function agregarPunto(l: Linea, p: Punto): boolean {
  const antes = l.at(-1)
  if (antes && Math.hypot(p[0] - antes[0], p[1] - antes[1]) < PASO) return false
  l.push(p)
  return true
}

export const caminoDe = (lineas: Linea[]): string => lineas.map(([a, ...resto]) => `M${a![0]} ${a![1]}${resto.length > 0 ? resto.map((p) => `L${p[0]} ${p[1]}`).join('') : 'l0 0'}`).join('')

/** La API no acepta una firma de menos de la décima parte del lado corto. */
export function esMuyCorta(lineas: Linea[], hoja: Hoja): boolean {
  const largo = lineas.reduce((s, l) => s + l.reduce((x, p, i) => (i === 0 ? 0 : x + Math.hypot(p[0] - l[i - 1]![0], p[1] - l[i - 1]![1])), 0), 0)
  return largo < Math.min(hoja.ancho, hoja.alto) * 0.1
}

const decimal = (n: number) => Math.round(n * 10) / 10
const unoDe = (l: Linea, k: number): Linea => l.filter((_, i) => i % k === 0 || i === l.length - 1)

/** Lo que viaja: a un decimal (con todos, 5,000 puntos pasan del tope de 100 KB), dentro de la medida y sin pasar de 5,000 puntos. */
export function paraEnviar(lineas: Linea[], hoja: Hoja): TrazoDto {
  let k = 1
  let pocas = lineas
  while (pocas.reduce((s, l) => s + l.length, 0) > MAX_PUNTOS) { k++; pocas = lineas.map((l) => unoDe(l, k)) }
  const puntos = pocas.map((l) => l.map(([x, y]): Punto => [decimal(x), decimal(y)]))
  let [x0, y0, x1, y1] = [0, 0, decimal(hoja.ancho), decimal(hoja.alto)]
  for (const [x, y] of puntos.flat()) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  return { ancho: decimal(x1 - x0), alto: decimal(y1 - y0), lineas: puntos.map((l) => l.map(([x, y]) => [decimal(x - x0), decimal(y - y0)])) }
}

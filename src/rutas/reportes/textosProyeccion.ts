import type { components } from '../../api/tipos'
import { formatoFecha, formatoHora, formatoMes, formatoPorcentaje, mesAbreviado } from '../../lib/formato'

// Textos y cifras derivadas de la pantalla de proyección (spec 014 T-3, diseño docs/diseno/014/spec.md). Funciones puras: el DTO
// entra tal cual y sale lo que se pinta. Los supuestos NO se arman aquí: vienen de la API (`supuestos[]`, DV-8).

export type Proyeccion = components['schemas']['ProyeccionDto']
export type PrivadaProyectada = components['schemas']['ProyeccionPrivadaDto']
export type Excluidos = components['schemas']['ExcluidosDto']
export type Segmento = components['schemas']['SegmentoRepartoDto']
export type FilaHistorial = components['schemas']['FilaHistorialProyeccionDto']
export type Etiqueta = components['schemas']['MesProyectadoDto']['etiqueta']

/** Un mes del resumen, igual para una privada (`privadas[0].meses`) que para "Todas" (`total[]`). */
export interface MesDelResumen {
  mes: string
  xCentavos: number
  yCentavos: number | null
  zCentavos: number
  probableCentavos: number
  estimadoCentavos: number
  rangoMinCentavos: number
  rangoMaxCentavos: number
  confianzaDecimas: number
  etiqueta: Etiqueta
  reparto: Segmento[]
}

export const esTodas = (p: Proyeccion) => p.alcance === 'todas'

/** "Todas" usa `total[]`; `TotalHorizonteDto` no trae `mes`, así que sale de `privadas[0].meses[i]` (como el PDF). */
export function mesesDelResumen(p: Proyeccion): MesDelResumen[] {
  const meses = p.privadas[0]?.meses ?? []
  if (!esTodas(p) || !p.total) return meses
  return p.total.map((t, i) => ({ ...t, mes: meses[i]?.mes ?? '' }))
}

/** "Demo Norte y Demo Sur", "A, B y C"; con más de 3, "4 privadas". */
export function unirNombres(nombres: readonly string[]): string {
  if (nombres.length > 3) return `${nombres.length} privadas`
  if (nombres.length <= 1) return nombres[0] ?? ''
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`
}

export function subtitulo(p: Proyeccion | undefined): string {
  if (!p || p.privadas.length === 0) return 'Residentes'
  if (esTodas(p)) return `Residentes · ${unirNombres(p.privadas.map((x) => x.nombre))}`
  const una = p.privadas[0]!
  return `Residentes · cobro por ${una.modalidad === 'por_unidad' ? 'casa' : 'TAG'} · cada periodo inicia el día ${una.diaInicioPeriodo}`
}

export function lineaDeCorrida(p: Proyeccion): string {
  const una = p.privadas[0]!
  const meses = una.meses
  return `Corrida del ${formatoFecha(una.fechaCorrida)} · ${formatoMes(meses[0]!.mes)} a ${formatoMes(meses[meses.length - 1]!.mes)}`
}

/** "DIC 2026 · mes en curso", "ENE 2027 · dentro de 1 mes", "FEB 2027 · dentro de 2 meses". */
export function etiquetaDeTarjeta(mes: string, i: number): string {
  const cuando = i === 0 ? 'mes en curso' : `dentro de ${i} ${i === 1 ? 'mes' : 'meses'}`
  return `${formatoMes(mes).toUpperCase()} · ${cuando}`
}

export const NIVEL: Record<Etiqueta, string> = { alta: 'Alta', media: 'Media', baja: 'Baja' }

export const METODO: Record<Segmento['metodo'], string> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia', sin_metodo: 'Sin método asignado' }

/** Orden del pastel y su tabla (el de la 012), con "Sin método asignado" al final y solo si tiene monto. */
export function segmentosDelPastel(reparto: readonly Segmento[]) {
  const orden: Segmento['metodo'][] = ['efectivo', 'tarjeta', 'transferencia', 'sin_metodo']
  return orden
    .map((m) => reparto.find((s) => s.metodo === m))
    .filter((s): s is Segmento => !!s && (s.metodo !== 'sin_metodo' || s.centavos > 0))
    .map((s) => ({ clave: s.metodo, etiqueta: METODO[s.metodo], centavos: s.centavos, porcentajeDecimas: s.porcentajeDecimas }))
}

const SIN_HISTORIAL = 'La mitad de lo pendiente se supone por transferencia; como todavía no hay cobros este año ni el anterior, la otra mitad queda como «Sin método asignado».'

/** Nota del reparto según `mezcla.fuente` (B3). En "Todas" va sin porcentajes: cada privada tiene los suyos. */
export function notaDeMezcla(p: Proyeccion): string {
  const fuentes = new Set(p.privadas.map((x) => x.mezcla.fuente))
  const mitad = 'La mitad de lo pendiente se supone por transferencia; la otra mitad'
  if (esTodas(p)) {
    if (fuentes.size > 1) return `${mitad}, según la mezcla de cada privada.`
    const f = [...fuentes][0]
    if (f === 'sin_historial') return SIN_HISTORIAL
    return f === 'anio_anterior' ? `${mitad}, según la mezcla por método del año anterior (aún no hay cobros este año).` : `${mitad}, según la mezcla por método del año a la fecha.`
  }
  const { fuente, porcentajes } = p.privadas[0]!.mezcla
  if (fuente === 'sin_historial') return SIN_HISTORIAL
  const pct = (m: Segmento['metodo']) => formatoPorcentaje(porcentajes.find((x) => x.metodo === m)?.porcentajeDecimas ?? 0)
  const lista = `efectivo ${pct('efectivo')}, transferencia ${pct('transferencia')} y tarjeta ${pct('tarjeta')}`
  return fuente === 'anio_anterior' ? `${mitad}, como se cobró el año anterior (aún no hay cobros este año): ${lista}.` : `${mitad}, como se cobró en el año: ${lista}.`
}

/** Décimas de a/total redondeadas (los % de "Todas" sobre las cohortes sumadas); total 0 → 0. */
const decimas = (a: number, total: number) => (total === 0 ? 0 : Math.round((1000 * a) / total))

export interface Cohorte {
  alCorriente: number
  atraso: number
  outliers: number
  porcentajeAlCorrienteDecimas: number
  porcentajeAtrasoDecimas: number
  porcentajeOutliersDecimas: number
  excluidos: Excluidos
  porCasa: boolean
}

/** La cohorte de la corrida: la de la privada o, en "Todas", la suma de todas con sus % recalculados. */
export function cohorte(p: Proyeccion): Cohorte {
  const porCasa = p.privadas.length > 0 && p.privadas.every((x) => x.modalidad === 'por_unidad')
  if (!esTodas(p) && p.privadas[0]) return { ...p.privadas[0].conteos, porCasa }
  const suma = (f: (c: PrivadaProyectada['conteos']) => number) => p.privadas.reduce((s, x) => s + f(x.conteos), 0)
  const alCorriente = suma((c) => c.alCorriente)
  const atraso = suma((c) => c.atraso)
  const outliers = suma((c) => c.outliers)
  const total = alCorriente + atraso
  const claves = Object.keys(EXCLUIDOS) as (keyof Excluidos)[]
  const excluidos = Object.fromEntries(claves.map((k) => [k, suma((c) => c.excluidos[k] ?? 0)])) as unknown as Excluidos
  return {
    alCorriente, atraso, outliers, excluidos, porCasa,
    porcentajeAlCorrienteDecimas: decimas(alCorriente, total),
    porcentajeAtrasoDecimas: decimas(atraso, total),
    porcentajeOutliersDecimas: decimas(outliers, total),
  }
}

const EXCLUIDOS: Record<keyof Excluidos, string> = {
  sacado: 'sacados',
  cancelado: 'cancelados',
  pendiente_activar: 'por activar',
  sin_cobro: 'sin cobro',
  sin_pago: 'sin pagos',
  atraso_2_o_mas: 'con 2 o más periodos de atraso',
  // Spec 019: los suspendidos no generan cobro, así que no se proyectan.
  suspendido: 'suspendidos',
}

export function fueraDeLaProyeccion(e: Excluidos): string {
  const claves = Object.keys(EXCLUIDOS) as (keyof Excluidos)[]
  // Una corrida anterior a la spec 019 (historial) no trae `suspendido`: cuenta 0.
  const n = (k: keyof Excluidos) => e[k] ?? 0
  const total = claves.reduce((s, k) => s + n(k), 0)
  return `Fuera de la proyección: ${total} (${claves.map((k) => `${EXCLUIDOS[k]} ${n(k)}`).join(', ')}).`
}

/** Párrafo bajo la lectura de la confianza (B3). */
export function comoSeMideLaConfianza(p: Proyeccion): string {
  const c = cohorte(p)
  const origenes = p.privadas[0]?.parametros.origenes ?? 0
  const medida = esTodas(p)
    ? 'Se mide en cada privada contra sus periodos anteriores.'
    : origenes >= 3
      ? `Se mide comparando, en los ${origenes} periodos anteriores, lo que se habría estimado con lo que de verdad se cobró.`
      : 'Todavía hay menos de 3 periodos para medir el acierto: se supone un error del 50 %.'
  const quienes = c.porCasa ? 'de las casas' : 'de los TAGs'
  return `${medida} Baja en cada mes siguiente porque se proyecta más lejos. Hoy la sostienen: ${formatoPorcentaje(c.porcentajeAlCorrienteDecimas)} ${quienes} al corriente, ${formatoPorcentaje(c.porcentajeAtrasoDecimas)} con 1 periodo de atraso y ${formatoPorcentaje(c.porcentajeOutliersDecimas)} con algún pago atípico.`
}

/** DV-7: "No incluidas: A (sin tarifa vigente), B (sin tarifa vigente)." (el mismo texto que el aviso del PDF). */
export const noIncluidas = (omitidas: Proyeccion['omitidas']) => `No incluidas: ${omitidas.map((o) => `${o.nombre} (sin tarifa vigente)`).join(', ')}.`

/** "ene a dic 2026"; si cruza de año, "dic 2025 a nov 2026". */
export function rangoDeColumnas(columnas: readonly string[]): string {
  const a = columnas[0]
  const b = columnas[columnas.length - 1]
  if (!a || !b) return ''
  return a.slice(0, 4) === b.slice(0, 4) ? `${mesAbreviado(a)} a ${formatoMes(b)}` : `${formatoMes(a)} a ${formatoMes(b)}`
}

export type Resultado = 'Aún no empieza' | 'En curso' | 'Dentro del rango' | 'Abajo del rango' | 'Arriba del rango'

/** Resultado de una fila del histórico (B6), calculado en la web. */
export function resultadoDe(f: Pick<FilaHistorial, 'realCentavos' | 'periodoCerrado' | 'rangoMinCentavos' | 'rangoMaxCentavos'>): Resultado {
  if (f.realCentavos === null) return 'Aún no empieza'
  if (!f.periodoCerrado) return 'En curso'
  if (f.realCentavos < f.rangoMinCentavos) return 'Abajo del rango'
  if (f.realCentavos > f.rangoMaxCentavos) return 'Arriba del rango'
  return 'Dentro del rango'
}

export interface Corrida {
  corridaId: string
  /** "15 dic 2026" o, si hay otra corrida ese día, "15 dic 2026 10:42". */
  cuando: string
  filas: FilaHistorial[]
}

/** Agrupa el histórico por corrida, en el orden de la API; con dos o más corridas el mismo día, la fecha lleva la hora. */
export function corridasDelHistorial(filas: readonly FilaHistorial[], zona: string): Corrida[] {
  const grupos = new Map<string, FilaHistorial[]>()
  for (const f of filas) grupos.set(f.corridaId, [...(grupos.get(f.corridaId) ?? []), f])
  const porDia = new Map<string, number>()
  for (const g of grupos.values()) porDia.set(g[0]!.fechaCorrida, (porDia.get(g[0]!.fechaCorrida) ?? 0) + 1)
  return [...grupos].map(([corridaId, g]) => {
    const f = g[0]!
    const fecha = formatoFecha(f.fechaCorrida)
    return { corridaId, filas: g, cuando: (porDia.get(f.fechaCorrida) ?? 0) > 1 ? `${fecha} ${formatoHora(f.corridaEn, zona)}` : fecha }
  })
}

export const nombrePdf = (fechaCorrida: string) => `proyeccion-${fechaCorrida}.pdf`

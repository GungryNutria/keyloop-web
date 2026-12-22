import type { components } from '../src/api/tipos'

// Spec 014 T-3: `ProyeccionDto` e histórico del escenario ficticio F1 (Demo Norte y Demo Sur, mar 15 dic 2026), con las mismas
// cifras que docs/diseno/014/_generar.py (frames 01, 02 y 06). Demo Poniente no tiene tarifa: en "Todas" se omite (DV-7).

type Dto = components['schemas']['ProyeccionDto']
type Privada = components['schemas']['ProyeccionPrivadaDto']
type Mes = components['schemas']['MesProyectadoDto']
type Fila = components['schemas']['FilaHistorialProyeccionDto']
type Etiqueta = Mes['etiqueta']

export const FECHA_CORRIDA = '2026-12-15'
const MESES = ['2026-12', '2027-01', '2027-02'] as const

// (x, y, z, probable, estimado, rangoMin, rangoMax, confianzaDecimas) por mes.
type Cifras = [number, number | null, number, number, number, number, number, number]
const NORTE: Cifras[] = [
  [17235000, 6120000, 12870000, 10485000, 16605000, 14067630, 18990000, 742],
  [21375000, null, 21375000, 19290000, 19290000, 12692820, 21375000, 645],
  [12510000, null, 12510000, 11070000, 11070000, 6431670, 12510000, 569],
]
const TODAS: Cifras[] = [
  [27576000, 10404000, 20592000, 16776000, 27180000, 22508208, 30384000, 720],
  [34200000, null, 34200000, 30864000, 30864000, 20308512, 34200000, 623],
  [20016000, null, 20016000, 17712000, 17712000, 10290672, 20016000, 547],
]
const CONF_SUR = [682, 590, 515]
// Demo Sur = "Todas" − Demo Norte (cifras del frame 02).
const SUR: Cifras[] = TODAS.map((t, i) => t.map((v, j) => (j === 7 ? CONF_SUR[i]! : v === null ? null : v - (NORTE[i]![j] as number))) as Cifras)

const etiqueta = (d: number): Etiqueta => (d >= 700 ? 'alta' : d >= 400 ? 'media' : 'baja')

/** Reparto del frame: 23.8 % efectivo, 11.7 % tarjeta y el resto transferencia (el centavo sobrante va a la transferencia). */
function reparto(z: number): Mes['reparto'] {
  const efectivo = Math.round(z * 0.2375)
  const tarjeta = Math.round(z * 0.1165)
  const transferencia = z - efectivo - tarjeta
  const pct = (c: number) => (z === 0 ? 0 : Math.round((1000 * c) / z))
  return [
    { metodo: 'efectivo', centavos: efectivo, porcentajeDecimas: pct(efectivo) },
    { metodo: 'tarjeta', centavos: tarjeta, porcentajeDecimas: pct(tarjeta) },
    { metodo: 'transferencia', centavos: transferencia, porcentajeDecimas: pct(transferencia) },
  ]
}

// El reparto de M es el del frame (sus % salen de la API ya redondeados; 64.5 % en la transferencia de Demo Norte).
const REPARTO_M: Mes['reparto'] = [
  { metodo: 'efectivo', centavos: 3056625, porcentajeDecimas: 238 },
  { metodo: 'tarjeta', centavos: 1499355, porcentajeDecimas: 117 },
  { metodo: 'transferencia', centavos: 8314020, porcentajeDecimas: 645 },
]
const REPARTO_M_TODAS: Mes['reparto'] = [
  { metodo: 'efectivo', centavos: 4890600, porcentajeDecimas: 238 },
  { metodo: 'tarjeta', centavos: 2398968, porcentajeDecimas: 117 },
  { metodo: 'transferencia', centavos: 13302432, porcentajeDecimas: 646 },
]

const meses = (cifras: Cifras[], repartoM?: Mes['reparto']): Mes[] =>
  cifras.map(([x, y, z, probable, estimado, mn, mx, c], i) => ({
    mes: MESES[i]!, horizonte: i + 1, xCentavos: x, yCentavos: y, zCentavos: z, probableCentavos: probable, estimadoCentavos: estimado,
    rangoMinCentavos: mn, rangoMaxCentavos: mx, errorDecimas: 0, confianzaDecimas: c, etiqueta: etiqueta(c), reparto: i === 0 && repartoM ? repartoM : reparto(z),
  }))

function privada(id: string, nombre: string, cifras: Cifras[], conteos: Privada['conteos'], repartoM?: Mes['reparto']): Privada {
  return {
    privadaId: id, nombre, modalidad: 'por_tag', fechaCorrida: FECHA_CORRIDA, diaInicioPeriodo: 1, mes: MESES[0], tarifaMensualCentavos: 45000, version: 1,
    meses: meses(cifras, repartoM),
    mezcla: { fuente: 'ytd', porcentajes: [{ metodo: 'efectivo', porcentajeDecimas: 475 }, { metodo: 'tarjeta', porcentajeDecimas: 233 }, { metodo: 'transferencia', porcentajeDecimas: 292 }] },
    conteos,
    parametros: { wapeDecimas: [180, 260, 330], pGrupoDecimas: { al_corriente: 946, atraso: 754 }, origenes: 9, avanceDecimas: 467, exposicionDecimas: 120, arranque: '2026-01', pAnualEnLineaDecimas: 0, anualidades: { enLinea: 0, total: 0 } },
  }
}

const CONTEOS_NORTE: Privada['conteos'] = {
  alCorriente: 398, atraso: 14, outliers: 9, porcentajeAlCorrienteDecimas: 966, porcentajeAtrasoDecimas: 34, porcentajeOutliersDecimas: 22,
  excluidos: { sacado: 31, cancelado: 4, pendiente_activar: 6, sin_cobro: 3, sin_pago: 12, atraso_2_o_mas: 9, suspendido: 2 },
}
const CONTEOS_SUR: Privada['conteos'] = {
  alCorriente: 241, atraso: 8, outliers: 5, porcentajeAlCorrienteDecimas: 968, porcentajeAtrasoDecimas: 32, porcentajeOutliersDecimas: 20,
  excluidos: { sacado: 18, cancelado: 3, pendiente_activar: 4, sin_cobro: 2, sin_pago: 7, atraso_2_o_mas: 5, suspendido: 1 },
}

export const SUPUESTOS_UNA = [
  'Solo residentes. Entran los TAGs al corriente o con 1 periodo de atraso al inicio de cada periodo; quedan fuera los sacados, cancelados, por activar, sin cobro, sin pagos y con 2 o más periodos de atraso. No se suponen altas ni bajas.',
  'X es lo que esa cohorte paga habitualmente (el patrón de sus últimos pagos por la tarifa vigente). Y es lo cobrado en caja en el periodo, sin IVA y neto de descuentos. Z es la parte de X de quienes aún no pagan en el periodo: no es X menos Y.',
  'Estimado = Y + lo probable de Z; el rango sale del error de los meses anteriores. Con adelantos o anualidades Y puede pasar de X, y con ello el estimado.',
  'Reparto de lo pendiente: 50 % por transferencia fijo y el otro 50 % según la mezcla por método del año a la fecha.',
  'Probabilidad de pago: 94.6 % al corriente y 75.4 % con 1 periodo de atraso. Confianza medida contra 9 periodos anteriores; baja en cada mes siguiente.',
  'Cada mes es el periodo de cobro que inicia el día 1.',
]
const SUPUESTOS_TODAS = [
  ...SUPUESTOS_UNA.slice(0, 4),
  'La probabilidad de pago y el error se miden en cada privada con sus propios pagos; la confianza total se pondera por X y baja en cada mes siguiente.',
  'Cada mes es el periodo de cobro de cada privada, anclado a su día de inicio.',
]

/** 412 TAGs ficticios con los patrones del frame 01 (mes a mes, varios meses, anualidad y con 1 periodo de atraso). */
function matriz(): NonNullable<Dto['matriz']> {
  const unidades = ['UNO-A-101', 'UNO-A-102', 'UNO-A-103', 'UNO-B-201', 'UNO-B-204', 'DOS-C-301', 'DOS-C-302', 'DOS-D-410']
  const patrones: ['al_corriente' | 'atraso', string, number[]][] = [
    ['al_corriente', '2026-11', [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0]],
    ['al_corriente', '2026-12', [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
    ['al_corriente', '2027-02', [0, 0, 3, 0, 0, 3, 0, 0, 3, 0, 0, 3]],
    ['al_corriente', '2026-12', [12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
    ['al_corriente', '2026-11', [0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 0]],
    ['atraso', '2026-10', [1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 0]],
    ['al_corriente', '2026-11', [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0]],
    ['al_corriente', '2027-03', [0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0, 0]],
  ]
  return {
    columnas: Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`),
    filas: Array.from({ length: 412 }, (_, i) => {
      const [grupo, pagadoInicio, cel] = patrones[i % patrones.length]!
      return { clave: String(10000101 + i * 7), unidad: i % 5 === 4 ? null : unidades[i % unidades.length]!, grupo, pagadoInicio, meses: cel }
    }),
  }
}

export function proyeccionNorte(corridaId: string): Dto {
  return { corridaId, alcance: 'privada', privadas: [privada('11111111-1111-4111-8111-111111111111', 'Demo Norte', NORTE, CONTEOS_NORTE, REPARTO_M)], total: null, matriz: matriz(), omitidas: [], supuestos: SUPUESTOS_UNA }
}

export function proyeccionTodas(corridaId: string): Dto {
  const privadas = [
    privada('11111111-1111-4111-8111-111111111111', 'Demo Norte', NORTE, CONTEOS_NORTE, REPARTO_M),
    privada('22222222-2222-4222-8222-222222222222', 'Demo Sur', SUR, CONTEOS_SUR),
  ]
  const total = TODAS.map(([x, y, z, probable, estimado, mn, mx, c], i) => ({
    horizonte: i + 1, xCentavos: x, yCentavos: y, zCentavos: z, probableCentavos: probable, estimadoCentavos: estimado,
    rangoMinCentavos: mn, rangoMaxCentavos: mx, confianzaDecimas: c, etiqueta: etiqueta(c), reparto: i === 0 ? REPARTO_M_TODAS : reparto(z),
  }))
  return {
    corridaId, alcance: 'todas', privadas, total, matriz: null,
    omitidas: [{ motivo: 'SIN_TARIFA', privadaId: '33333333-3333-4333-8333-333333333333', nombre: 'Demo Poniente' }],
    supuestos: SUPUESTOS_TODAS,
  }
}

// Histórico del frame 06 sin la corrida del 15 dic (esa la agrega la API simulada al correr la proyección).
type Corrida = [string, string, string, [string, number, number, number, number, number | null, boolean][]]
const ANTERIORES: Corrida[] = [
  ['00000000-0000-4000-8000-000000001212', '2026-12-12', '2026-12-12T17:20:00Z', [['2026-12', 15840000, 13210500, 18420000, 738, 6120000, false], ['2027-01', 18990000, 12301500, 21375000, 641, null, false], ['2027-02', 10830000, 6120300, 12510000, 566, null, false]]],
  ['00000000-0000-4000-8000-000000001114', '2026-11-14', '2026-11-14T16:00:00Z', [['2026-11', 16190000, 13150000, 18230000, 731, 16748000, true], ['2026-12', 16020000, 11340000, 18810000, 650, 6120000, false], ['2027-01', 18710000, 10960000, 21375000, 572, null, false]]],
  ['00000000-0000-4000-8000-000000001015', '2026-10-15', '2026-10-15T16:00:00Z', [['2026-10', 15020000, 12000000, 17100000, 702, 17495000, true], ['2026-11', 15880000, 10620000, 18230000, 621, 16748000, true], ['2026-12', 15400000, 8900000, 18810000, 548, 6120000, false]]],
]

const filaHistorial = (corridaId: string, fechaCorrida: string, corridaEn: string, [mes, est, mn, mx, c, real, cerrado]: Corrida[3][number], h: number): Fila => ({
  corridaId, fechaCorrida, corridaEn, mesObjetivo: mes, horizonte: h, xCentavos: mx, yCentavos: null, zCentavos: mx, probableCentavos: est,
  estimadoCentavos: est, rangoMinCentavos: mn, rangoMaxCentavos: mx, confianzaDecimas: c, etiqueta: etiqueta(c), realCentavos: real, periodoCerrado: cerrado,
})

export const historialF1 = (): Fila[] => ANTERIORES.flatMap(([id, f, en, filas]) => filas.map((x, i) => filaHistorial(id, f, en, x, i + 1)))

/** Las filas que una corrida de Demo Norte agrega al histórico (la de la privada activa, también en "Todas"). */
export function filasDeCorrida(dto: Dto, corridaEn: string): Fila[] {
  const norte = dto.privadas[0]!
  return norte.meses.map((m) => ({
    corridaId: dto.corridaId, fechaCorrida: norte.fechaCorrida, corridaEn, mesObjetivo: m.mes, horizonte: m.horizonte, xCentavos: m.xCentavos, yCentavos: m.yCentavos,
    zCentavos: m.zCentavos, probableCentavos: m.probableCentavos, estimadoCentavos: m.estimadoCentavos, rangoMinCentavos: m.rangoMinCentavos, rangoMaxCentavos: m.rangoMaxCentavos,
    confianzaDecimas: m.confianzaDecimas, etiqueta: m.etiqueta, realCentavos: m.yCentavos, periodoCerrado: false,
  }))
}

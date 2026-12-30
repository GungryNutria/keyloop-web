// Mes y Año (spec 054) para los e2e: datos inventados con la forma de `ReportePeriodoDto`, los del diseño (docs/diseno/reportes-mes-anio/_datos.ts) con
// `filas[].diasSinCerrar`. `comprobar()` revisa los cuadres del contrato.
// Escenario A: hoy lun 14 dic 2026, los mismos números que el Día de e2e (`reporteF1`): dic 2026 = su MTD y 2026 = su YTD.
// Escenario B: hoy mié 12 ene 2028, con 2027 completo, pagos en línea y devoluciones; oct 2027 es el mes de 31 renglones.
// Escenario C: privada que empezó el 1 oct 2026 y nunca ha cerrado un día (hoy sáb 3 oct 2026): la API no señala días sin cerrar.
import type { components } from '../src/api/tipos'
import { reporteF1 } from './reporte-f1'

export type Periodo = components['schemas']['ReportePeriodoDto']
type Fila = ReturnType<typeof fila>
const METODOS = ['efectivo', 'tarjeta', 'transferencia', 'en_linea'] as const
const CAMPO = { efectivo: 'efectivoCentavos', tarjeta: 'tarjetaCentavos', transferencia: 'transferenciaCentavos', en_linea: 'enLineaCentavos' } as const
const p2 = (n: number) => String(n).padStart(2, '0')
const decimas = (a: number, t: number) => (t === 0 ? null : Math.floor((a * 1000) / t + 0.5))
const suma = <T>(l: readonly T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0)
const exige = (si: boolean, que: string) => { if (!si) throw new Error(`No cuadra: ${que}`) }

/** `corte`: null = no hay; 'sin' = sin cerrar; [retiro, diferencia, efecto posterior o null]. */
type Corte = null | 'sin' | [number, number, number | null]
type Cortes = Periodo['cortes']
/** Spec 057: sin correcciones. */
const SIN_CORREGIR = { cortesCorregidos: 0, faltantesAlCerrarCentavos: null, sobrantesAlCerrarCentavos: null, cambioDesdeAntes: false }
const corteDe = (c: Corte): Cortes => (Array.isArray(c)
  ? { diasCerrados: 1, diasSinCerrar: 0, retiroCentavos: c[0], faltantesCentavos: Math.max(0, -c[1]), sobrantesCentavos: Math.max(0, c[1]), diasConCambios: c[2] === null ? 0 : 1, efectoPosteriorCentavos: c[2] ?? 0, ...SIN_CORREGIR }
  : { diasCerrados: 0, diasSinCerrar: c === 'sin' ? 1 : 0, retiroCentavos: null, faltantesCentavos: null, sobrantesCentavos: null, diasConCambios: 0, efectoPosteriorCentavos: 0, ...SIN_CORREGIR })
function fila(clave: string, [e, t, tr, l]: readonly number[], gastos: number, devoluciones: number, tickets: number, cortes: Cortes) {
  const cobrado = e! + t! + tr! + l!
  return { clave, efectivoCentavos: e!, tarjetaCentavos: t!, transferenciaCentavos: tr!, enLineaCentavos: l!, cobradoCentavos: cobrado, gastosCentavos: gastos, devolucionesCentavos: devoluciones, netoCentavos: cobrado - gastos - devoluciones, tickets, cortes }
}
function juntar(cs: readonly Cortes[]): Cortes {
  const cerrados = suma(cs, (c) => c.diasCerrados)
  const o = (k: 'retiroCentavos' | 'faltantesCentavos' | 'sobrantesCentavos') => (cerrados ? suma(cs, (c) => c[k] ?? 0) : null)
  return { diasCerrados: cerrados, diasSinCerrar: suma(cs, (c) => c.diasSinCerrar), retiroCentavos: o('retiroCentavos'), faltantesCentavos: o('faltantesCentavos'), sobrantesCentavos: o('sobrantesCentavos'), diasConCambios: suma(cs, (c) => c.diasConCambios), efectoPosteriorCentavos: suma(cs, (c) => c.efectoPosteriorCentavos), ...SIN_CORREGIR }
}
const resumir = (clave: string, fs: readonly Fila[]) => fila(clave, METODOS.map((m) => suma(fs, (f) => f[CAMPO[m]])), suma(fs, (f) => f.gastosCentavos), suma(fs, (f) => f.devolucionesCentavos), suma(fs, (f) => f.tickets), juntar(fs.map((f) => f.cortes)))

function dto(tipo: 'mes' | 'anio', periodo: string, hoy: string, datosDesde: string | null, filas: Fila[], devolucionEfectivo = 0): Periodo {
  const t = resumir(periodo, filas)
  const enCurso = hoy.startsWith(periodo)
  const fin = tipo === 'anio' ? `${periodo}-12-31` : `${periodo}-${p2(new Date(Date.UTC(+periodo.slice(0, 4), +periodo.slice(5), 0)).getUTCDate())}`
  const metodos = METODOS.filter((m) => m !== 'en_linea' || t.enLineaCentavos > 0)
  return {
    tipo, periodo, desde: tipo === 'anio' ? `${periodo}-01-01` : `${periodo}-01`, hasta: enCurso ? hoy : fin, hoy, enCurso, datosDesde,
    privada: { id: '11111111-1111-4111-8111-111111111111', nombre: 'Demo Norte' }, empresa: 'Accesos Demo', zonaHoraria: 'America/Monterrey', metodos,
    resultados: {
      filas: metodos.map((m) => { const g = m === 'efectivo' ? t.gastosCentavos : 0; return { etiqueta: m, valores: [t[CAMPO[m]], -g], total: t[CAMPO[m]] - g } }),
      ...(t.devolucionesCentavos ? { reembolsos: { totalCentavos: -t.devolucionesCentavos, porMetodo: [{ metodo: 'efectivo', centavos: -devolucionEfectivo }, { metodo: 'transferencia', centavos: devolucionEfectivo - t.devolucionesCentavos }] } } : {}),
      totalesColumna: [t.cobradoCentavos, -t.gastosCentavos], granTotal: t.netoCentavos,
    },
    formaDePago: { segmentos: metodos.map((m) => ({ metodo: m, centavos: t[CAMPO[m]], porcentajeDecimas: decimas(t[CAMPO[m]], t.cobradoCentavos) })), granTotalCentavos: t.cobradoCentavos },
    tickets: t.tickets, cortes: t.cortes,
    filas: filas.map((f) => ({ ...f, cortes: f.cortes.diasCerrados, diasSinCerrar: f.cortes.diasSinCerrar })),
  }
}

// ---------- A: dic 2026 = MTD del Día; oct y nov, lo que falta para su YTD ----------
const F1 = reporteF1()
const CORTES_DIC: Record<number, Corte> = { 1: [2300000, 0, null], 2: [0, 0, null], 3: [700000, 0, null], 4: 'sin', 5: [400000, 2000, null], 7: [600000, 0, null], 8: [600000, 0, null], 9: 'sin', 10: [600000, 0, null], 11: [0, 0, null], 12: [700000, 0, null], 14: [600000, -5000, 4550] }
const TICKETS_DIC = [0, 15, 14, 18, 13, 20, 0, 19, 17, 15, 14, 17, 31, 0, 17]
const dic2026 = F1.recaudacionDiaria.dias.map((d) => fila(d.fecha, [d.efectivoCentavos, d.tarjetaCentavos, d.transferenciaCentavos, 0], F1.gastoDiario.dias[d.dia - 1]!.centavos, 0, TICKETS_DIC[d.dia]!, corteDe(CORTES_DIC[d.dia] ?? null)))
{
  // El efectivo: lo que venía de nov más lo del mes, menos los retiros, deja los $4,215.30 con que abre el 14 en Día.
  let caja = 2059830
  for (const f of dic2026) {
    if (f.clave === '2026-12-14') exige(caja === 421530, `saldo inicial del 14 dic (${caja})`)
    const c = f.cortes
    caja += f.efectivoCentavos - f.gastosCentavos + (c.sobrantesCentavos ?? 0) - (c.faltantesCentavos ?? 0)
    exige((c.retiroCentavos ?? 0) <= caja, `retiro mayor que la caja, ${f.clave}`)
    caja -= c.retiroCentavos ?? 0
  }
}
const meses2026 = [
  ...Array.from({ length: 9 }, (_, i) => fila(`2026-${p2(i + 1)}`, [0, 0, 0, 0], 0, 0, 0, corteDe(null))),
  fila('2026-10', [9412500, 3870000, 5415500, 0], 6124000, 0, 214, { diasCerrados: 24, diasSinCerrar: 2, retiroCentavos: 2000000, faltantesCentavos: 12000, sobrantesCentavos: 4500, diasConCambios: 1, efectoPosteriorCentavos: -60000, ...SIN_CORREGIR }),
  fila('2026-11', [10355000, 4439000, 5925000, 0], 7291500, 0, 251, { diasCerrados: 25, diasSinCerrar: 0, retiroCentavos: 2500000, faltantesCentavos: 8000, sobrantesCentavos: 3000, diasConCambios: 0, efectoPosteriorCentavos: 0, ...SIN_CORREGIR }),
  resumir('2026-12', dic2026),
]

// ---------- B: 2027 día por día ----------
let semilla = 5
const azar = () => ((semilla = (semilla * 48271) % 2147483647) / 2147483647)
let caja = 512000
let devEfectivoOct = 0, devEfectivo2027 = 0
const dias2027 = Array.from({ length: 12 }, (_, m) => Array.from({ length: new Date(Date.UTC(2027, m + 1, 0)).getUTCDate() }, (_, i) => {
  const d = i + 1, clave = `2027-${p2(m + 1)}-${p2(d)}`
  const domingo = new Date(`${clave}T00:00:00Z`).getUTCDay() === 0
  // Se cobra más del 1 al 5, cuando vence el mes.
  const k = domingo ? 0 : Math.round((d <= 5 ? 9 : 2) + azar() * 4)
  const e = k * 70000, t = Math.floor(k * 0.6) * 70000, tr = Math.floor(k * 0.7) * 70000
  const l = d === 10 || d === 24 || (domingo && azar() < 0.5) ? 70000 : 0
  const gastos = domingo || azar() < 0.62 ? 0 : 18000 + Math.floor(azar() * 22) * 9550
  const devE = k > 0 && azar() < 0.045 ? 35000 : 0, devT = k > 0 && (azar() < 0.03 || clave === '2027-10-21') ? 70000 : 0
  if (m === 9) devEfectivoOct += devE
  devEfectivo2027 += devE
  let corte: Corte = null
  caja += e - gastos - devE
  if (!domingo) {
    const sin = m === 9 ? [8, 19, 28].includes(d) : azar() < 0.03
    if (sin) corte = 'sin'
    else {
      const z = azar()
      const dif = m === 9 ? ({ 6: -12000, 13: 4500, 22: -5000 } as Record<number, number>)[d] ?? 0 : z < 0.06 ? -5000 : z < 0.09 ? -12000 : z < 0.13 ? 2000 : 0
      caja += dif
      const retiro = caja > 900000 ? Math.floor((caja - 200000) / 100000) * 100000 : 0
      caja -= retiro
      const cambio = m === 9 ? ({ 4: -35000, 15: 45000 } as Record<number, number>)[d] ?? null : azar() < 0.02 ? 25000 : null
      corte = [retiro, dif, cambio]
    }
  }
  exige(caja >= 0, `caja negativa ${clave}`)
  return fila(clave, [e, t, tr, l], gastos, devE + devT, k * 2 + (l ? 1 : 0), corteDe(corte))
}))

const c3 = [[455000, 245000, 385000, 0], [350000, 210000, 245000, 0], [280000, 140000, 175000, 0]]
export const PERIODOS: Record<string, Periodo> = {
  'A/mes/2026-12': dto('mes', '2026-12', '2026-12-14', '2026-10-01', dic2026),
  'A/anio/2026': dto('anio', '2026', '2026-12-14', '2026-10-01', meses2026),
  'A/mes/2026-09': dto('mes', '2026-09', '2026-12-14', '2026-10-01', Array.from({ length: 30 }, (_, i) => fila(`2026-09-${p2(i + 1)}`, [0, 0, 0, 0], 0, 0, 0, corteDe(null)))),
  'B/mes/2027-10': dto('mes', '2027-10', '2028-01-12', '2026-10-01', dias2027[9]!, devEfectivoOct),
  'B/anio/2027': dto('anio', '2027', '2028-01-12', '2026-10-01', dias2027.map((ds, i) => resumir(`2027-${p2(i + 1)}`, ds)), devEfectivo2027),
  'C/mes/2026-10': dto('mes', '2026-10', '2026-10-03', '2026-10-01', c3.map((c, i) => fila(`2026-10-0${i + 1}`, c, i === 1 ? 64550 : 0, 0, [14, 11, 8][i]!, corteDe(null)))),
}

export function comprobar(): void {
  for (const [k, p] of Object.entries(PERIODOS)) {
    const s = (c: 'cobradoCentavos' | 'gastosCentavos' | 'devolucionesCentavos' | 'netoCentavos' | 'tickets' | 'cortes') => suma(p.filas, (f) => f[c])
    const t = { cobradoCentavos: s('cobradoCentavos'), gastosCentavos: s('gastosCentavos'), devolucionesCentavos: s('devolucionesCentavos'), netoCentavos: s('netoCentavos'), tickets: s('tickets'), cortes: s('cortes') }
    exige(t.netoCentavos === t.cobradoCentavos - t.gastosCentavos - t.devolucionesCentavos && -t.gastosCentavos === p.resultados.totalesColumna[1], `${k}: neto`)
    exige(suma(p.filas, (f) => f.diasSinCerrar) === p.cortes.diasSinCerrar, `${k}: días sin cerrar`)
    exige(p.resultados.granTotal === t.netoCentavos && p.resultados.totalesColumna[0] === t.cobradoCentavos && p.formaDePago.granTotalCentavos === t.cobradoCentavos, `${k}: totales`)
    exige(suma(p.resultados.filas, (f) => f.total) + (p.resultados.reembolsos?.totalCentavos ?? 0) === t.netoCentavos, `${k}: métodos`)
    exige(suma(p.resultados.reembolsos?.porMetodo ?? [], (x) => x.centavos) === -t.devolucionesCentavos, `${k}: devoluciones`)
    exige(p.tickets === t.tickets && p.cortes.diasCerrados === t.cortes, `${k}: tickets y cortes`)
  }
  const igual = (r: typeof F1.resultados.mtd, p: Periodo, q: string) => {
    exige(r.granTotal === p.resultados.granTotal && r.filas.every((f, i) => f.total === p.resultados.filas[i]!.total && f.valores[0] === p.resultados.filas[i]!.valores[0]), q)
  }
  igual(F1.resultados.mtd, PERIODOS['A/mes/2026-12']!, 'dic 2026 = MTD de Día')
  igual(F1.resultados.ytd, PERIODOS['A/anio/2026']!, '2026 = YTD de Día')
  const enAnio = PERIODOS['B/anio/2027']!.filas[9]!, mes = PERIODOS['B/mes/2027-10']!
  exige(enAnio.netoCentavos === mes.resultados.granTotal && enAnio.tickets === mes.tickets && enAnio.cortes === mes.cortes.diasCerrados, 'oct 2027 en el Año = Mes')
}

/** Un mes sin ningún movimiento, para probar los límites del selector y «Sin datos». */
export const mesVacio = (periodo: string, hoy: string, datosDesde: string | null): Periodo =>
  dto('mes', periodo, hoy, datosDesde, Array.from({ length: new Date(Date.UTC(+periodo.slice(0, 4), +periodo.slice(5), 0)).getUTCDate() }, (_, i) => fila(`${periodo}-${p2(i + 1)}`, [0, 0, 0, 0], 0, 0, 0, corteDe(null))))

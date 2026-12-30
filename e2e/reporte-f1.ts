import type { components } from '../src/api/tipos'
import { productividadDe } from './reporte-037'

// Spec 012 T-3: `ReporteCierreDto` del escenario ficticio F1 (Demo Norte, lun 14 dic 2026), armado con las mismas constantes que
// docs/diseno/010-012/_generar.py, el oráculo de los frames 14 a 16. Si cambian allá, cambian aquí.
// Frame 14 (`reporteF1`): día cerrado a las 21:03 y recalculado en vivo (D-8): después del cierre se anuló el ticket 1287
// (efectivo $600.00, el único de las 18:00) y se canceló el gasto 15 ($645.50). Solo "Efectivo en caja" sale del cierre.
// Frame 15 (`reporteF1Vacio`): el mismo día sin tickets, sin gastos y sin cerrar.

type Reporte = components['schemas']['ReporteCierreDto']
type Metodo = Reporte['metodos'][number]
// Los fixtures son del reporte de antes de la F2 (sin pagos en línea): `en_linea` va en 0 en la recaudación diaria.
type PorMetodo = Record<Exclude<Metodo, 'en_linea'>, number>

const METODOS: Exclude<Metodo, 'en_linea'>[] = ['efectivo', 'tarjeta', 'transferencia']
const FECHA = '2026-12-14'

const DIA: PorMetodo = { efectivo: 685000, tarjeta: 360000, transferencia: 480000 }
const MTD: PorMetodo = { efectivo: 7124000, tarjeta: 4839000, transferencia: 6280000 }
const YTD: PorMetodo = { efectivo: 26891500, tarjeta: 13148000, transferencia: 17620500 }
const G_DIA = 232550
const G_MTD = 2411850
const G_YTD = 15827350
const GASTO_MES: (number | null)[] = [null, null, null, null, null, null, null, null, null, 6124000, 7291500, 2411850]
const BASE: Record<number, [number, number, number]> = {
  1: [520000, 310000, 450000], 2: [480000, 290000, 400000], 3: [610000, 350000, 520000], 4: [450000, 300000, 380000],
  5: [700000, 410000, 600000], 6: [0, 0, 0], 7: [650000, 420000, 560000], 8: [590000, 380000, 490000],
  9: [530000, 330000, 470000], 10: [480000, 350000, 450000], 11: [560000, 400000, 520000], 13: [0, 0, 0],
}
const POST_ING: PorMetodo = { efectivo: 60000, tarjeta: 0, transferencia: 0 }
const POST_G = 64550
const SALDO_INI = 421530
const RETIRO = 600000

/** Como `decimas` del oráculo y `src/core/reporte-cierre.ts` de la API: medio hacia arriba; `null` si el total es 0. */
const decimas = (parte: number, total: number) => (total === 0 ? null : Math.floor((parte * 1000) / total + 0.5))
const menos = (a: PorMetodo, b: PorMetodo): PorMetodo => ({ efectivo: a.efectivo - b.efectivo, tarjeta: a.tarjeta - b.tarjeta, transferencia: a.transferencia - b.transferencia })
const suma = (x: PorMetodo) => x.efectivo + x.tarjeta + x.transferencia
const quien = (nombre: string, id: string) => ({ id, nombre })

function tabla(ing: PorMetodo, gastos: number) {
  return {
    filas: METODOS.map((m) => {
      const g = m === 'efectivo' ? gastos : 0
      return { etiqueta: m, valores: [ing[m], -g], total: ing[m] - g }
    }),
    totalesColumna: [suma(ing), -gastos],
    granTotal: suma(ing) - gastos,
  }
}

function forma(x: PorMetodo) {
  const total = suma(x)
  return { segmentos: METODOS.map((m) => ({ metodo: m, centavos: x[m], porcentajeDecimas: decimas(x[m], total) })), granTotalCentavos: total }
}

const GASTOS = [
  { folio: 13, hora: '08:31', concepto: 'Focos para la caseta', autorizo: null, registradoPor: quien('caja.norte', 'u1'), estado: 'cancelado' as const, montoCentavos: 32000 },
  { folio: 14, hora: '09:12', concepto: 'Garrafones de agua', autorizo: 'Administración', registradoPor: quien('caja.norte', 'u1'), estado: 'registrado' as const, montoCentavos: 18000 },
  { folio: 15, hora: '12:05', concepto: 'Material de limpieza', autorizo: null, registradoPor: quien('caja.norte', 'u1'), estado: 'cancelado' as const, montoCentavos: 64550 },
  { folio: 16, hora: '17:40', concepto: 'Pago de jardinería (quincena)', autorizo: 'Administración', registradoPor: quien('super.norte', 'u3'), estado: 'registrado' as const, montoCentavos: 150000 },
]

// Spec 037: los 17 tickets que siguen vigentes (15 titulares; el 1287 se anuló). Suman lo mismo por método que el DÍA de los frames:
// $6,250.00 en efectivo, $3,600.00 con tarjeta y $4,800.00 por transferencia. De 09 a 17, con las 13 y las 14 sin tickets.
const TICKETS: Reporte['ingresosDelDia']['tickets'] = ([
  ['09:04', 'efectivo', 60000], ['09:20', 'efectivo', 60000], ['09:41', 'tarjeta', 60000], ['10:02', 'transferencia', 60000], ['10:15', 'efectivo', 60000],
  ['10:48', 'tarjeta', 60000], ['11:07', 'efectivo', 205000], ['11:33', 'transferencia', 120000], ['12:10', 'efectivo', 60000], ['12:26', 'tarjeta', 180000],
  ['15:05', 'transferencia', 180000], ['15:37', 'efectivo', 60000], ['16:01', 'efectivo', 60000], ['16:20', 'transferencia', 60000], ['16:44', 'efectivo', 60000],
  ['17:12', 'tarjeta', 60000], ['17:30', 'transferencia', 60000],
] as const).map(([hora, metodo, totalCentavos], i) => ({
  folio: 1271 + i + (i > 15 ? 1 : 0), hora, metodo, totalCentavos, titularNombre: `Titular Ficticio ${(i % 15) + 1}`, conceptos: [], anulado: false, ticketCentavos: totalCentavos, saldoAplicadoCentavos: 0, sustituyeFolio: null,
  periodos: [{ desde: '2026-12', hasta: '2026-12' }],
}))
// El gasto de los días anteriores suma G_MTD − G_DIA; el del 14 sale de los gastos del día.
const GASTO_DE_DIA: Record<number, number> = { 2: 500000, 5: 750000, 9: 429300, 11: 500000 }

function armar(vacio: boolean): Reporte {
  // Lo que se le quita a lo registrado: todo el día (vacío) o solo lo anulado y cancelado después del cierre (D-8).
  const quitarIng = vacio ? DIA : POST_ING
  const quitarG = vacio ? G_DIA : POST_G
  const dia = menos(DIA, quitarIng)
  const mtd = menos(MTD, quitarIng)
  const ytd = menos(YTD, quitarIng)
  const gDia = G_DIA - quitarG
  const gMtd = G_MTD - quitarG
  const gYtd = G_YTD - quitarG
  const gastoMes = GASTO_MES.map((v, i) => (i === 11 && v !== null ? v - quitarG : v))

  // Recaudación 1..14 dic: el 12 absorbe la diferencia para cuadrar con el MTD registrado; el 14 es el DÍA.
  const base: Record<number, [number, number, number]> = { ...BASE }
  base[12] = METODOS.map((m, i) => MTD[m] - DIA[m] - Object.values(BASE).reduce((s, v) => s + v[i]!, 0)) as [number, number, number]
  base[14] = [dia.efectivo, dia.tarjeta, dia.transferencia]
  const totalMes = suma(mtd)
  const dias = Object.keys(base).map(Number).sort((a, b) => a - b).map((d) => {
    const [e, t, tr] = base[d]!
    return { dia: d, fecha: `2026-12-${String(d).padStart(2, '0')}`, efectivoCentavos: e, tarjetaCentavos: t, transferenciaCentavos: tr, enLineaCentavos: 0, totalCentavos: e + t + tr, porcentajeDecimas: decimas(e + t + tr, totalMes) }
  })

  const tickets = vacio ? [] : TICKETS
  const esperado = SALDO_INI + DIA.efectivo - G_DIA
  const contado = esperado - 5000

  return {
    fecha: FECHA,
    hoy: FECHA,
    dineroRetenido: [],
    anuladosSinAutorizacion: { filas: [], porUsuario: [], total: { veces: 0, devueltoCentavos: 0, cobradoCentavos: 0 } },
    privada: { id: '11111111-1111-4111-8111-111111111111', nombre: 'Demo Norte' },
    empresa: 'InnovAccess',
    zonaHoraria: 'America/Monterrey',
    estado: vacio ? 'abierto' : 'cerrado',
    mtdDesde: '2026-12-01',
    ytdDesde: '2026-01-01',
    datosDesde: '2026-10-01',
    metodos: METODOS,
    resultados: { dia: tabla(dia, gDia), mtd: tabla(mtd, gMtd), ytd: tabla(ytd, gYtd) },
    formaDePago: { dia: forma(dia), mtd: forma(mtd), ytd: forma(ytd) },
    efectivoEnCaja: vacio ? null : {
      cerradoPor: quien('super.norte', 'u3'),
      cerradoEn: '2026-12-15T03:03:00.000Z',
      horaCierre: '21:03',
      saldoInicialCentavos: SALDO_INI,
      efectivoCobradoCentavos: DIA.efectivo,
      gastosEfectivoCentavos: G_DIA,
      retiroBancoCentavos: RETIRO,
      saldoCalculadoCentavos: esperado - RETIRO,
      ajusteSaldoCentavos: 0,
      saldoAContinuarCentavos: esperado - RETIRO,
      contadoCentavos: contado,
      diferenciaCentavos: contado - esperado,
      movimientosPosteriores: 2,
      efectoPosteriorCentavos: -POST_ING.efectivo + POST_G,
      correccionesCentavos: 0, correcciones: 0, original: null, saldoInicialCorregido: null,
    },
    productividad: productividadDe(tickets),
    recaudacionDiaria: {
      dias,
      total: { efectivoCentavos: mtd.efectivo, tarjetaCentavos: mtd.tarjeta, transferenciaCentavos: mtd.transferencia, enLineaCentavos: 0, totalCentavos: totalMes },
    },
    gastosYtdPorMes: {
      meses: gastoMes.map((v, i) => ({ mes: `2026-${String(i + 1).padStart(2, '0')}`, centavos: v, porcentajeDecimas: v === null ? null : decimas(v, gYtd) })),
      totalCentavos: gYtd,
    },
    gastosDelDia: vacio ? { items: [], totalCentavos: 0 } : { items: GASTOS, totalCentavos: gDia },
    reembolsosDelDia: [],
    ingresosDelDia: { tickets, totalCentavos: suma(dia) },
    gastoDiario: {
      dias: dias.map(({ dia: d, fecha }) => {
        const centavos = d === 14 ? gDia : (GASTO_DE_DIA[d] ?? 0)
        return { dia: d, fecha, centavos, porcentajeDecimas: decimas(centavos, gMtd) }
      }),
      totalCentavos: gMtd,
    },
    ajustes: vacio ? [] : [
      { tipo: 'ticket_anulado', folio: 1287, fechaOperacion: FECHA, fechaAjuste: FECHA, horaAjuste: '21:30', anteriorCentavos: 60000, nuevoCentavos: 0, diferenciaCentavos: -60000, motivo: 'Se cobró el TAG equivocado.' },
      { tipo: 'gasto_cancelado', folio: 15, fechaOperacion: FECHA, fechaAjuste: FECHA, horaAjuste: '21:34', anteriorCentavos: POST_G, nuevoCentavos: 0, diferenciaCentavos: -POST_G, motivo: null },
    ],
  }
}

export const reporteF1 = () => armar(false)
export const reporteF1Vacio = () => armar(true)

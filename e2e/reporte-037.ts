import type { components } from '../src/api/tipos'

// Spec 037 T-3: `ReporteCierreDto` de los tres escenarios de los mockups aprobados (normal, vacío y pesado), con los mismos datos
// sintéticos de su generador para comparar pantalla contra mockup. Nombres, folios y montos inventados; mensualidad ficticia $437.50.

type Reporte = components['schemas']['ReporteCierreDto']
type Ticket = components['schemas']['TicketDelDiaDto']
type Ajuste = components['schemas']['AjusteReporteDto']
type Gasto = Reporte['gastosDelDia']['items'][number]
type Metodo = Ticket['metodo']
type PorMetodo = Record<Metodo, number>
type SinFolio = Omit<Ticket, 'folio'>

const METODOS: Metodo[] = ['efectivo', 'tarjeta', 'transferencia', 'en_linea']
const suma = <T>(l: readonly T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0)
export const decimas = (parte: number, total: number) => (total === 0 ? null : Math.floor((parte * 1000) / total + 0.5))
const porMetodo = (f: (m: Metodo) => number): PorMetodo => ({ efectivo: f('efectivo'), tarjeta: f('tarjeta'), transferencia: f('transferencia'), en_linea: f('en_linea') })

/** Productividad con la regla de keyloop-api (spec 037): el rango lo fijan los cobros en caja; un pago en línea fuera de él sale en su hora. */
export function productividadDe(tickets: readonly Ticket[]): Reporte['productividad'] {
  const horaDe = (t: Ticket) => Number(t.hora.slice(0, 2))
  const enCaja = tickets.filter((t) => t.metodo !== 'en_linea')
  const primeraHora = enCaja.length ? Math.min(...enCaja.map(horaDe)) : null
  const ultimaHora = enCaja.length ? Math.max(...enCaja.map(horaDe)) : null
  const horasDeReloj = primeraHora === null || ultimaHora === null ? 0 : ultimaHora - primeraHora + 1
  const totalCentavos = suma(tickets, (t) => t.totalCentavos)
  const horas = Array.from({ length: 24 }, (_, hora) => {
    const l = tickets.filter((t) => horaDe(t) === hora)
    const total = suma(l, (t) => t.totalCentavos)
    return { hora, tickets: l.length, totalCentavos: total, ticketPromedioCentavos: l.length ? Math.floor(total / l.length + 0.5) : 0, clientes: new Set(l.map((t) => t.titularNombre)).size }
  }).filter((h) => h.tickets > 0 || (primeraHora !== null && ultimaHora !== null && h.hora >= primeraHora && h.hora <= ultimaHora))
  return {
    clientesAtendidos: new Set(tickets.map((t) => t.titularNombre)).size,
    tickets: tickets.length,
    totalCentavos,
    horasConActividad: horas.filter((h) => h.tickets > 0).length,
    ticketsEnCaja: enCaja.length,
    horasDeReloj,
    primeraHora,
    ultimaHora,
    ticketsPorHoraDecimas: horasDeReloj ? Math.floor((enCaja.length * 10) / horasDeReloj + 0.5) : 0,
    ticketPromedioCentavos: tickets.length ? Math.floor(totalCentavos / tickets.length + 0.5) : 0,
    horas,
  }
}

const indice = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1
const deIndice = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`

/** `p`: un [desde, hasta] por TAG (se unen los contiguos o traslapados, como en la API); `conceptos`: lo que cobró además de los meses. */
function ticket(hora: string, titularNombre: string, metodo: Metodo, p: [string, string][], conceptos: Ticket['conceptos'] = []): SinFolio {
  const unidos: [number, number][] = []
  for (const [d, h] of p.map(([a, b]): [number, number] => [indice(a), indice(b)]).sort((a, b) => a[0] - b[0])) {
    const u = unidos.at(-1)
    if (u && d <= u[1] + 1) u[1] = Math.max(u[1], h)
    else unidos.push([d, h])
  }
  const total = suma(p, ([d, h]) => (indice(h) - indice(d) + 1) * 43750) + conceptos.length * 25000
  return {
    hora, titularNombre, metodo, conceptos, anulado: false, saldoAplicadoCentavos: 0, sustituyeFolio: null,
    periodos: unidos.map(([d, h]) => ({ desde: deIndice(d), hasta: deIndice(h) })),
    totalCentavos: total, ticketCentavos: total,
  }
}

const D = '2026-12'
const NORMAL: SinFolio[] = [
  ticket('08:12', 'Ludovico Barrientos Ficticio', 'en_linea', [[D, D]]),
  ticket('09:06', 'Clorinda Peñaflor Ejemplo', 'efectivo', [[D, D]]),
  ticket('09:31', 'Teodosio Ventura Muestra', 'efectivo', [[D, D], [D, D]]),
  ticket('09:48', 'Teodosio Ventura Muestra', 'efectivo', [], ['nuevo_tag']),
  ticket('10:15', 'Transportes Imaginarios del Valle, S.A. de C.V. (cuadrilla de mantenimiento)', 'transferencia', [['2026-11', '2028-04']]),
  ticket('10:52', 'Eufrasia Montero Demo', 'tarjeta', [['2026-10', D]]),
  ticket('11:20', 'Hermenegildo Saldaña Ficticio', 'efectivo', [[D, D]]),
  ticket('12:03', 'Obdulia Carranco Ejemplo', 'tarjeta', [['2027-01', '2027-12']]),
  ticket('12:37', 'Casimiro Loredo Muestra', 'transferencia', [['2026-09', '2026-09'], [D, D], ['2027-02', '2027-06']]),
  ticket('13:11', 'Perpetua Anzaldúa Demo', 'efectivo', [[D, D]]),
  ticket('16:25', 'Wenceslao Ibarrola Ficticio', 'efectivo', [], ['porta_tag']),
  ticket('16:58', 'Domitila Quintanar Ejemplo', 'tarjeta', [[D, D]], ['nuevo_tag']),
  ticket('17:22', 'Fulgencio Ochoterena Muestra', 'efectivo', [[D, '2027-01']]),
  ticket('18:09', 'Leocadia Villaseca Demo', 'en_linea', [[D, D]]),
]

const azar = (semilla: number) => () => ((semilla = (semilla * 48271) % 2147483647) / 2147483647)
const PILA = ['Clorinda', 'Teodosio', 'Eufrasia', 'Obdulia', 'Casimiro', 'Perpetua', 'Wenceslao', 'Domitila', 'Fulgencio', 'Leocadia', 'Ludovico', 'Hermenegildo', 'Escolástica']
const APELLIDO = ['Peñaflor', 'Ventura', 'Montero', 'Carranco', 'Loredo', 'Anzaldúa', 'Ibarrola', 'Quintanar', 'Ochoterena', 'Villaseca', 'Barrientos']
const FIN = ['Ejemplo', 'Ficticio', 'Muestra', 'Demo']

function pesados(): SinFolio[] {
  const r = azar(37)
  const l: SinFolio[] = []
  for (const [h, k] of [[8, 3], [9, 6], [10, 7], [11, 6], [12, 5], [13, 3], [14, 2], [15, 2], [16, 5], [17, 6], [18, 4], [19, 3]] as const) {
    for (const m of Array.from({ length: k }, () => Math.floor(r() * 60)).sort((a, b) => a - b)) {
      const n = l.length
      const v = r()
      const z = r()
      const metodo: Metodo = v < 0.46 ? 'efectivo' : v < 0.7 ? 'tarjeta' : v < 0.9 ? 'transferencia' : 'en_linea'
      const p: [string, string][] = z < 0.12 ? [] : z < 0.6 ? [['2027-01', '2027-01']] : z < 0.75 ? [[D, '2027-01']] : z < 0.9 ? [['2027-01', '2027-06']] : [['2027-01', '2027-12']]
      const nombre = n === 24 ? l[22]!.titularNombre : `${PILA[n % 13]} ${APELLIDO[n % 11]} ${FIN[n % 4]}`
      l.push(ticket(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, nombre, metodo, p, z < 0.06 ? ['nuevo_tag'] : z < 0.12 ? ['porta_tag'] : []))
    }
  }
  return l
}

const quien = (nombre: string) => ({ id: nombre, nombre })
const gasto = (folio: number, hora: string, concepto: string, autorizo: string | null, registro: string, montoCentavos: number, estado: Gasto['estado'] = 'registrado'): Gasto =>
  ({ folio, hora, concepto, autorizo, registradoPor: quien(registro), estado, montoCentavos })
const G_NORMAL = [
  gasto(61, '08:40', 'Garrafones de agua para la caseta', 'Administración', 'caja.norte', 18000),
  gasto(62, '12:20', 'Material de limpieza', null, 'caja.norte', 64550, 'cancelado'),
  gasto(63, '17:40', 'Jardinería, primera quincena', 'Administración', 'super.norte', 150000),
]
const G_PESADO = [
  gasto(88, '09:15', 'Garrafones de agua para la caseta', 'Administración', 'caja.norte', 18000),
  gasto(89, '13:30', 'Reparación de la pluma de salida', 'Administración', 'super.norte', 327550),
]

const ajuste = (tipo: Ajuste['tipo'], folio: number | null, fechaOperacion: string, fechaAjuste: string, horaAjuste: string, anteriorCentavos: number, nuevoCentavos: number, motivo: string): Ajuste =>
  ({ tipo, folio, fechaOperacion, fechaAjuste, horaAjuste, anteriorCentavos, nuevoCentavos, diferenciaCentavos: nuevoCentavos - anteriorCentavos, motivo })
const AJUSTES = [
  ajuste('ticket_anulado', 2036, '2026-11-28', '2026-12-02', '10:12', 87500, 0, 'Se cobró dos veces el mismo TAG; el pago bueno es el ticket 2035.'),
  ajuste('saldo_ajustado', null, '2026-12-09', '2026-12-10', '08:31', 273980, 278980, 'Aparecieron $50.00 al recontar el fondo de caja.'),
  ajuste('ticket_anulado', 2124, '2026-12-17', '2026-12-17', '11:34', 525000, 0, 'La persona pidió pagar solo un mes y se capturó la anualidad completa. Se revisó con ella en la ventanilla, se devolvió el dinero en el momento y firmó de conformidad. El cobro correcto se hizo después, en otro ticket del mismo día, con la misma forma de pago y a nombre del mismo titular.'),
  ajuste('gasto_cancelado', 62, '2026-12-17', '2026-12-17', '12:48', 64550, 0, 'Se capturó con el monto de otra nota.'),
]
const AJUSTES_FIN_DE_MES = [
  ajuste('gasto_cancelado', 79, '2026-12-26', '2026-12-28', '09:05', 41200, 0, 'El proveedor no entregó el material.'),
  ajuste('ticket_anulado', 2377, '2026-12-30', '2026-12-31', '08:22', 43750, 0, 'Forma de pago equivocada: era transferencia y se capturó efectivo.'),
]
const REEMBOLSOS: Reporte['reembolsosDelDia'] = [
  { id: 're1', tipo: 'suspension', ticketFecha: null, en: '2026-12-17T17:05:00.000Z', hora: '11:05', concepto: 'Suspensión del TAG 90000017', titularNombre: 'Escolástica Anzaldúa Ejemplo', autorizoPor: quien('super.norte'), metodo: 'efectivo', montoCentavos: 43750, ticketFolios: [1988] },
  { id: 're2', tipo: 'suspension', ticketFecha: null, en: '2026-12-17T22:40:00.000Z', hora: '16:40', concepto: 'Suspensión del TAG 90000042', titularNombre: 'Casimiro Villaseca Demo', autorizoPor: quien('super.norte'), metodo: 'transferencia', montoCentavos: 87500, ticketFolios: [1875, 1990] },
]

function armar(dia: number, lista: SinFolio[], gastos: Gasto[], ajustes: Ajuste[], folio0: number, salto: number | null, horaCierre: string | null, reembolsos: Reporte['reembolsosDelDia'] = []): Reporte {
  const fechaDe = (d: number) => `2026-12-${String(d).padStart(2, '0')}`
  const fecha = fechaDe(dia)
  let folio = folio0
  const tickets = lista.map((t): Ticket => {
    if (folio === salto) folio++
    return { folio: folio++, ...t }
  })
  const reembolsado = (m: 'efectivo' | 'transferencia') => suma(reembolsos.filter((x) => x.metodo === m), (x) => x.montoCentavos)
  const reembolso = reembolsado('efectivo') + reembolsado('transferencia')
  const r = azar(dia + 5)
  const cobrado: PorMetodo[] = []
  const gastado: number[] = []
  for (let d = 1; d <= dia; d++) {
    const domingo = d % 7 === 6
    const k = domingo ? 0 : 4 + Math.floor(r() * 9)
    cobrado.push(d === dia
      ? porMetodo((m) => suma(tickets.filter((t) => t.metodo === m), (t) => t.totalCentavos))
      : { efectivo: k ? k * 87500 + 25000 : 0, tarjeta: Math.floor(k * 0.7) * 87500, transferencia: Math.floor(k * 0.8) * 87500, en_linea: d % 5 === 0 && k ? 43750 * (1 + (d % 3)) : 0 })
    gastado.push(d === dia ? suma(gastos.filter((g) => g.estado !== 'cancelado'), (g) => g.montoCentavos) : domingo || r() < 0.3 ? 0 : 15000 + Math.floor(r() * 24) * 9550)
  }
  const total = (x: PorMetodo) => suma(METODOS, (m) => x[m])
  const hoy = cobrado.at(-1)!
  const mtd = porMetodo((m) => suma(cobrado, (x) => x[m]))
  const anterior: PorMetodo = { efectivo: 19775000, tarjeta: 8312500, transferencia: 11375000, en_linea: 1312500 }
  const ytd = porMetodo((m) => mtd[m] + anterior[m])
  const gDia = gastado.at(-1)!
  const gMes = suma(gastado, (g) => g)
  const gastoMes = Array.from({ length: 12 }, (_, i) => (i < 9 ? null : [6124000, 7291500, gMes][i - 9]!))
  const gAnio = suma(gastoMes, (g) => g ?? 0)
  const tabla = (x: PorMetodo, g: number) => ({
    filas: METODOS.map((m) => ({ etiqueta: m, valores: [x[m], m === 'efectivo' ? -g : 0], total: x[m] - (m === 'efectivo' ? g : 0) })),
    ...(reembolso ? { reembolsos: { totalCentavos: -reembolso, porMetodo: (['efectivo', 'transferencia'] as const).map((metodo) => ({ metodo, centavos: -reembolsado(metodo) })) } } : {}),
    totalesColumna: [total(x), -g],
    granTotal: total(x) - g - reembolso,
  })
  const forma = (x: PorMetodo) => ({ segmentos: METODOS.map((m) => ({ metodo: m, centavos: x[m], porcentajeDecimas: decimas(x[m], total(x)) })), granTotalCentavos: total(x) })
  const enDia = (x: PorMetodo) => ({ efectivoCentavos: x.efectivo, tarjetaCentavos: x.tarjeta, transferenciaCentavos: x.transferencia, enLineaCentavos: x.en_linea, totalCentavos: total(x) })
  const retiro = Math.max(0, Math.floor((hoy.efectivo - gDia - reembolsado('efectivo')) / 100000) * 100000)
  const saldo = 421530 + hoy.efectivo - gDia - reembolsado('efectivo') - retiro
  return {
    fecha,
    hoy: fecha,
    dineroRetenido: [],
    anuladosSinAutorizacion: { filas: [], porUsuario: [], total: { veces: 0, devueltoCentavos: 0, cobradoCentavos: 0 } },
    privada: { id: '11111111-1111-4111-8111-111111111111', nombre: 'Demo Norte' },
    empresa: 'InnovAccess',
    zonaHoraria: 'America/Monterrey',
    estado: horaCierre ? 'cerrado' : 'abierto',
    mtdDesde: '2026-12-01',
    ytdDesde: '2026-01-01',
    datosDesde: '2026-10-01',
    metodos: METODOS,
    resultados: { dia: tabla(hoy, gDia), mtd: tabla(mtd, gMes), ytd: tabla(ytd, gAnio) },
    formaDePago: { dia: forma(hoy), mtd: forma(mtd), ytd: forma(ytd) },
    efectivoEnCaja: horaCierre ? {
      cerradoPor: quien('super.norte'), cerradoEn: `${fecha}T23:59:00.000Z`, horaCierre,
      saldoInicialCentavos: 421530, efectivoCobradoCentavos: hoy.efectivo, gastosEfectivoCentavos: gDia,
      ...(reembolsado('efectivo') ? { reembolsosEfectivoCentavos: reembolsado('efectivo') } : {}),
      retiroBancoCentavos: retiro, saldoCalculadoCentavos: saldo, ajusteSaldoCentavos: 0, saldoAContinuarCentavos: saldo,
      contadoCentavos: saldo + retiro, diferenciaCentavos: 0, movimientosPosteriores: 0, efectoPosteriorCentavos: 0, correccionesCentavos: 0, correcciones: 0, original: null, saldoInicialCorregido: null,
    } : null,
    productividad: productividadDe(tickets),
    recaudacionDiaria: {
      dias: cobrado.map((x, i) => ({ dia: i + 1, fecha: fechaDe(i + 1), ...enDia(x), porcentajeDecimas: decimas(total(x), total(mtd)) })),
      total: enDia(mtd),
    },
    gastosYtdPorMes: { meses: gastoMes.map((g, i) => ({ mes: `2026-${String(i + 1).padStart(2, '0')}`, centavos: g, porcentajeDecimas: g === null ? null : decimas(g, gAnio) })), totalCentavos: gAnio },
    gastosDelDia: { items: gastos, totalCentavos: gDia },
    reembolsosDelDia: reembolsos,
    ingresosDelDia: { tickets, totalCentavos: total(hoy) },
    gastoDiario: { dias: gastado.map((g, i) => ({ dia: i + 1, fecha: fechaDe(i + 1), centavos: g, porcentajeDecimas: decimas(g, gMes) })), totalCentavos: gMes },
    ajustes,
  }
}

export const reporteNormal = () => armar(17, NORMAL, G_NORMAL, AJUSTES, 2119, 2124, '20:05', REEMBOLSOS)
export const reporteVacio = () => armar(1, [], [], [], 2050, null, null)
export const reportePesado = () => armar(31, pesados(), G_PESADO, [...AJUSTES, ...AJUSTES_FIN_DE_MES], 2380, null, '21:03')

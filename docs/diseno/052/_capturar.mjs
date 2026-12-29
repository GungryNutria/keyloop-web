// Capturas de la SPEC 052 («Anular y cobrar de nuevo»), con `_servir.mjs` corriendo:
//   npx rolldown docs/diseno/052/_capturar.mjs --platform node --external @playwright/test --file <archivo>.mjs && node <archivo>.mjs [filtro]
// Personas inventadas (Demo Norte). El ticket 98 se cobró el lun 28 dic 2026, 11:10, por $500.00 (5 meses de $100.00). Hoy ficticio: 29 dic.
import { chromium } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from '../../../e2e/api-falsa.ts'

const CAJA = { id: 'u1', nombre: 'caja.norte' }
const MOTIVO = 'Se cobraron 5 meses y solo eran 2'
const PLAZO_ANULAR = '2026-12-30T17:10:00.000Z'
const PLAZO_SUST = '2026-12-30T17:20:00.000Z'

/** El 98, vigente: cinco meses de $100.00 del TAG 10000001. `x` cambia lo que haga falta. */
const ticket98 = (x = {}) => ({
  id: 't98', folio: 98, estado: 'vigente', fecha: '2026-12-28T17:10:00.000Z', titular: { id: 'maria', nombre: 'María Ejemplo' }, cajero: CAJA, autor: 'usuario',
  metodo: 'efectivo', referencia: null, observaciones: null, anuladoEn: null, anuladoMotivo: null, anuladoPor: null, anuladoAutorizoPor: null,
  renglones: [{ tipo: 'mensual', tagId: 'tm1', numero: '10000001', desdeMes: '2026-11', hastaMes: '2027-03', mesesCubiertos: 5, mesesCobrados: 5, mesesRegalo: 0, cantidadRegalo: 0, vigenteHasta: null, cantidad: 5, precioUnitarioCentavos: 10000, importeCentavos: 50000, sinNumero: false }],
  tags: [{ tagId: 'tm1', numero: '10000001', estadoActual: 'MOROSO', estadoNuevo: 'OK', suspensionActual: null, suspensionNueva: null, pagadoHastaAnterior: '2026-10', pagadoHastaNuevo: '2027-03', reanuda: null }],
  subtotalCentavos: 50000, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: 0, totalSinIvaCentavos: 50000, ivaBp: 0, ivaCentavos: 0, totalCentavos: 50000, descuento: null,
  saldoAFavorCentavos: 0, saldoAplicadoCentavos: 0, porCobrarCentavos: 50000, porDevolverCentavos: 0, saldoVenceEn: null,
  sustituyeA: null, sustituidoPor: null, devolucionSobrante: null, anulacionPendiente: null, tagsReutilizables: [],
  devolucion: null, saldoSinDevolver: null, plazoAnular: { hasta: PLAZO_ANULAR, vencido: false }, plazoCobrarDeNuevo: null, ...x,
})
/** Como lo ve el cobro: la API lo calcula como si ya estuviera anulado, con todo lo pagado a favor (SAVEPOINT, T-0). */
const comoAnulado = (x = {}) => ticket98({ estado: 'anulado', saldoSinDevolver: { centavos: 50000, venceEn: null, estado: 'disponible' }, plazoCobrarDeNuevo: { hasta: PLAZO_SUST, vencido: false }, ...x })
const anuladoSinAut = (x = {}) => comoAnulado({ anuladoEn: '2026-12-29T17:20:00.000Z', anuladoMotivo: MOTIVO, anuladoPor: CAJA, anuladoAutorizoPor: null, saldoSinDevolver: { centavos: 50000, venceEn: null, estado: 'usado' }, sustituidoPor: { id: 't1', folio: 101, estado: 'vigente', puedeVerlo: true }, ...x })

const pendiente = { solicitudId: 's1', solicitadaPor: { id: 'u2', nombre: 'caja.sur' }, motivo: 'Titular equivocado', devolucion: { montoCentavos: 50000, metodo: 'efectivo' }, en: '2026-12-29T16:00:00.000Z' }

// Corte y reporte del 29 dic: tres operaciones, dos usuarios.
const CORTE = {
  filas: [
    { hora: '11:20', usuario: CAJA, motivo: MOTIVO, anulado: { folio: 98, dia: '28 dic', totalCentavos: 50000, metodo: 'efectivo' }, nuevo: { folio: 101, totalCentavos: 20000 }, diferenciaCentavos: -30000, diferenciaMetodo: 'efectivo' },
    { hora: '12:05', usuario: CAJA, motivo: 'Faltó cobrar dos meses', anulado: { folio: 99, dia: '29 dic', totalCentavos: 50000, metodo: 'tarjeta' }, nuevo: { folio: 102, totalCentavos: 70000 }, diferenciaCentavos: 20000, diferenciaMetodo: 'tarjeta' },
    { hora: '13:40', usuario: { id: 'u3', nombre: 'super.norte' }, motivo: 'Se cobró el TAG de otra casa', anulado: { folio: 95, dia: '28 dic', totalCentavos: 30000, metodo: 'en_linea' }, nuevo: { folio: 104, totalCentavos: 10000 }, diferenciaCentavos: -20000, diferenciaMetodo: 'transferencia' },
  ],
  porUsuario: [
    { usuario: CAJA, veces: 2, devueltoCentavos: 30000, cobradoCentavos: 20000 },
    { usuario: { id: 'u3', nombre: 'super.norte' }, veces: 1, devueltoCentavos: 20000, cobradoCentavos: 0 },
  ],
}

const mesMas = (page) => page.getByRole('group', { name: 'TAG 10000001', exact: true }).getByRole('button', { name: /^Un mes más/ }).click()
const mesMenos = (page) => page.getByRole('group', { name: 'TAG 10000001', exact: true }).getByRole('button', { name: /^Un mes menos/ }).click()
const confirmar = async (page) => { await page.waitForTimeout(1200); await page.getByRole('button', { name: /^Anular y (devolver|cobrar)/ }).last().click() }
const metodo = (page, m) => page.getByRole('group', { name: /^Método/ }).getByRole('button', { name: m, exact: true }).click()
const devolver = (page, m) => page.getByRole('group', { name: 'Cómo se devuelve' }).getByRole('button', { name: m, exact: true }).click()
const a2 = async (page) => { for (let i = 0; i < 3; i++) await mesMenos(page) }
const a7 = async (page) => { await mesMas(page); await mesMas(page) }
const COBRO = (m = 'efectivo', x = {}) => ({ modo: 'anularYCobrar', motivo: MOTIVO, metodo: m, folio: 98, sobrante: 30000, ...x })

const TRES = [[1366, 768], [1180, 820], [360, 740]]
// nombre: [usuario, detalle del 98, MAQUETA, ruta ('ticket' | 'cobro' | 'corte' | 'reporte'), hacer, error del POST]
const CASOS = {
  '01-ticket-cajero': ['caja.norte', ticket98(), {}, 'ticket'],
  '02-ticket-administrador': ['admin.demo', ticket98(), {}, 'ticket'],
  '03-motivo': ['caja.norte', ticket98(), { abierto: true, motivo: MOTIVO }, 'ticket'],
  '04-motivo-en-linea': ['caja.norte', ticket98({ metodo: 'en_linea', autor: 'pasarela' }), { abierto: true, motivo: 'Pagó la casa equivocada' }, 'ticket'],
  '05-cobro-se-devuelven': ['caja.norte', comoAnulado(), COBRO(), 'cobro', a2],
  '06-cobro-faltan': ['caja.norte', comoAnulado(), COBRO(), 'cobro', async (p) => { await a7(p); await metodo(p, 'Efectivo') }],
  '07-cobro-en-linea': ['caja.norte', comoAnulado({ metodo: 'en_linea', autor: 'pasarela' }), COBRO('en_linea'), 'cobro', a2],
  '08-cobro-tarjeta': ['caja.norte', comoAnulado({ metodo: 'tarjeta' }), COBRO('tarjeta'), 'cobro', async (p) => { await a2(p); await devolver(p, 'Transferencia') }],
  '09-error-caja-cerrada': ['caja.norte', comoAnulado(), COBRO(), 'cobro', async (p) => { await a2(p); await confirmar(p) }, 'DIA_CERRADO'],
  '10-error-anulacion-pendiente': ['caja.norte', ticket98({ anulacionPendiente: pendiente }), {}, 'ticket'],
  '11-error-plazo-vencido': ['caja.norte', ticket98({ fecha: '2026-12-26T17:10:00.000Z', plazoAnular: { hasta: '2026-12-28T17:10:00.000Z', vencido: true } }), {}, 'ticket'],
  '12-error-ya-cobrado': ['caja.norte', comoAnulado(), COBRO('efectivo', { ligado: 102, quien: 'caja.sur' }), 'cobro', async (p) => { await a2(p); await confirmar(p) }, 'TICKET_YA_SUSTITUIDO'],
  '13-ticket-nuevo-devuelto': ['caja.norte', comoAnulado(), COBRO(), 'cobro', async (p) => { await a2(p); await confirmar(p); await p.getByRole('region', { name: 'Ticket 101', exact: true }).waitFor() }],
  '14-ticket-nuevo-pagado': ['caja.norte', comoAnulado(), COBRO(), 'cobro', async (p) => { await a7(p); await metodo(p, 'Efectivo'); await confirmar(p); await p.getByRole('region', { name: 'Ticket 101', exact: true }).waitFor() }],
  '15-anulado-sin-autorizacion': ['caja.norte', anuladoSinAut(), { sinAutorizacion: true }, 'ticket'],
  '16-corte': ['super.norte', ticket98(), { corte: CORTE }, 'corte'],
  '17-reporte': ['super.norte', ticket98(), { corte: CORTE }, 'reporte'],
}
const ERRORES = {
  DIA_CERRADO: { codigo: 'DIA_CERRADO', mensaje: 'La caja de este día ya se cerró.' },
  TICKET_YA_SUSTITUIDO: { codigo: 'TICKET_YA_SUSTITUIDO', mensaje: 'El ticket 98 ya se cobró de nuevo en el 102.', detalles: { ticketId: 't102', folio: 102 } },
}

const filtro = new RegExp(process.argv[2] ?? '')
const navegador = await chromium.launch()
const json = (r, estado, x) => r.fulfill({ status: estado, contentType: 'application/json', body: JSON.stringify(x) })
for (const [caso, [usuario, detalle, maqueta, ruta, hacer, error]] of Object.entries(CASOS)) {
  for (const [width, height] of TRES) {
    const nombre = `${caso}-${width === 1180 ? 'ipad' : width}`
    if (!filtro.test(nombre)) continue
    const movil = width === 360
    const ctx = await navegador.newContext({ baseURL: 'http://localhost:5196', viewport: { width, height }, deviceScaleFactor: movil ? 2 : 1, isMobile: movil, hasTouch: width !== 1366, locale: 'es-MX', timezoneId: 'America/Monterrey', reducedMotion: 'reduce' })
    await ctx.addInitScript((m) => { window.MAQUETA = m }, maqueta)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => { console.log('ERROR', nombre, String(e).slice(0, 300)); process.exitCode = 1 })
    try {
      const api = new ApiFalsa()
      api.hoyPrivada = '2026-12-29'
      api.solicitudesPendientes = 0
      api.precioMes = 10000
      api.deudaDePropuesta = [{ tagId: 'tm1', estado: 'MOROSO', desde: '2026-11', meses: 1 }]
      api.detalles = { t98: structuredClone(detalle) } // el POST lo marca sustituido: cada tamaño parte del mismo
      await api.instalar(page)
      if (error) await page.route(/\/api\/v1\/tickets$/, (r) => (r.request().method() === 'POST' ? json(r, 409, ERRORES[error]) : r.fallback()))
      await page.goto('/entrar')
      await page.getByLabel('Usuario').fill(usuario)
      await page.getByLabel('Contraseña').fill(CONTRASENA)
      await page.getByRole('button', { name: /^Entrar/ }).click()
      if (usuario === 'admin.demo') await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
      await page.waitForURL('/')
      if (ruta === 'ticket') {
        await page.goto('/ticket/t98')
        await page.getByRole('region', { name: 'Ticket 98', exact: true }).waitFor()
      } else if (ruta === 'cobro') {
        await page.evaluate(() => history.replaceState({ usr: { sustituye: 't98' }, key: 'm', idx: 0 }, '', '/titular/maria/cobrar'))
        await page.reload()
        await page.getByRole('group', { name: 'TAG 10000001', exact: true }).waitFor()
        await page.waitForTimeout(600)
      } else {
        await page.goto(ruta === 'corte' ? '/corte' : '/corte/reporte')
        await page.getByText(/^Anulados y cobrados de nuevo/).first().waitFor()
      }
      if (hacer) await hacer(page)
      await page.waitForTimeout(700)
      if (ruta === 'corte' || ruta === 'reporte') {
        // Solo lo que cambia: la sección nueva y sus vecinas, para que se lea en una lámina.
        await page.evaluate(() => {
          const panel = [...document.querySelectorAll('main section')].find((x) => x.querySelector('h2')?.textContent.startsWith('Anulados y cobrados'))
          panel.scrollIntoView({ block: 'start' })
          panel.style.outline = '3px solid #385890'
          panel.style.outlineOffset = '4px'
        })
      }
      if (!error && ruta !== 'corte' && ruta !== 'reporte') await page.evaluate(() => document.activeElement?.blur())
      const r = await page.evaluate(() => ({
        desborde: [document.documentElement, document.querySelector('main')].map((e) => e.scrollWidth - e.clientWidth),
        chicos: innerWidth > 1200 ? [] : [...document.querySelectorAll('main button, main a, [role=toolbar] button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 43.5).map((b) => `${b.textContent.trim()} ${Math.round(b.getBoundingClientRect().height)}`),
      }))
      console.log(nombre, JSON.stringify(r))
      if (ruta !== 'corte' && ruta !== 'reporte') {
        const crece = Math.max(0, await page.evaluate(() => Math.max(document.documentElement.scrollHeight - innerHeight, document.querySelector('main').scrollHeight - document.querySelector('main').clientHeight)))
        if (crece > 0) { await page.setViewportSize({ width, height: Math.min(height + crece, 4000) }); await page.waitForTimeout(200) }
      } else {
        const alto = await page.evaluate(() => {
          const panel = [...document.querySelectorAll('main section')].find((x) => x.querySelector('h2')?.textContent.startsWith('Anulados y cobrados'))
          return Math.ceil(panel.getBoundingClientRect().height + 120)
        })
        if (alto > height) { await page.setViewportSize({ width, height: Math.min(alto, 4000) }); await page.waitForTimeout(200) }
        await page.evaluate(() => [...document.querySelectorAll('main section')].find((x) => x.querySelector('h2')?.textContent.startsWith('Anulados y cobrados')).scrollIntoView({ block: 'start' }))
        await page.waitForTimeout(200)
      }
      await page.screenshot({ path: `docs/diseno/052/${nombre}.png` })
    } catch (e) { console.log('FALLO', nombre, String(e).slice(0, 600)); process.exitCode = 1 }
    await ctx.close()
  }
}
await navegador.close()

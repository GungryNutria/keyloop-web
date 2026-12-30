import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { ApiFalsa, CONTRASENA, PERSONAS, type CierreFalso, type GastoFalso, type PagoFalso } from './api-falsa'
import { quieto } from './quieto'

// Spec 056 (E2a, AC-4): `/inicio` con Corte de hoy, Por atender y Resumen. Diseño: docs/diseno/056.
// Escenario ficticio, mar 29 dic 2026 a las 17:20 en Demo Norte (America/Monterrey), con las cifras del diseño:
//   cierre del 27, 1,000.00 + el 28 sin cerrar, 215.50 = saldo inicial 1,215.50
//   + efectivo 9,850.00 − gastos 1,325.50 − devoluciones 300.00 = esperado 9,440.00
//   contado 9,390.00 (faltan 50.00) − retiro 7,400.00 = saldo a continuar 1,990.00
// Con CAPTURAS_056=<carpeta> guarda las pantallas a 1366 y 390.

type Reporte = components['schemas']['ReportePeriodoDto']
const HOY = '2026-12-29'
const AHORA = '2026-12-29T23:20:00.000Z'
const quien = (usuario: string) => ({ id: PERSONAS[usuario]!.id, nombre: usuario })
const piezas = (x: Record<number, number>) => Object.entries(x).map(([d, cantidad]) => ({ denominacionCentavos: Number(d), cantidad }))

const cierre = (fecha: string, extra: Partial<CierreFalso>): CierreFalso => ({
  id: `c-${fecha}`, fecha, saldoInicial: { centavos: 100000, origen: 'arrastre', desdeCierre: '2026-12-26', diasSinCerrar: [] }, efectivoCobradoCentavos: 0, gastosEfectivoCentavos: 0,
  ticketsEfectivo: 0, gastosRegistrados: 0, gastosCancelados: 0, contadoCentavos: 100000, retiroBancoCentavos: 0, ajusteSaldoCentavos: 0, observaciones: null, cerradoPor: quien('super.norte'),
  cerradoEn: `${fecha}T23:00:00.000Z`, ajuste: null, ...extra,
})
const cierreDeHoy = (extra: Partial<CierreFalso> = {}) => cierre(HOY, {
  saldoInicial: { centavos: 121550, origen: 'arrastre', desdeCierre: '2026-12-27', diasSinCerrar: [{ fecha: '2026-12-28', efectivoCentavos: 21550, gastosCentavos: 0, netoCentavos: 21550 }] },
  efectivoCobradoCentavos: 985000, gastosEfectivoCentavos: 132550, reembolsosEfectivoCentavos: 30000, ticketsEfectivo: 14, gastosRegistrados: 1, contadoCentavos: 939000, retiroBancoCentavos: 740000,
  contadoDesglose: piezas({ 100000: 8, 20000: 6, 5000: 3, 2000: 2 }), retiroDesglose: piezas({ 100000: 7, 20000: 2 }), retiroRecibe: 'Laura Muestra', observaciones: 'Faltan $50.',
  cerradoEn: '2026-12-30T00:12:00.000Z', ...extra,
})

type Fila = Reporte['filas'][number]
const fila = (dia: number, x: Partial<Fila> = {}): Fila => ({
  clave: `2026-12-${String(dia).padStart(2, '0')}`, efectivoCentavos: 0, tarjetaCentavos: 0, transferenciaCentavos: 0, enLineaCentavos: 0, cobradoCentavos: 0, gastosCentavos: 0, devolucionesCentavos: 0, netoCentavos: 0, tickets: 0, cortes: 0, diasSinCerrar: 0, ...x,
})
/** `GET /reportes/mes` de dic 2026: lo de hoy, y todo lo anterior junto en el día 1. */
function mes({ vacio = false } = {}): Reporte {
  const filas = Array.from({ length: 29 }, (_, i) => fila(i + 1))
  if (!vacio) {
    filas[0] = fila(1, { efectivoCentavos: 21000000, tarjetaCentavos: 16045000, cobradoCentavos: 37045000, gastosCentavos: 2992000, devolucionesCentavos: 155000, netoCentavos: 33898000, tickets: 711 })
    filas[28] = fila(29, { efectivoCentavos: 985000, tarjetaCentavos: 612000, cobradoCentavos: 1597000, gastosCentavos: 132550, devolucionesCentavos: 30000, netoCentavos: 1434450, tickets: 31 })
  }
  const s = (k: Exclude<keyof Fila, 'clave'>) => filas.reduce((t, f) => t + f[k], 0)
  if (s('cobradoCentavos') - s('gastosCentavos') - s('devolucionesCentavos') !== s('netoCentavos')) throw new Error('No cuadra el mes')
  return {
    tipo: 'mes', periodo: '2026-12', desde: '2026-12-01', hasta: HOY, hoy: HOY, enCurso: true, privada: { id: '11111111-1111-4111-8111-111111111111', nombre: 'Demo Norte' }, empresa: 'Accesos Demo', zonaHoraria: 'America/Monterrey', datosDesde: '2026-12-01',
    metodos: ['efectivo', 'tarjeta'],
    resultados: {
      filas: [{ etiqueta: 'efectivo', valores: [s('efectivoCentavos'), -s('gastosCentavos')], total: s('efectivoCentavos') - s('gastosCentavos') }, { etiqueta: 'tarjeta', valores: [s('tarjetaCentavos'), 0], total: s('tarjetaCentavos') }],
      ...(vacio ? {} : { reembolsos: { totalCentavos: -s('devolucionesCentavos'), porMetodo: [{ metodo: 'efectivo' as const, centavos: -s('devolucionesCentavos') }] } }),
      totalesColumna: [s('cobradoCentavos'), -s('gastosCentavos')], granTotal: s('netoCentavos'),
    },
    formaDePago: { segmentos: [{ metodo: 'efectivo', centavos: s('efectivoCentavos'), porcentajeDecimas: null }, { metodo: 'tarjeta', centavos: s('tarjetaCentavos'), porcentajeDecimas: null }], granTotalCentavos: s('cobradoCentavos') },
    tickets: s('tickets'), cortes: { diasCerrados: 0, diasSinCerrar: 0, retiroCentavos: null, faltantesCentavos: null, sobrantesCentavos: null, diasConCambios: 0, efectoPosteriorCentavos: 0 },
    filas,
  }
}

const PAGO = {
  id: 'p1', titularNombre: 'Mariana Ejemplo', creadoEn: '2026-12-29T18:00:00.000Z', actualizadoEn: '2026-12-29T18:00:00.000Z', totalCentavos: 50000,
  alertas: [{ id: 'a1', pagoId: 'p1', tipo: 'CONTRACARGO', detalle: {}, creadaEn: '2026-12-29T18:05:00.000Z', resolucion: null }], devoluciones: [],
} as unknown as PagoFalso

function escenario({ cerrado = false, nuevo = false } = {}) {
  const api = new ApiFalsa()
  api.hoyPrivada = HOY
  api.solicitudesPendientes = nuevo ? 0 : 3
  api.creadaEnDePendientes = '2026-12-29T21:20:00.000Z'
  if (nuevo) return api
  api.pagosEnLinea = [PAGO]
  api.gastos = [{ id: 'g41', folio: 41, montoCentavos: 132550, concepto: 'Material de limpieza', autorizo: null, estado: 'registrado', registradoPor: quien('caja.norte'), creadoEn: `${HOY}T15:12:00.000Z`, cancelacion: null, dia: HOY } satisfies GastoFalso]
  api.cobrosEfectivo = { '2026-12-28': { centavos: 21550, tickets: 1 }, [HOY]: { centavos: 985000, tickets: 14 } }
  api.reembolsos = [{ id: 'r1', dia: HOY, tipo: 'anulacion', en: '2026-12-29T18:30:00.000Z', hora: '12:30', concepto: 'Anulación del ticket 100', titularNombre: 'Mariana Ejemplo', metodo: 'efectivo', montoCentavos: 30000, ticketFolios: [100], ticketFecha: '2026-12-26', aprobadaPor: quien('super.norte') } as unknown as ApiFalsa['reembolsos'][number]]
  api.cierres = [cierre('2026-12-27', {}), ...(cerrado ? [cierreDeHoy()] : [])]
  return api
}

/** Entra y va a Inicio por el menú. `pedidas`: lo que esta pantalla pidió, con su consulta. */
async function abrir(page: Page, usuario: string, { api = escenario(), reporte = mes(), falla = () => false }: { api?: ApiFalsa; reporte?: Reporte; falla?: (ruta: string) => boolean } = {}) {
  await page.clock.setFixedTime(new Date(AHORA))
  await api.instalar(page)
  await page.route(/\/api\/v1\/reportes\/mes(\?|$)/, (r) => (api.persona?.rol === 'cajero'
    ? r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' }) })
    : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(reporte) })))
  await page.route((u) => falla(u.pathname), (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' }) }))
  const pedidas: string[] = []
  page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/')) pedidas.push(u.pathname.replace('/api/v1', '') + u.search) })
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (PERSONAS[usuario]!.privadas.length > 1) await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  // E2a: entrar todavía abre Caja (E2b lo cambia).
  await expect(page).toHaveURL('/')
  await page.waitForLoadState('networkidle')
  pedidas.length = 0
  await page.goto('/inicio')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inicio')
  await page.waitForLoadState('networkidle')
  return { api, pedidas }
}

const main = (page: Page) => page.getByRole('main')
const tarjeta = (page: Page, name: string) => main(page).getByRole('region', { name, exact: true })
const riel = (page: Page) => page.getByRole('navigation', { name: 'Principal' })
const busqueda = (page: Page) => page.getByLabel('Buscar', { exact: true })
const celdas = (page: Page, nombre: string) => tarjeta(page, 'Resumen de Demo Norte').getByRole('row').filter({ has: page.getByRole('rowheader', { name: nombre }) }).getByRole('cell')
const FUERA = /Mis tickets|Mi ritmo|Nuevo aviso/

test.describe('AC-4: tarjetas exactas por rol', () => {
  test('cajero: Corte de hoy y Avisos al equipo, sin pedir /reportes, /pagos-en-linea ni otro día', async ({ page }) => {
    const { pedidas } = await abrir(page, 'caja.norte')
    await expect(main(page).getByRole('heading', { level: 2 })).toHaveText(['Corte de hoy', 'Avisos al equipo'])
    const corte = tarjeta(page, 'Corte de hoy')
    await expect(corte).toContainText('Abierto')
    await expect(corte.getByRole('term')).toHaveText(['Saldo inicialÚltimo corte más 1 día sin cerrar', '+Efectivo cobrado', '−Gastos', '−Devoluciones', '=Esperado en caja'])
    await expect(corte.getByRole('definition')).toHaveText(['$1,215.50', '$9,850.00', '$1,325.50', '$300.00', '$9,440.00'])
    await expect(corte).toContainText('Es de toda la caja, no solo lo tuyo.')
    await expect(main(page)).not.toContainText(FUERA)
    expect(pedidas.filter((p) => /^\/(reportes|pagos-en-linea)/.test(p))).toEqual([])
    expect(pedidas.filter((p) => p.startsWith('/cierres'))).toEqual(['/cierres/dia'])
  })

  for (const usuario of ['super.norte', 'admin.demo']) {
    test(`${usuario}: Por atender, Corte de hoy y Resumen`, async ({ page }) => {
      const { pedidas } = await abrir(page, usuario)
      await expect(main(page).getByRole('heading', { level: 2 })).toHaveText(['Por atender', 'Corte de hoy', 'Resumen de Demo Norte', 'Avisos al equipo'])
      const enlaces = tarjeta(page, 'Por atender').getByRole('link')
      await expect(enlaces).toHaveText(['1 día sin cerrarlun 28 dic 2026', '3 solicitudes por autorizarLa más antigua es de hace 2 h', '1 alerta de pagos en líneaFalta resolverla'])
      expect(await enlaces.evaluateAll((xs) => xs.map((x) => x.getAttribute('href')))).toEqual(['/corte?dia=2026-12-28', '/solicitudes', '/pagos-en-linea'])
      await expect(tarjeta(page, 'Corte de hoy').getByRole('definition')).toHaveText(['$1,215.50', '$9,850.00', '$1,325.50', '$300.00', '$9,440.00'])
      await expect(tarjeta(page, 'Corte de hoy').getByText('Es de toda la caja.', { exact: true })).toBeVisible()
      await expect(tarjeta(page, 'Resumen de Demo Norte').getByRole('columnheader')).toHaveText(['Hoy', 'Diciembre'])
      for (const [nombre, hoy, delMes] of [['Cobrado', '$15,970.00', '$386,420.00'], ['Gastos', '$1,325.50', '$31,245.50'], ['Devoluciones', '$300.00', '$1,850.00'], ['Neto', '$14,344.50', '$353,324.50'], ['Tickets', '31', '742']] as const) {
        await expect(celdas(page, nombre)).toHaveText([hoy, delMes])
      }
      if (usuario === 'super.norte') await expect(main(page)).not.toContainText(FUERA)
      // Cada cosa una vez: Por atender comparte las consultas del corte y del menú.
      for (const p of ['/cierres/dia', '/reportes/mes?mes=2026-12', '/solicitudes?estado=pendiente&tamano=200']) expect(pedidas.filter((x) => x === p), p).toHaveLength(1)
    })
  }
})

test('AC-4: las cifras son las de Corte y las de Reportes › Mes', async ({ page }) => {
  await abrir(page, 'super.norte')
  const esperado = await tarjeta(page, 'Corte de hoy').getByRole('definition').allTextContents()
  const delMes = await Promise.all(['Cobrado', 'Gastos', 'Devoluciones', 'Neto', 'Tickets'].map((n) => celdas(page, n).nth(1).textContent()))
  const deHoy = await Promise.all(['Cobrado', 'Gastos', 'Devoluciones', 'Neto', 'Tickets'].map((n) => celdas(page, n).nth(0).textContent()))
  await main(page).getByRole('link', { name: 'Ver el mes' }).click()
  await expect(page).toHaveURL('/reportes/mes')
  const cuenta = main(page).getByRole('region', { name: 'Cobrado, gastos y neto' })
  for (const x of delMes.slice(0, 4)) await expect(cuenta).toContainText(x!)
  await expect(cuenta).toContainText(`${delMes[4]} tickets`)
  const hoyEnMes = page.getByRole('table', { name: 'Día por día' }).getByRole('row').filter({ has: page.getByRole('link', { name: 'mar 29 dic 2026, ver el día' }) })
  for (const x of deHoy) await expect(hoyEnMes).toContainText(x!)
  await page.goto('/inicio')
  await main(page).getByRole('link', { name: 'Abrir corte de caja' }).click()
  await expect(page).toHaveURL('/corte')
  const flujo = page.getByRole('group', { name: 'Efectivo esperado en caja' })
  for (const [i, clave] of ['saldoInicial', 'efectivo', 'gastos', 'reembolsos', 'esperado'].entries()) await expect(flujo.locator(`[data-cifra=${clave}]`)).toContainText(esperado[i]!)
})

for (const usuario of ['caja.norte', 'super.norte', 'admin.demo']) {
  test(`AC-4: con el corte de hoy cerrado no sale «días sin cerrar» (${usuario})`, async ({ page }) => {
    await abrir(page, usuario, { api: escenario({ cerrado: true }) })
    const corte = tarjeta(page, 'Corte de hoy')
    await expect(corte).toContainText('Cerrado a las 18:12')
    await expect(corte.getByRole('definition')).toHaveText(['$9,440.00', '$9,390.00', 'Faltan $50.00', '$7,400.00', '$1,990.00'])
    if (usuario !== 'caja.norte') await expect(tarjeta(page, 'Por atender').getByRole('link')).toHaveText([/^3 solicitudes/, /^1 alerta/])
    await expect(main(page)).not.toContainText(/sin cerrar/)
  })
}

test('primer día: el primer cierre lo hace el administrador, nada pendiente y todo en ceros', async ({ page }) => {
  await abrir(page, 'admin.demo', { api: escenario({ nuevo: true }), reporte: mes({ vacio: true }) })
  await expect(tarjeta(page, 'Corte de hoy')).toContainText('Esta privada todavía no tiene su primer cierre. Hazlo tú: hay que capturar con cuánto efectivo arrancó la caja.')
  await expect(tarjeta(page, 'Por atender')).toContainText('Nada pendiente: no hay días sin cerrar, solicitudes ni alertas.')
  await expect(celdas(page, 'Neto')).toHaveText(['$0.00', '$0.00'])
})

test('cada tarjeta falla por su cuenta y se reintenta; con algo sin leer no dice «Nada pendiente»', async ({ page }) => {
  let caido = true
  await abrir(page, 'super.norte', { api: escenario({ nuevo: true }), falla: (ruta) => caido && /\/(reportes\/mes|pagos-en-linea)$/.test(ruta) })
  await expect(tarjeta(page, 'Corte de hoy')).toContainText('Lo hace un administrador.')
  await expect(tarjeta(page, 'Resumen de Demo Norte').getByRole('alert')).toBeVisible()
  await expect(tarjeta(page, 'Por atender').getByRole('alert')).toBeVisible()
  await expect(main(page)).not.toContainText('Nada pendiente')
  caido = false
  await tarjeta(page, 'Resumen de Demo Norte').getByRole('button', { name: 'Reintentar' }).click()
  await expect(celdas(page, 'Neto')).toHaveText(['$14,344.50', '$353,324.50'])
  await tarjeta(page, 'Por atender').getByRole('button', { name: 'Reintentar' }).click()
  await expect(tarjeta(page, 'Por atender')).toContainText('Nada pendiente')
})

for (const [usuario, terminos, cifras] of [
  // Al cajero no se le dice que hubo un ajuste (spec 053, D6): se quitan los signos, porque sin él la cuenta no da.
  ['caja.norte', ['Esperado en caja', 'Contado', 'Diferencia', 'Retiro para corte', 'Saldo a continuar'], ['$9,440.00', '$9,390.00', 'Faltan $50.00', '$7,400.00', '$2,040.00']],
  ['super.norte', ['Esperado en caja', 'Contado', 'Diferencia', '−Retiro para corte', '±Ajuste de saldo', '=Saldo a continuar'], ['$9,440.00', '$9,390.00', 'Faltan $50.00', '$7,400.00', '+$50.00', '$2,040.00']],
] as const) {
  test(`corte cerrado con un ajuste: la cuenta que se ve siempre da (${usuario})`, async ({ page }) => {
    const api = escenario({ cerrado: true })
    api.cierres = [cierre('2026-12-27', {}), cierreDeHoy({ ajusteSaldoCentavos: 5000, ajusteDesglose: piezas({ 5000: 1 }), ajuste: { motivo: 'Apareció un billete.', solicitadoPor: quien('super.norte'), autorizoPor: quien('admin.demo'), en: '2026-12-30T01:00:00.000Z' } })]
    await abrir(page, usuario, { api })
    const corte = tarjeta(page, 'Corte de hoy')
    await expect(corte.getByRole('term')).toHaveText([...terminos])
    await expect(corte.getByRole('definition')).toHaveText([...cifras])
  })
}

test.describe('no se queda nada de lo anterior', () => {
  const DE_NORTE = /Demo Norte|\$9,440\.00|\$1,215\.50|\$353,324\.50|\$14,344\.50|día sin cerrar/
  /** Detiene lo que pide Inicio hasta `soltar`: así se ve lo que hay en pantalla mientras llega lo nuevo. */
  async function detener(page: Page) {
    let soltar = () => {}
    const espera = new Promise<void>((r) => { soltar = r })
    let detenidas = 0
    await page.route(/\/api\/v1\/(cierres\/dia|reportes\/mes|configuracion)(\?|$)/, async (r) => { detenidas++; await espera; await r.fallback() })
    return { soltar, detenidas: () => detenidas }
  }

  test('al cambiar de privada', async ({ page }) => {
    const { api } = await abrir(page, 'admin.demo')
    await expect(main(page)).toContainText('$353,324.50')
    const red = await detener(page)
    await page.getByRole('button', { name: /Cambiar de privada/ }).click()
    await page.getByRole('menuitem', { name: /Demo Sur/ }).click()
    await expect(page.getByText('Ahora trabajas en Demo Sur')).toBeVisible()
    api.cierres = []
    await riel(page).getByRole('link', { name: 'Inicio' }).click()
    await expect(tarjeta(page, 'Resumen de Demo Sur')).toBeVisible()
    await expect.poll(red.detenidas).toBeGreaterThan(1)
    await expect(main(page)).not.toContainText(DE_NORTE)
    red.soltar()
    await expect(tarjeta(page, 'Corte de hoy')).toContainText('Esta privada todavía no tiene su primer cierre.')
    await expect(main(page)).toContainText('Demo Sur · mar 29 dic 2026')
  })

  test('si se cambia de privada en otra pestaña', async ({ page, context }) => {
    const { api } = await abrir(page, 'admin.demo')
    await expect(main(page)).toContainText('$353,324.50')
    const red = await detener(page)
    const otra = await context.newPage()
    await api.instalar(otra)
    await otra.goto('/')
    await otra.getByRole('button', { name: /Cambiar de privada/ }).click()
    await otra.getByRole('menuitem', { name: /Demo Sur/ }).click()
    await expect(page).toHaveURL('/')
    await riel(page).getByRole('link', { name: 'Inicio' }).click()
    await expect(tarjeta(page, 'Resumen de Demo Sur')).toBeVisible()
    await expect(main(page)).not.toContainText(DE_NORTE)
    red.soltar()
  })

  test('al entrar otra persona: el cajero no ve ni pide lo del supervisor', async ({ page }) => {
    const { pedidas } = await abrir(page, 'super.norte')
    await expect(main(page)).toContainText('$353,324.50')
    await page.getByRole('button', { name: 'Salir' }).click()
    await expect(page).toHaveURL('/entrar')
    pedidas.length = 0
    await page.getByLabel('Usuario').fill('caja.norte')
    await page.getByLabel('Contraseña').fill(CONTRASENA)
    await page.getByRole('button', { name: /^Entrar/ }).click()
    const red = await detener(page)
    await riel(page).getByRole('link', { name: 'Inicio' }).click()
    await expect(main(page).getByRole('heading', { level: 2 })).toHaveText(['Corte de hoy', 'Avisos al equipo'])
    await expect(main(page)).not.toContainText(/\$\d/)
    red.soltar()
    await expect(tarjeta(page, 'Corte de hoy')).toContainText('$9,440.00')
    await page.waitForLoadState('networkidle')
    // Al salir, el menú del supervisor puede dejar una última consulta suya: cuenta lo que se pide desde que entra el cajero.
    const entrada = pedidas.lastIndexOf('/sesion')
    expect(entrada).toBeGreaterThanOrEqual(0)
    expect(pedidas.slice(entrada).filter((p) => /^\/(reportes|pagos-en-linea)/.test(p))).toEqual([])
  })
})

test('abierta desde ayer: al volver a la ventana pasan al día nuevo la fecha, el corte y el resumen; la frase no cambia', async ({ page }) => {
  const { api, pedidas } = await abrir(page, 'super.norte')
  const frase = main(page).getByText('Deja la caja como te gustaría encontrarla.', { exact: true })
  await expect(frase).toBeVisible()
  api.hoyPrivada = '2026-12-30'
  pedidas.length = 0
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
  await expect(main(page)).toContainText('Demo Norte · mié 30 dic 2026')
  await expect(tarjeta(page, 'Por atender')).toContainText('2 días sin cerrar')
  await expect(frase).toBeVisible()
  expect(pedidas).toContain('/reportes/mes?mes=2026-12')
})

test('menú, frase y búsqueda: se llega por «Inicio», nace enfocada y Ctrl K la enfoca sin salir', async ({ page }) => {
  await abrir(page, 'caja.norte')
  await page.goto('/')
  await riel(page).getByRole('link', { name: 'Inicio' }).click()
  await expect(page).toHaveURL('/inicio')
  await expect(riel(page).getByRole('link').first()).toHaveText('Inicio')
  await expect(riel(page).locator('[aria-current]')).toHaveText(['Inicio'])
  await expect(main(page)).toContainText('Demo Norte · mar 29 dic 2026')
  await expect(main(page).getByText('Deja la caja como te gustaría encontrarla.', { exact: true })).toBeVisible()
  await expect(busqueda(page)).toBeFocused()
  await busqueda(page).blur()
  await page.keyboard.press('Control+KeyK')
  await expect(page).toHaveURL('/inicio')
  await expect(busqueda(page)).toBeFocused()
})

test.describe('en celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('la búsqueda sale abierta y sin el foco', async ({ page }) => {
    await abrir(page, 'caja.norte')
    await expect(busqueda(page)).toBeVisible()
    await expect(busqueda(page)).not.toBeFocused()
  })
})

const CASOS = [
  ['01-cajero', 'caja.norte', {}], ['02-cajero-corte-cerrado', 'caja.norte', { cerrado: true }], ['03-supervisor', 'super.norte', {}], ['19-supervisor-corte-cerrado', 'super.norte', { cerrado: true }],
  ['04-administrador', 'admin.demo', {}], ['15-primer-dia-cajero', 'caja.norte', { nuevo: true }], ['16-primer-dia-administrador', 'admin.demo', { nuevo: true }],
] as const
for (const [width, height] of [[1366, 768], [1180, 820], [390, 844], [360, 740]] as const) {
  test.describe(`a ${width}`, () => {
    test.use({ viewport: { width, height }, ...(width < 600 ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) })
    for (const [nombre, usuario, cual] of CASOS) {
      test(`${nombre}: sin desborde, controles de 44 px y axe sin hallazgos graves`, async ({ page }) => {
        await abrir(page, usuario, { api: escenario(cual), reporte: mes({ vacio: 'nuevo' in cual }) })
        const m = await page.evaluate(() => {
          const principal = document.querySelector('main')!
          return {
            desborde: [document.documentElement, principal, ...Array.from(principal.querySelectorAll('section'))].filter((e) => e.scrollWidth > e.clientWidth).length,
            chicos: innerWidth >= 1024 ? [] : Array.from(principal.querySelectorAll('a, button')).filter((e) => { const c = e.getBoundingClientRect(); return c.width < 43.5 || c.height < 43.5 }).map((e) => e.textContent),
          }
        })
        expect(m).toEqual({ desborde: 0, chicos: [] })
        // Sin el botón del menú del celular, que ya falla `label-content-name-mismatch` en toda la app.
        await quieto(page)
        const axe = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
        expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
        const carpeta = process.env.CAPTURAS_056
        if (!carpeta || ![1366, 390].includes(width)) return
        const crece = await main(page).evaluate((e) => Math.max(0, e.scrollHeight - e.clientHeight))
        if (crece) await page.setViewportSize({ width, height: height + crece })
        await page.screenshot({ path: `${carpeta}/${nombre}-${width}.png` })
      })
    }
  })
}

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, PERSONAS, type GastoFalso } from './api-falsa'
import { quieto } from './quieto'

// Spec 010 (AC-8, D-1, D-7, D-8): gastos en `/corte`. Desde SCRUM-83 es una tabla y el alta va en una ventana (corte-gastos-083.spec.ts).
// Escenario ficticio F1 a lun 14 dic 2026 (zona America/Monterrey, UTC-6): caja.norte registró los gastos 13 (cancelado), 14 y 15;
// super.norte, el 16. Con CAPTURAS_010=<carpeta> guarda las capturas.

const HOY = '2026-12-14'
const quien = (usuario: string) => ({ id: PERSONAS[usuario]!.id, nombre: usuario })
const gasto = (folio: number, montoCentavos: number, concepto: string, horaUtc: string, usuario: string, extra: Partial<GastoFalso> = {}): GastoFalso => ({
  id: `g${folio}`, folio, montoCentavos, concepto, autorizo: null, estado: 'registrado', registradoPor: quien(usuario),
  creadoEn: `${HOY}T${horaUtc}:00.000Z`, cancelacion: null, dia: HOY, ...extra,
})

function escenario(api: ApiFalsa) {
  api.hoyPrivada = HOY
  api.solicitudesPendientes = 0
  api.gastos = [
    gasto(13, 32000, 'Focos para la caseta', '14:31', 'caja.norte', {
      estado: 'cancelado', cancelacion: { en: `${HOY}T15:00:00.000Z`, solicitadaPor: quien('caja.norte'), autorizoPor: quien('super.norte'), motivo: 'Se capturó dos veces' },
    }),
    gasto(14, 18000, 'Garrafones de agua', '15:12', 'caja.norte', { autorizo: 'Administración' }),
    gasto(15, 64550, 'Material de limpieza', '18:05', 'caja.norte'),
    gasto(16, 150000, 'Pago de jardinería (quincena)', '23:40', 'super.norte', { autorizo: 'Administración' }),
  ]
}

async function entrar(page: Page, usuario: string, api = new ApiFalsa()) {
  if (!api.persona && api.gastos.length === 0) escenario(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: /^Entrar a/ }).click()
  await expect(page).toHaveURL('/')
  return api
}

async function sinViolacionesGraves(page: Page) {
  await quieto(page)
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_010
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: true })
}

const ventana = (page: Page) => page.getByRole('dialog', { name: 'Agregar gasto' })
const botonAgregar = (page: Page) => page.getByRole('button', { name: 'Agregar gasto' })
const tabla = (page: Page) => page.getByRole('table')
const total = (page: Page) => tabla(page).getByRole('row').last()
const fila = (page: Page, folio: number) => tabla(page).getByRole('row').filter({ has: page.getByRole('cell', { name: String(folio), exact: true }) })
const dialogo = (page: Page) => page.getByRole('dialog')
const aviso = (page: Page, texto: string) => page.getByRole('status').filter({ hasText: texto })
const deApi = (api: ApiFalsa, folio: number) => api.gastos.find((g) => g.folio === folio)!
const anchoDelDocumento = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth)

async function pedirCancelacion(page: Page, folio: number, motivo: string) {
  await fila(page, folio).getByRole('button', { name: `Cancelar el gasto ${folio}` }).click()
  await expect(dialogo(page).getByRole('heading', { name: `Cancelar el gasto ${folio}` })).toBeVisible()
  await expect(dialogo(page)).toContainText('Otra persona autoriza la cancelación en Solicitudes. Mientras tanto, el gasto sigue contando.')
  await expect(dialogo(page).getByLabel('Motivo (obligatorio)')).toBeFocused()
  await expect(dialogo(page)).toContainText('0/300')
  await expect(dialogo(page).getByRole('button', { name: 'Pedir cancelación' })).toBeDisabled()
  await dialogo(page).getByLabel('Motivo (obligatorio)').fill(motivo)
  await expect(dialogo(page)).toContainText(`${motivo.length}/300`)
  await dialogo(page).getByRole('button', { name: 'Pedir cancelación' }).click()
  await expect(dialogo(page)).toHaveCount(0)
  await expect(aviso(page, `Cancelación del gasto ${folio} enviada a Solicitudes.`)).toBeVisible()
  await expect(fila(page, folio)).toContainText('Cancelación pendiente')
  await expect(fila(page, folio).getByRole('button', { name: `Cancelar el gasto ${folio}` })).toHaveCount(0)
}

test.describe('Spec 010: gastos del día en /corte', () => {
  test('AC-8: el cajero ve solo sus gastos de hoy, con folio, y captura uno con Idempotency-Key', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await page.goto('/corte')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Corte de caja')
    await expect(page.getByText('Cierre de la caja de Demo Norte y gastos en efectivo de hoy, lun 14 dic 2026. El cierre cuenta los gastos de todos; en la lista solo ves los tuyos.')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Mis gastos de hoy' })).toBeVisible()
    await expect(total(page)).toHaveText('Total de tus gastos · 2 gastos · Los cancelados no cuentan$825.50')
    await expect(tabla(page).getByRole('row')).toHaveCount(5) // encabezado, 13, 14, 15 y total; el 16 es de super.norte (Q4)
    await expect(tabla(page).getByRole('row').nth(1)).toContainText('1512:05Material de limpieza$645.50')
    await expect(fila(page, 14)).toContainText('09:12')
    await expect(fila(page, 14)).toContainText('Autorizó: Administración')
    await expect(fila(page, 14)).not.toContainText('caja.norte')
    await expect(fila(page, 13)).toContainText('CANCELADO')
    await expect(fila(page, 13).getByRole('button')).toHaveCount(0)
    await captura(page, '01-cajero-1366')
    await sinViolacionesGraves(page)
    expect(await anchoDelDocumento(page)).toBe(1366) // sin scroll horizontal (el encabezado oculto de Acciones mide 1px)

    // Validación en cliente, sin llamar a la API.
    await botonAgregar(page).click()
    await expect(ventana(page).getByLabel('Monto')).toBeFocused()
    await ventana(page).getByRole('button', { name: 'Agregar gasto' }).click()
    await expect(ventana(page).getByRole('alert').first()).toHaveText('Revisa 2 campos marcados.')
    await expect(ventana(page)).toContainText('Escribe el monto del gasto.')
    await expect(ventana(page)).toContainText('Escribe el concepto.')
    await expect(ventana(page).getByLabel('Monto')).toBeFocused()
    await ventana(page).getByLabel('Monto').fill('0')
    await ventana(page).getByLabel('Concepto').fill('Agua')
    await ventana(page).getByRole('button', { name: 'Agregar gasto' }).click()
    await expect(ventana(page)).toContainText('El monto debe ser mayor que $0.00.')
    expect(api.altasGasto).toHaveLength(0)

    await ventana(page).getByLabel('Monto').fill('250')
    await ventana(page).getByLabel('Concepto').fill('Garrafones de agua')
    await expect(ventana(page)).toContainText('18/120')
    await ventana(page).getByLabel('Autorizó (opcional)').fill('Administración')
    await ventana(page).getByLabel('Autorizó (opcional)').press('Enter')
    await expect(aviso(page, 'Gasto 17 agregado · $250.00.')).toBeVisible()
    expect(api.altasGasto).toHaveLength(1)
    expect(api.altasGasto[0]!.cuerpo).toEqual({ montoCentavos: 25000, concepto: 'Garrafones de agua', autorizo: 'Administración' })
    expect(api.altasGasto[0]!.llave).toMatch(/^[0-9a-f-]{36}$/)
    await expect(page.getByRole('heading', { name: 'Mis gastos de hoy' })).toBeVisible()
    await expect(tabla(page).getByRole('row').nth(1)).toContainText('17')
    await expect(total(page)).toHaveText('Total de tus gastos · 3 gastos · Los cancelados no cuentan$1,075.50')
    await expect(ventana(page)).toHaveCount(0)
    await expect(botonAgregar(page)).toBeFocused()

    // La llave se renueva después de un alta: el siguiente gasto no reutiliza la anterior.
    await botonAgregar(page).click()
    await expect(ventana(page).getByLabel('Monto')).toHaveValue('')
    await expect(ventana(page).getByLabel('Concepto')).toHaveValue('')
    await ventana(page).getByLabel('Monto').fill('10')
    await ventana(page).getByLabel('Concepto').fill('Pilas')
    await ventana(page).getByRole('button', { name: 'Agregar gasto' }).click()
    await expect(aviso(page, 'Gasto 18 agregado · $10.00.')).toBeVisible()
    expect(api.altasGasto[1]!.llave).not.toBe(api.altasGasto[0]!.llave)
  })

  test('AC-8: 409 DIA_CERRADO avisa con foco y conserva lo escrito (frame 04)', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    api.diaCerrado = true
    await page.goto('/corte')
    await botonAgregar(page).click()
    await ventana(page).getByLabel('Monto').fill('120')
    await ventana(page).getByLabel('Concepto').fill('Papel para el ticket')
    await ventana(page).getByRole('button', { name: 'Agregar gasto' }).click()
    const alerta = ventana(page).getByRole('alert')
    await expect(alerta).toContainText('La caja de hoy ya está cerrada: el gasto no se registró.')
    await expect(alerta).toContainText('Avisa al supervisor. Los datos siguen en el formulario.')
    await expect(alerta).toBeFocused()
    await expect(ventana(page).getByLabel('Monto')).toHaveValue('$120.00')
    await expect(ventana(page).getByLabel('Concepto')).toHaveValue('Papel para el ticket')
    await captura(page, '04-dia-cerrado')
    await sinViolacionesGraves(page)
    // RC-1: la llave va atada al cuerpo. Reenviar lo mismo reusa la llave (la API devolvería el mismo gasto)...
    // Hasta que llegue el segundo rechazo: si no, el aviso saldría después de corregir.
    const rechazo = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/gastos'))
    await ventana(page).getByRole('button', { name: 'Agregar gasto' }).click()
    await (await rechazo).finished()
    await expect(ventana(page).getByRole('alert')).toBeFocused()
    expect(api.altasGasto[1]!.llave).toBe(api.altasGasto[0]!.llave)
    // ...y corregir el gasto estrena otra: con la misma llave, la API devolvería el anterior y el corregido no se registraría.
    await ventana(page).getByLabel('Concepto').fill('Papel para el ticket térmico')
    await expect(ventana(page).getByRole('alert')).toHaveCount(0)
    api.diaCerrado = false
    await ventana(page).getByRole('button', { name: 'Agregar gasto' }).click()
    await expect(aviso(page, 'Gasto 17 agregado · $120.00.')).toBeVisible()
    expect(api.altasGasto[2]!.cuerpo).toEqual({ montoCentavos: 12000, concepto: 'Papel para el ticket térmico' })
    expect(api.altasGasto[2]!.llave).not.toBe(api.altasGasto[0]!.llave)
    await expect(page.getByRole('heading', { name: 'Mis gastos de hoy' })).toBeVisible()
  })

  test('AC-8 y D-1: el cajero pide la cancelación (el gasto sigue registrado) y otra persona la aprueba en Solicitudes', async ({ page, browser }) => {
    test.slow() // dos sesiones en el mismo test
    const api = await entrar(page, 'caja.norte')
    await page.goto('/corte')
    await fila(page, 15).getByRole('button', { name: 'Cancelar el gasto 15' }).click()
    await captura(page, '05-cancelar')
    await sinViolacionesGraves(page)
    await dialogo(page).getByRole('button', { name: 'Volver' }).click()
    await pedirCancelacion(page, 15, 'Se capturó dos veces')
    await expect(page.getByRole('heading', { name: 'Mis gastos de hoy' })).toBeFocused()
    // Changed-Path Evidence de la SPEC: con la cancelación directa, el gasto quedaría cancelado y el total bajaría.
    expect(api.cancelacionesGasto).toEqual([{ id: 'g15', cuerpo: { motivo: 'Se capturó dos veces' } }])
    expect(deApi(api, 15).estado).toBe('registrado')
    await expect(total(page)).toHaveText('Total de tus gastos · 2 gastos · Los cancelados no cuentan$825.50')

    // Otra persona (super.norte) la aprueba en su bandeja: otro navegador, con su propia sesión.
    const contexto = await browser.newContext({ locale: 'es-MX', timezoneId: 'America/Monterrey', viewport: { width: 1366, height: 768 }, baseURL: test.info().project.use.baseURL })
    const otra = await contexto.newPage()
    api.persona = null
    await entrar(otra, 'super.norte', api)
    await otra.goto('/solicitudes')
    const pendientes = otra.getByRole('listbox', { name: 'Solicitudes pendientes' })
    await expect(pendientes.getByRole('option')).toHaveCount(1)
    await expect(pendientes).toContainText('Cancelación del gasto 15 · $645.50')
    await expect(pendientes).toContainText('Pidió caja.norte')
    await expect(pendientes).toContainText('Motivo: Se capturó dos veces')
    await expect(pendientes).toContainText('Material de limpieza')
    const detalle = otra.getByRole('region', { name: 'Detalle de la solicitud' })
    await expect(detalle).toContainText('Material de limpieza · $645.50')
    await sinViolacionesGraves(otra)
    await detalle.getByRole('button', { name: /^Aprobar/ }).click()
    await expect(aviso(otra, 'Gasto 15 cancelado.')).toBeVisible()
    expect(deApi(api, 15).estado).toBe('cancelado')
    expect(api.aprobadas).toEqual(['sg-g15'])

    await otra.goto('/corte')
    await expect(otra.getByRole('heading', { name: 'Gastos del día' })).toBeVisible()
    await expect(fila(otra, 15)).toContainText('CANCELADO')
    await expect(total(otra)).toHaveText('Total · 2 gastos · Los cancelados no cuentan$1,680.00')
    await contexto.close()
  })

  test('AC-8 y D-8: el supervisor también pide la cancelación; no la puede aprobar él mismo', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await page.goto('/corte')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Corte de caja')
    await expect(page.getByText('Cierre de la caja de Demo Norte y gastos en efectivo del día.')).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Día', exact: true })).toHaveValue(HOY)
    await expect(page.getByRole('heading', { name: 'Gastos del día' })).toBeVisible()
    await expect(total(page)).toHaveText('Total · 3 gastos · Los cancelados no cuentan$2,325.50')
    await expect(fila(page, 16)).toContainText('Autorizó: Administraciónsuper.norte')
    await expect(fila(page, 15)).toContainText('caja.norte')
    await captura(page, '06-supervisor-1366')
    await sinViolacionesGraves(page)
    expect(await anchoDelDocumento(page)).toBe(1366)

    await pedirCancelacion(page, 16, 'Se pagó con otra caja')
    expect(api.cancelacionesGasto).toEqual([{ id: 'g16', cuerpo: { motivo: 'Se pagó con otra caja' } }])
    expect(deApi(api, 16).estado).toBe('registrado')
    await expect(total(page)).toHaveText('Total · 3 gastos · Los cancelados no cuentan$2,325.50')

    // La solicitud es suya y el gasto también: la autoriza el administrador (dos personas, supervisor → admin).
    await page.goto('/solicitudes')
    await expect(page.getByRole('listbox', { name: 'Solicitudes pendientes' })).toContainText('Cancelación del gasto 16 · $1,500.00')
    await expect(page.getByRole('region', { name: 'Detalle de la solicitud' })).toContainText('Lo autoriza el administrador')
    await expect(page.getByRole('button', { name: /^Aprobar/ })).toHaveCount(0)
  })

  test('Supervisor con un día pasado: lista de ese día, sin «Agregar gasto»', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    api.gastos.push(gasto(12, 5000, 'Cinta adhesiva', '16:00', 'caja.norte', { dia: '2026-12-13' }))
    await page.goto('/corte?dia=2026-12-13')
    await expect(page.getByRole('textbox', { name: 'Día', exact: true })).toHaveValue('2026-12-13')
    await expect(page.getByRole('heading', { name: 'Gastos del día' })).toBeVisible()
    await expect(tabla(page)).toContainText('Cinta adhesiva')
    await expect(botonAgregar(page)).toHaveCount(0)
    await page.getByRole('textbox', { name: 'Día', exact: true }).fill(HOY)
    await expect(page).toHaveURL('/corte')
    await expect(page.getByRole('heading', { name: 'Gastos del día' })).toBeVisible()
  })

  test('A 360 px: tarjetas con folio y la cancelación de 44 px (frame 02)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await entrar(page, 'caja.norte')
    await page.goto('/corte')
    const lista = page.getByRole('list', { name: 'Mis gastos de hoy' })
    await expect(lista.getByRole('listitem')).toHaveCount(3)
    await expect(lista.getByRole('listitem').first()).toContainText('Folio 15 · 12:05')
    await expect(lista.getByRole('listitem').nth(2)).toContainText('CANCELADO')
    const boton = lista.getByRole('button', { name: 'Cancelar el gasto 15' })
    expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    expect(await anchoDelDocumento(page)).toBeLessThanOrEqual(360)
    await expect(page.getByRole('region', { name: 'Mis gastos de hoy' })).toContainText('Total de tus gastos · 2 gastos · Los cancelados no cuentan$825.50')
    await captura(page, '02-cajero-360')
    await sinViolacionesGraves(page)
  })
})

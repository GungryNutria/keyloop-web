import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'

// Dos cajas cobran al mismo titular: la segunda confirma lo que vio, o nada. El cobro dice desde qué mes; si ya se pagó, la API responde
// 409 MES_YA_PAGADO en vez de cobrar los meses que siguen. API simulada y datos ficticios; hoy es 5 dic 2026.

const OTRA_CAJA = 'Otra caja ya cobró esos meses. Revisa lo que queda por cobrar antes de confirmar.'
const NUEVO = '10000888'
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })
const reintentar = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' }).getByRole('button', { name: /^Reintentar/ })
const tarjeta = (page: Page, nombre: string) => page.getByRole('group', { name: nombre, exact: true })
const metodo = (page: Page, nombre = 'Efectivo') => page.getByRole('group', { name: /^Método/ }).getByRole('button', { name: nombre, exact: true })
const aviso = (page: Page) => page.getByRole('alert').filter({ hasText: OTRA_CAJA })
const renglones = (x: unknown) => (x as { renglones: unknown[] }).renglones
const TM2 = { tagId: 'tm2', esquema: 'mensual', desde: '2026-10', meses: 3 }

async function entrar(page: Page, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.deudaDePropuesta = [{ tagId: 'tm2', estado: 'SUSPENDER', desde: '2026-10', meses: 3 }]
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  return api
}
async function abrir(page: Page, preparar?: (api: ApiFalsa) => void) {
  const api = await entrar(page, preparar)
  await page.goto('/titular/maria/cobrar')
  await expect(tarjeta(page, 'TAG 10000002')).toContainText('oct 2026 a dic 2026')
  return api
}
/** Otra caja cobró 10000002 hasta diciembre: ahora solo se le propone enero. */
function pagaOtraCaja(api: ApiFalsa) {
  api.pagadoEnOtraCaja.tm2 = '2026-12'
  api.deudaDePropuesta = [{ tagId: 'tm2', estado: 'AVISAR', desde: '2027-01', meses: 1 }]
}
async function reconectar(page: Page) {
  await page.context().setOffline(true)
  await page.waitForTimeout(300)
  await page.context().setOffline(false)
  await page.waitForTimeout(800)
}

test('el cobro dice desde qué mes, en la vista previa y en el ticket; un TAG nuevo no lo lleva', async ({ page }) => {
  const api = await abrir(page, (a) => { a.deudaDePropuesta!.unshift({ tagId: 'tm1', estado: 'AVISAR', desde: '2027-01', meses: 1 }) })
  await tarjeta(page, 'TAG 10000001').getByRole('button', { name: /^Un mes más/ }).click()
  await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
  await page.getByLabel('Número del TAG nuevo (8 dígitos)').fill(NUEVO)
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  // Prepagado (al corriente hasta diciembre), moroso y nuevo.
  const esperado = [{ tagId: 'tm1', esquema: 'mensual', desde: '2027-01', meses: 2 }, TM2, { tagIndiceAlta: 0, esquema: 'mensual', meses: 1 }]
  expect(renglones(api.borradores.at(-1))).toEqual(esperado)
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(renglones(api.tickets[0])).toEqual(esperado)
})

for (const unSoloMetodo of [false, true]) {
  test(`otra caja cobró antes de confirmar${unSoloMetodo ? ', en una privada con un solo método' : ''}: no se cobra nada, se dice y hay que elegir el método otra vez`, async ({ page }) => {
    const api = await abrir(page, (a) => { if (unSoloMetodo) a.metodosPago = { activos: ['efectivo'], porOmision: 'efectivo' } })
    if (!unSoloMetodo) await elegirMetodo(page)
    await expect(confirmar(page)).toBeEnabled()
    pagaOtraCaja(api)
    await confirmar(page).click()
    await expect(aviso(page)).toBeVisible()
    await expect(tarjeta(page, 'TAG 10000002')).toContainText('ene 2027')
    expect(api.tickets).toEqual([])
    // Ni el botón ni un Enter seguido cobran lo que nadie ha visto.
    await expect(metodo(page)).toHaveAttribute('aria-pressed', 'false')
    await expect(confirmar(page)).toBeDisabled()
    await page.getByRole('heading', { level: 1 }).click()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(400)
    expect(api.tickets).toEqual([])
    // A propósito sí: elige el método y cobra enero.
    await elegirMetodo(page)
    await expect(confirmar(page)).toBeEnabled()
    await confirmar(page).click()
    await expect(page).toHaveURL(/\/ticket\/t1/)
    expect(renglones(api.tickets[0])).toEqual([{ tagId: 'tm2', esquema: 'mensual', desde: '2027-01', meses: 1 }])
  })
}

test('si otra caja cobró y la cajera cambia los meses, se entera en la vista previa', async ({ page }) => {
  const api = await abrir(page)
  await elegirMetodo(page)
  pagaOtraCaja(api)
  await tarjeta(page, 'TAG 10000002').getByRole('button', { name: /^Un mes más/ }).click()
  await expect(aviso(page)).toBeVisible()
  await expect(tarjeta(page, 'TAG 10000002')).toContainText('ene 2027')
  await expect(confirmar(page)).toBeDisabled()
  expect(api.tickets).toEqual([])
})

test('ficha → Agregar TAG: si otra caja ya cobró lo vencido, queda solo el TAG nuevo', async ({ page }) => {
  const api = await entrar(page)
  await page.goto('/titular/maria/agregar-tag')
  await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(NUEVO)
  await page.getByRole('button', { name: /^Cobrar/ }).click()
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  pagaOtraCaja(api)
  await confirmar(page).click()
  await expect(aviso(page)).toBeVisible()
  await expect(tarjeta(page, 'TAG 10000002')).toHaveCount(0)
  await expect(tarjeta(page, `TAG ${NUEVO}`)).toBeVisible()
  await expect(confirmar(page)).toBeDisabled()
  expect(api.tickets).toEqual([])
})

test('por casa: la cuota también dice desde qué mes', async ({ page }) => {
  const api = await entrar(page, (a) => { a.modalidad = 'por_unidad'; a.pagadoCasa = '2026-09' })
  await page.goto('/titular/maria/cobrar')
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  expect(api.borradores.at(-1)).toMatchObject({ cuotaCasa: { desde: '2026-10', meses: 3 } })
  api.pagadoCasa = '2026-12'
  await confirmar(page).click()
  await expect(aviso(page)).toBeVisible()
  await expect(confirmar(page)).toBeDisabled()
  await expect(metodo(page)).toHaveAttribute('aria-pressed', 'false')
  expect(api.tickets).toEqual([])
})

test('el ticket se guardó pero la respuesta se perdió: al volver la red no culpa a otra caja, y reintentar devuelve el mismo ticket', async ({ page }) => {
  const api = await abrir(page)
  const llaves: (string | undefined)[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/v1/tickets')) llaves.push(r.headers()['idempotency-key']) })
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  api.pierdeTicket = true
  api.alCobrar = () => pagaOtraCaja(api)
  await confirmar(page).click()
  await expect(reintentar(page)).toBeEnabled()
  api.pierdeTicket = false
  await reconectar(page)
  // Lo que debe ya cambió, por su propio ticket: la pantalla no se rearma hasta saberlo.
  await expect(aviso(page)).toHaveCount(0)
  await expect(tarjeta(page, 'TAG 10000002')).toContainText('oct 2026 a dic 2026')
  await expect(reintentar(page)).toBeEnabled()
  await reintentar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(llaves).toHaveLength(2)
  expect(llaves[1]).toBe(llaves[0])
  expect(api.tickets).toHaveLength(1)
})

test('la petición no llegó y otra caja cobró mientras tanto: el reintento no cobra', async ({ page }) => {
  const api = await abrir(page)
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  api.redCaida = true
  await confirmar(page).click()
  await expect(reintentar(page)).toBeEnabled()
  api.redCaida = false
  pagaOtraCaja(api)
  await reintentar(page).click()
  await expect(aviso(page)).toBeVisible()
  await expect(tarjeta(page, 'TAG 10000002')).toContainText('ene 2027')
  await expect(confirmar(page)).toBeDisabled()
  expect(api.tickets).toEqual([])
})

test('confirmar sin red falla en el momento: al volver la red no se cobra solo, ni aunque la cajera ya haya salido', async ({ page }) => {
  const api = await abrir(page)
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  await page.context().setOffline(true)
  api.redCaida = true
  await confirmar(page).click()
  await expect(reintentar(page)).toBeEnabled()
  await page.getByRole('region', { name: 'Vista previa del cobro' }).getByRole('button', { name: /^Cancelar/ }).click()
  api.redCaida = false
  await page.context().setOffline(false)
  await page.waitForTimeout(1_000)
  expect(api.tickets).toEqual([])
})

// ---------- Con la API de la spec 036 ----------

const CAMBIARON = 'Los meses por cobrar cambiaron. Este cobro no se hizo.'

test('spec 036: mensualidad, anualidad y sus vencidas llevan `desde`, y la API nueva los acepta', async ({ page }) => {
  const api = await abrir(page, (a) => {
    a.api036 = true
    a.deudaDePropuesta = [{ tagId: 'tm1', estado: 'AVISAR', desde: '2026-12', meses: 1 }, { tagId: 'tm2', estado: 'SUSPENDER', desde: '2026-10', meses: 3 }, { tagId: 'tm3', estado: 'SUSPENDER', desde: '2026-09', meses: 4 }]
  })
  for (const n of ['10000001', '10000003']) await tarjeta(page, `TAG ${n}`).getByRole('button', { name: 'Anualidad' }).click()
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  // La API simulada propone la anualidad desde noviembre.
  expect(renglones(api.tickets[0])).toEqual([
    { tagId: 'tm1', esquema: 'anual', desde: '2026-11' }, TM2,
    { tagId: 'tm3', esquema: 'mensual', desde: '2026-09', meses: 2 }, { tagId: 'tm3', esquema: 'anual', desde: '2026-11' },
  ])
})

for (const anual of [false, true]) {
  test(`spec 036: MESES_CAMBIARON${anual ? ' en una anualidad sin nada vencido' : ''}: no se cobra, se dice, se relee y hay que elegir el método otra vez`, async ({ page }) => {
    const api = await entrar(page, (a) => { a.api036 = true; if (anual) a.deudaDePropuesta = [{ tagId: 'tm2', estado: 'AVISAR', desde: '2026-12', meses: 1 }] })
    await page.goto('/titular/maria/cobrar')
    if (anual) await tarjeta(page, 'TAG 10000002').getByRole('button', { name: 'Anualidad' }).click()
    await elegirMetodo(page)
    await expect(confirmar(page)).toBeEnabled()
    pagaOtraCaja(api)
    if (anual) { api.pagadoEnOtraCaja.tm2 = '2027-11'; api.deudaDePropuesta = [{ tagId: 'tm2', estado: 'OK', desde: '2027-12', meses: 1 }] }
    await confirmar(page).click()
    await expect(page.getByRole('alert').filter({ hasText: CAMBIARON })).toBeVisible()
    await expect(tarjeta(page, 'TAG 10000002')).toContainText(anual ? 'dic 2027' : 'ene 2027')
    await expect(metodo(page)).toHaveAttribute('aria-pressed', 'false')
    await expect(confirmar(page)).toBeDisabled()
    expect(api.tickets).toEqual([])
  })
}

test('spec 036: por casa, también en el alta de un residente en una casa sin pagos', async ({ page }) => {
  const api = await entrar(page, (a) => { a.api036 = true; a.modalidad = 'por_unidad'; a.pagadoCasa = null })
  // Como llega del alta guiada: el titular nuevo va en el estado de la ruta.
  await page.evaluate((numero) => {
    const titular = { tipo: 'residente', nombre: 'Nora Ejemplo', celular: '5555500320', unidadId: 'u101' }
    history.replaceState({ usr: { alta: { nombre: titular.nombre, titular, tags: [{ numero }] } }, key: 'prueba', idx: 0 }, '', '/alta/cobrar')
  }, NUEVO)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Alta y cobro de Nora Ejemplo' })).toBeVisible()
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1/)
  expect(api.tickets[0]).toMatchObject({ renglones: [], cuotaCasa: { desde: '2026-12', meses: 1 } })
})

test('spec 036: DESDE_REQUERIDO dice lo que manda la API y no cobra', async ({ page }) => {
  const api = await abrir(page)
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
  await page.route('**/api/v1/tickets', (r) => (r.request().method() === 'POST'
    ? r.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ codigo: 'DESDE_REQUERIDO', mensaje: 'Recarga la página para cobrar.', campos: [{ campo: 'renglones.0.desde', codigo: 'requerido', mensaje: 'Falta el mes desde el que se cobra.' }] }) }) : r.fallback()))
  await confirmar(page).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Recarga la página para cobrar.' })).toBeVisible()
  expect(api.tickets).toEqual([])
})

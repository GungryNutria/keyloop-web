import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// Spec 035: el formulario «Anular el ticket» del administrador cuando la vista previa (`GET /tickets/:id/regresos`) falla. Se reintenta cada
// 5 s: ni el cuadro cambia de alto, ni se reanuncia el mensaje, ni se mueve el foco. Un rechazo de la API no se reintenta. Datos ficticios.

const REEMBOLSO = 'Del ticket 101 salió un reembolso por suspensión: ya no se puede anular.'
const NO_SE_DESHACE = 'No se puede deshacer.'
const json = (status: number, codigo: string, mensaje: string) => ({ status, contentType: 'application/json', body: JSON.stringify({ codigo, mensaje }) })
const RECHAZO = json(409, 'TICKET_CON_REEMBOLSO', REEMBOLSO)
const formulario = (page: Page) => page.getByRole('region', { name: 'Anular el ticket 101' })
const motivo = (page: Page) => formulario(page).getByRole('textbox', { name: 'Motivo (obligatorio)' })
const anular = (page: Page) => formulario(page).getByRole('button', { name: /^Anular (ticket|sin devolver)$/ })

/** Abre el formulario; `previa` contesta cada lectura de la vista previa. Devuelve cuántas van. */
async function abrir(page: Page, previa: (n: number) => ReturnType<typeof json> | 'red' | 'normal', ancho = 1366, sePuede = true) {
  await page.setViewportSize({ width: ancho, height: ancho === 360 ? 740 : 768 })
  const api = new ApiFalsa()
  await api.instalar(page)
  const lecturas = { n: 0, sondeo: [] as boolean[] }
  await page.route('**/api/v1/tickets/*/regresos', async (r) => {
    lecturas.sondeo.push(r.request().headers()['x-sondeo'] === '1')
    const x = previa(++lecturas.n)
    // Con una respuesta instantánea el esqueleto no alcanza a pintarse; en producción sí.
    await new Promise((ok) => setTimeout(ok, 250))
    return x === 'red' ? r.abort('failed') : x === 'normal' ? r.fallback() : r.fulfill(x)
  })
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('admin.demo')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page).toHaveURL('/')
  await page.goto('/ticket/t1')
  await page.getByRole('button', { name: 'Anular ticket' }).click()
  // Spec 043: lo primero es si se devuelve dinero.
  if (sePuede) {
    await expect(formulario(page).getByRole('radio', { name: 'Sí' })).toBeFocused()
    await formulario(page).getByRole('radio', { name: 'No' }).check()
  } else await expect(motivo(page)).toBeFocused()
  await motivo(page).fill('Se cobró dos veces')
  // La onda del clic en «No» termina de quitarse.
  await expect(formulario(page).locator('.MuiTouchRipple-ripple')).toHaveCount(0)
  return { api, lecturas }
}

/** Observa el formulario un rato: cada alto que toma y cada cambio de su contenido (lo que un lector volvería a anunciar). */
async function observar(page: Page, ms: number) {
  return formulario(page).evaluate((f, ms) => new Promise<{ altos: number[]; cambios: number; foco: boolean }>((ok) => {
    const altos = new Set<number>()
    let cambios = 0
    const foco = document.activeElement
    let conFoco = true
    const mira = new MutationObserver((m) => { cambios += m.length })
    mira.observe(f, { childList: true, characterData: true, subtree: true })
    const fin = performance.now() + ms
    const paso = () => {
      altos.add(Math.round(f.getBoundingClientRect().height))
      conFoco &&= document.activeElement === foco
      if (performance.now() < fin) { requestAnimationFrame(paso); return }
      mira.disconnect()
      ok({ altos: [...altos], cambios, foco: conFoco })
    }
    paso()
  }), ms)
}

for (const ancho of [1366, 360]) {
  test(`a ${ancho}: la API dice que no se puede anular (409): se dice una vez, sin reintentar, y no se ofrece`, async ({ page }) => {
    const { api, lecturas } = await abrir(page, () => RECHAZO, ancho, false)
    await expect(formulario(page).getByRole('status')).toHaveText(REEMBOLSO)
    expect(await observar(page, 11_500)).toEqual({ altos: [expect.any(Number)], cambios: 0, foco: true })
    expect(lecturas.n).toBe(1)
    await expect(formulario(page).getByText(REEMBOLSO)).toHaveCount(1)
    await expect(formulario(page).getByText(NO_SE_DESHACE)).toHaveCount(0)
    await expect(anular(page)).toBeDisabled()
    await expect(motivo(page)).toHaveValue('Se cobró dos veces')
    expect(api.anulaciones).toEqual([])
    // Se puede salir.
    await formulario(page).getByRole('button', { name: 'Volver' }).click()
    await expect(formulario(page)).toHaveCount(0)
  })
}

for (const [cual, falla, mensaje] of [
  ['500', json(500, 'ERROR_INTERNO', 'Algo salió mal.'), 'Algo salió mal.'],
  ['red caída', 'red', 'No se pudo conectar con el servidor. Revisa la conexión y reintenta.'],
] as const) {
  test(`${cual}: se reintenta sin que el cuadro se mueva ni se reanuncie, y se puede anular`, async ({ page }) => {
    const { api, lecturas } = await abrir(page, () => falla)
    await expect(formulario(page).getByRole('status')).toHaveText(mensaje)
    const antes = lecturas.n
    expect(await observar(page, 11_500)).toEqual({ altos: [expect.any(Number)], cambios: 0, foco: true })
    expect(lecturas.n - antes).toBeGreaterThanOrEqual(2)
    await expect(formulario(page).getByText(NO_SE_DESHACE)).toBeVisible()
    await anular(page).click()
    await expect(page.getByText('Ticket 101 anulado.')).toBeVisible()
    expect(api.anulaciones).toEqual([{ id: 't1', cuerpo: { motivo: 'Se cobró dos veces', devolucion: { montoCentavos: 0 } } }])
  })
}

test('si el reintento sale bien, muestra lo que le pasa a cada TAG y deja de preguntar', async ({ page }) => {
  const { lecturas } = await abrir(page, (n) => (n === 1 ? json(500, 'ERROR_INTERNO', 'Algo salió mal.') : 'normal'))
  await expect(formulario(page).getByRole('status')).toHaveText('Algo salió mal.')
  await expect(formulario(page).getByText('Al anularlo:')).toBeVisible({ timeout: 8_000 })
  await expect(formulario(page).getByRole('status')).toHaveCount(0)
  await page.waitForTimeout(5_500)
  expect(lecturas.n).toBe(2)
  await expect(anular(page)).toBeEnabled()
})

test('si el envío y el reintento dicen lo mismo, el mensaje sale una sola vez', async ({ page }) => {
  const { api } = await abrir(page, (n) => (n === 1 ? json(500, 'ERROR_INTERNO', 'Algo salió mal.') : RECHAZO))
  api.falloDeAnular = { estado: 409, cuerpo: { codigo: 'TICKET_CON_REEMBOLSO', mensaje: REEMBOLSO } }
  await expect(formulario(page).getByRole('status')).toHaveText('Algo salió mal.')
  await anular(page).click()
  await expect(formulario(page).getByRole('alert')).toContainText(REEMBOLSO)
  await expect(anular(page)).toBeDisabled({ timeout: 8_000 })
  await expect(formulario(page).getByText(REEMBOLSO)).toHaveCount(1)
})

test('SCRUM-73: la vista previa y la anulación en duda se releen solas con X-Sondeo; lo que hace la persona, sin él', async ({ page }) => {
  const { lecturas } = await abrir(page, (n) => (n <= 2 ? 'red' : 'normal'))
  await expect.poll(() => lecturas.n, { timeout: 15_000 }).toBe(3)
  expect(lecturas.sondeo).toEqual([false, true, true])
  const releidas: boolean[] = []
  await page.route('**/api/v1/tickets/t1/solicitar-anulacion', (r) => r.abort('failed'))
  page.on('request', (r) => { if (r.method() === 'GET' && r.url().endsWith('/api/v1/tickets/t1')) releidas.push(r.headers()['x-sondeo'] === '1') })
  await anular(page).click()
  await expect.poll(() => releidas.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(3)
  expect(releidas.slice(0, 3)).toEqual([false, true, true])
})

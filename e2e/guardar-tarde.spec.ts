import { expect, test, type Page, type Route } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'
import { quieto } from './quieto'

// La cajera confirma y sale antes de que la API conteste: la respuesta tardía no la mueve de donde está. Se avisa, con un enlace para abrir lo que se
// guardó. API simulada y datos ficticios.

async function entrar(page: Page, usuario = 'caja.norte') {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  if (usuario === 'caja.ambas') await page.getByRole('button', { name: /^Entrar a/ }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  return api
}
/** Detiene el siguiente envío a `ruta`; `soltar` deja que la API conteste. */
async function detener(page: Page, ruta: string) {
  let soltar = () => {}
  const espera = new Promise<void>((ok) => { soltar = ok })
  let llego = false
  await page.route(ruta, async (r: Route) => { if (r.request().method() !== 'POST') return r.fallback(); llego = true; await espera; await r.fallback() })
  return { soltar: () => soltar(), llego: () => expect.poll(() => llego).toBe(true) }
}
const aCaja = (page: Page) => page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /^Caja/ }).click()
const salirDelCobro = (page: Page) => page.getByRole('dialog', { name: '¿Salir sin saber si se guardó?' }).getByRole('button', { name: 'Salir del cobro' }).click()
const aviso = (page: Page, texto: string) => page.locator('.MuiSnackbar-root').filter({ hasText: texto })
const duda = (page: Page) => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.includes('.duda.')).length)
async function cobrar(page: Page) {
  await page.goto('/titular/maria')
  await page.getByRole('button', { name: /^Cobrar/ }).first().click()
  await elegirMetodo(page)
  const envio = await detener(page, '**/api/v1/tickets')
  await page.getByRole('button', { name: /^Confirmar/ }).last().click()
  await envio.llego()
  return envio
}
const siguiente = (page: Page) => page.getByRole('button', { name: /^Siguiente/ }).click()
async function alta(page: Page, nombre: string, tag?: string) {
  await page.goto('/alta')
  await page.getByRole('button', { name: 'Proveedor', exact: true }).click()
  await page.getByLabel('Nombre', { exact: true }).fill(nombre)
  await page.getByLabel('Teléfono').fill('5555550102')
  await siguiente(page)
  await siguiente(page)
  if (tag) { await page.getByRole('button', { name: 'Agregar TAG' }).click(); await page.getByLabel(/^Número de TAG 1/).fill(tag) }
  await siguiente(page)
}

for (const ancho of [1366, 360]) test(`a ${ancho}, un cobro: sigue donde está, sale el aviso y abre el ticket`, async ({ page }) => {
  await page.setViewportSize({ width: ancho, height: 768 })
  const api = await entrar(page)
  const envio = await cobrar(page)
  await page.evaluate(() => history.back())
  await salirDelCobro(page)
  await expect(page).toHaveURL('/titular/maria')
  envio.soltar()
  await expect(aviso(page, 'se guardó')).toContainText(/^El ticket \d+ de María Ejemplo se guardó/)
  await expect(page).toHaveURL('/titular/maria')
  expect(await duda(page)).toBe(0)
  const caja = (await aviso(page, 'se guardó').boundingBox())!
  if (process.env.CAPTURAS_76) { await quieto(page); await page.screenshot({ path: `${process.env.CAPTURAS_76}/aviso-tarde-${ancho}.png` }) }
  expect(caja.x).toBeGreaterThanOrEqual(0)
  expect(caja.x + caja.width).toBeLessThanOrEqual(ancho)
  await aviso(page, 'se guardó').getByRole('link', { name: 'Abrir' }).click()
  await expect(page).toHaveURL(/\/ticket\/t1$/)
  await expect(aviso(page, 'se guardó')).toHaveCount(0)
  expect(api.tickets).toHaveLength(1)
})

test('un cobro, y ya regresó a él: es el mismo ticket, y se abre sin preguntar', async ({ page }) => {
  const api = await entrar(page)
  const envio = await cobrar(page)
  await aCaja(page)
  await salirDelCobro(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  await page.evaluate(() => history.back())
  await expect(page.getByRole('main').getByRole('button', { name: 'Reintentar', exact: true })).toBeFocused()
  envio.soltar()
  await expect(page).toHaveURL(/\/ticket\/t1$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(aviso(page, 'se guardó')).toHaveCount(0)
  expect(api.tickets).toHaveLength(1)
})

test('si cambió de privada, no se dice nada de la anterior', async ({ page }) => {
  const api = await entrar(page, 'caja.ambas')
  const envio = await cobrar(page)
  await page.getByTestId('privada-activa').click()
  await page.getByRole('menuitem').filter({ hasNotText: 'Activa ahora' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cambiar y descartar' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  envio.soltar()
  await expect.poll(() => api.tickets.length).toBe(1)
  await page.waitForTimeout(400)
  await expect(page).toHaveURL('/')
  await expect(aviso(page, 'se guardó')).toHaveCount(0)
})

test('un alta sin TAG: no la saca de la otra alta que ya está por cobrar, ni le borra lo capturado', async ({ page }) => {
  const api = await entrar(page)
  await alta(page, 'Transportes Uno')
  const envio = await detener(page, '**/api/v1/titulares')
  await page.getByRole('button', { name: /^Guardar/ }).last().click()
  await envio.llego()
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /^Caja/ }).click()
  await page.getByRole('main').getByRole('button', { name: /^Dar de alta/ }).click()
  await page.getByRole('button', { name: 'Proveedor', exact: true }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Transportes Dos')
  await page.getByLabel('Teléfono').fill('5555550103')
  await siguiente(page)
  await siguiente(page)
  await page.getByRole('button', { name: 'Agregar TAG' }).click()
  await page.getByLabel(/^Número de TAG 1/).fill('10000777')
  await siguiente(page)
  await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
  await expect(page).toHaveURL('/alta/cobrar')
  envio.soltar()
  await expect(aviso(page, 'El alta de Transportes Uno se guardó')).toBeVisible()
  await expect(page).toHaveURL('/alta/cobrar')
  expect(await page.evaluate(() => Object.entries(sessionStorage).find(([k]) => /^caja\.altaEnCurso\.[^.]+\.[^.]+$/.test(k))?.[1])).toContain('Transportes Dos')
  expect(api.altas).toHaveLength(1)
  await aviso(page, 'se guardó').getByRole('link', { name: 'Abrir' }).click()
  await expect(page).toHaveURL(/\/titular\/nuevo-1$/)
})

for (const [ancho, alto] of [[360, 740], [768, 1024], [740, 360]] as const) test(`a ${ancho}x${alto}, el aviso no tapa «Confirmar» de otro cobro`, async ({ page }) => {
  await page.setViewportSize({ width: ancho, height: alto })
  await entrar(page)
  const envio = await cobrar(page)
  await page.evaluate(() => history.back())
  await salirDelCobro(page)
  await page.evaluate(() => { history.pushState({ usr: null, key: 'otro', idx: 9 }, '', '/titular/proveedor/cobrar'); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) })
  const barra = page.getByRole('group', { name: 'Total y confirmar' })
  await expect(barra).toBeVisible()
  envio.soltar()
  const el = aviso(page, 'se guardó')
  await expect(el).toBeVisible()
  await quieto(page)
  const [a, b] = [(await el.boundingBox())!, (await barra.boundingBox())!]
  expect(a.y + a.height).toBeLessThanOrEqual(b.y)
  expect(a.y).toBeGreaterThanOrEqual(0)
  if (process.env.CAPTURAS_76) await page.screenshot({ path: `${process.env.CAPTURAS_76}/aviso-sobre-barra-${ancho}.png` })
})

test('regresar al cobro de un alta y cancelarlo no borra la otra que ya se empezó', async ({ page }) => {
  await entrar(page)
  const cobrarAlta = async (nombre: string, tag: string) => {
    await page.getByRole('main').getByRole('button', { name: /^Dar de alta/ }).click()
    await page.getByRole('button', { name: 'Proveedor', exact: true }).click()
    await page.getByLabel('Nombre', { exact: true }).fill(nombre)
    await page.getByLabel('Teléfono').fill('5555550102')
    await siguiente(page)
    await siguiente(page)
    await page.getByRole('button', { name: 'Agregar TAG' }).click()
    await page.getByLabel(/^Número de TAG 1/).fill(tag)
    await siguiente(page)
    await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(nombre) })).toBeVisible()
  }
  await cobrarAlta('Transportes Uno', '10000771')
  await aCaja(page)
  await cobrarAlta('Transportes Dos', '10000772')
  // Al cobro de la primera, con las flechas: alta Dos, Caja y el cobro de Uno.
  await page.evaluate(() => history.go(-3))
  await expect(page.getByRole('heading', { level: 1, name: /Transportes Uno/ })).toBeVisible()
  await page.getByRole('main').getByRole('button', { name: /^Cancelar/ }).first().click()
  await expect(page).toHaveURL('/')
  const guardado = await page.evaluate(() => Object.entries(sessionStorage).filter(([k]) => k.startsWith('caja.altaEnCurso.')).map(([k, v]) => [/^caja\.altaEnCurso\.[^.]+\.[^.]+$/.test(k), v] as const))
  expect(guardado.find(([alta]) => alta)?.[1]).toContain('Transportes Dos')
  expect(guardado.map(([, v]) => v).join()).not.toContain('Transportes Uno')
})

test('a 360, el aviso con un nombre largo se lee completo y no se sale', async ({ page }) => {
  const nombre = 'María Fernanda de los Ángeles Ejemplo Villavicencio y Domínguez-Etcheverría'
  await page.setViewportSize({ width: 360, height: 740 })
  const api = await entrar(page)
  api.nombreDeCobro = nombre
  const envio = await cobrar(page)
  await page.evaluate(() => history.back())
  await salirDelCobro(page)
  envio.soltar()
  const el = aviso(page, 'se guardó')
  await expect(el).toContainText(`El ticket 101 de ${nombre} se guardó`)
  await quieto(page)
  const [c, abrir] = [(await el.boundingBox())!, (await el.getByRole('link', { name: 'Abrir' }).boundingBox())!]
  expect([c.x >= 0, c.x + c.width <= 360, abrir.x + abrir.width <= c.x + c.width, abrir.height >= 44]).toEqual([true, true, true, true])
  expect(await el.evaluate((x) => Array.from(x.querySelectorAll('*')).filter((h) => h.scrollWidth > h.clientWidth + 1 && getComputedStyle(h).display !== 'inline').length)).toBe(0)
  if (process.env.CAPTURAS_76) await page.screenshot({ path: `${process.env.CAPTURAS_76}/aviso-nombre-largo-360.png` })
})

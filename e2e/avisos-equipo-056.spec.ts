import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, PERSONAS } from './api-falsa'
import { AHORA, AvisosFalsos } from './avisos-056'
import { elegirMetodo } from './metodo'
import { quieto } from './quieto'

// Spec 056 (E4, AC-8 a AC-10): avisos del administrador para el equipo. Diseño: docs/diseno/056, §5. API simulada con datos ficticios.
// Con CAPTURAS_056=<carpeta> guarda las pantallas a 1366, 768 y 360.

const SONDEO = 30_000
const ESPERA = 700

async function identificarse(page: Page, usuario: string) {
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (PERSONAS[usuario]!.privadas.length > 1) await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page).toHaveURL('/')
}
async function entrar(page: Page, usuario = 'caja.norte', preparar?: (f: AvisosFalsos, api: ApiFalsa) => void) {
  await page.clock.install({ time: new Date(AHORA) })
  const api = new ApiFalsa()
  api.hoyPrivada = '2026-12-29'
  const f = new AvisosFalsos(api)
  preparar?.(f, api)
  await api.instalar(page)
  await f.instalar(page)
  await page.goto('/entrar')
  await identificarse(page, usuario)
  return { api, f }
}
const aviso = (page: Page) => page.getByRole('region', { name: 'Aviso al equipo', exact: true })
const entendido = (page: Page) => aviso(page).getByRole('button', { name: 'Entendido' })
/** Pasa el tiempo del sondeo, ya con la respuesta. */
async function sondear(page: Page, f: AvisosFalsos) {
  const antes = f.pedidas.filter((p) => p.que === 'GET /mios').length
  await page.clock.fastForward(SONDEO + 100)
  await expect.poll(() => f.pedidas.filter((p) => p.que === 'GET /mios').length).toBeGreaterThan(antes)
  await page.waitForTimeout(150)
}
const leer = (page: Page) => page.waitForTimeout(ESPERA + 150)
const cerrar = async (page: Page) => { await leer(page); await entendido(page).click() }
const enviados = (f: AvisosFalsos, accion = 'entendido') => f.pedidas.filter((p) => p.que.endsWith(`/${accion}`))
const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
const cobroListo = (page: Page) => expect(talon(page).getByRole('status', { name: /^Total \$/ })).toBeVisible()
const seTocan = async (a: ReturnType<Page['locator']>, b: ReturnType<Page['locator']>) => {
  const [x, y] = [(await a.boundingBox())!, (await b.boundingBox())!]
  return x.x < y.x + y.width && y.x < x.x + x.width && x.y < y.y + y.height && y.y < x.y + x.height
}

test('sale solo en menos de un minuto, en cualquier pantalla, como texto y sin mover el foco', async ({ page }) => {
  const { f } = await entrar(page)
  await page.goto('/reportes')
  await page.keyboard.press('Control+KeyK')
  const busqueda = page.getByLabel('Buscar', { exact: true })
  await busqueda.fill('mar')
  await expect(aviso(page)).toHaveCount(0)
  f.publicar('Hoy cerramos <b>temprano</b>', 'Uno\nDos <img src=x onerror=alert(1)>')
  await sondear(page, f)
  await expect(aviso(page)).toBeVisible()
  await expect(aviso(page)).toContainText('Aviso de admin.demo')
  await expect(aviso(page)).toContainText('Hoy cerramos <b>temprano</b>')
  await expect(aviso(page).locator('b, img')).toHaveCount(0)
  expect(await aviso(page).getByText(/^Uno/).evaluate((e) => (e as HTMLElement).innerText)).toBe('Uno\nDos <img src=x onerror=alert(1)>')
  await expect(busqueda).toBeFocused()
  await page.keyboard.type('ía')
  await expect(busqueda).toHaveValue('maría')
  // Dentro de una región en vivo que ya estaba montada, y no es un diálogo: los atajos siguen.
  expect(await aviso(page).evaluate((e) => e.parentElement!.getAttribute('aria-live'))).toBe('polite')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('F8')
  await expect(page).toHaveURL('/solicitudes')
  await expect(aviso(page)).toBeVisible()
})

test('varios, del más antiguo al más nuevo; «Entendido» no se repite al recargar', async ({ page }) => {
  const { f } = await entrar(page, 'caja.norte', (x) => {
    x.publicar('Segundo', 'b', { inicio: '2026-12-29T22:00:00.000Z' })
    x.publicar('Primero', 'a', { inicio: '2026-12-29T21:00:00.000Z' })
    x.publicar('Solo jefes', 'c', { roles: ['supervisor'] })
    x.publicar('Mañana', 'd', { inicio: '2026-12-30T15:00:00.000Z', fin: '2026-12-31T15:00:00.000Z' })
  })
  await expect(aviso(page)).toContainText('1 de 2')
  await expect(aviso(page)).toContainText('Primero')
  await cerrar(page)
  await expect(aviso(page)).toContainText('2 de 2')
  await expect(aviso(page)).toContainText('Segundo')
  await cerrar(page)
  await expect(aviso(page)).toHaveCount(0)
  expect(enviados(f)).toHaveLength(2)
  await page.reload()
  await sondear(page, f)
  await expect(aviso(page)).toHaveCount(0)
  expect(enviados(f)).toHaveLength(2)
})

test('un clic que ya venía en camino no lo cierra, tampoco al que sigue', async ({ page }) => {
  const { f } = await entrar(page)
  f.publicar('Uno', 'a'); f.publicar('Dos', 'b')
  await sondear(page, f)
  await leer(page)
  await entendido(page).dblclick()
  await expect(aviso(page)).toContainText('Dos')
  expect(enviados(f)).toHaveLength(1)
  await cerrar(page)
  await expect(aviso(page)).toHaveCount(0)
})

test('retirado o vencido con la ventana abierta: desaparece', async ({ page }) => {
  const { f } = await entrar(page, 'caja.norte', (x) => { x.publicar('Uno', 'a'); x.publicar('Dos', 'b', { fin: '2026-12-29T23:30:00.000Z' }) })
  await expect(aviso(page)).toContainText('Uno')
  f.avisos[0]!.retiradoEn = AHORA
  await sondear(page, f)
  await expect(aviso(page)).toContainText('Dos')
  await expect(aviso(page)).not.toContainText('de 2')
  f.ahora = () => Date.parse('2026-12-29T23:30:00.000Z')
  await sondear(page, f)
  await expect(aviso(page)).toHaveCount(0)
})

test('sin red: se quita, no vuelve ni al recargar, y se manda cuando regresa', async ({ page }) => {
  const { f } = await entrar(page, 'caja.norte', (x) => { x.publicar('Uno', 'a') })
  f.sinRed = /entendido/
  await cerrar(page)
  await expect(aviso(page)).toHaveCount(0)
  await sondear(page, f)
  await expect(aviso(page)).toHaveCount(0)
  await page.reload()
  await sondear(page, f)
  await expect(aviso(page)).toHaveCount(0)
  expect(f.avisos[0]!.vistos.size).toBe(0)
  f.sinRed = null
  await sondear(page, f)
  await expect.poll(() => f.avisos[0]!.vistos.size).toBe(1)
  const n = enviados(f).length
  await sondear(page, f)
  expect(enviados(f)).toHaveLength(n)
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('avisos.')))).toEqual([])
  // Con el sondeo caído la pantalla sigue funcionando.
  f.sinRed = /./
  await sondear(page, f)
  await page.getByRole('main').getByRole('button', { name: /^Dar de alta/ }).click()
  await expect(page).toHaveURL('/alta')
})

test('AC-9: durante un cobro no cambia el foco, los meses ni el método, no tapa nada y Enter confirma', async ({ page }) => {
  const { api, f } = await entrar(page)
  await page.goto('/titular/maria/cobrar')
  await cobroListo(page)
  await elegirMetodo(page, 'Tarjeta')
  await page.getByRole('button', { name: 'Un mes más para 10000001' }).click()
  await cobroListo(page)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  const antes = await page.evaluate(() => ({ foco: document.activeElement?.tagName, oprimidos: Array.from(document.querySelectorAll('main [aria-pressed=true]')).map((e) => e.textContent) }))
  f.publicar('Hoy cerramos a las 18:00', 'Haz el corte antes de las 18:30.')
  await sondear(page, f)
  await expect(aviso(page)).toBeVisible()
  expect(await page.evaluate(() => ({ foco: document.activeElement?.tagName, oprimidos: Array.from(document.querySelectorAll('main [aria-pressed=true]')).map((e) => e.textContent) }))).toEqual(antes)
  // Nada del cobro queda debajo: en la esquina del aviso solo está el fondo de la pantalla.
  expect(await seTocan(aviso(page), talon(page))).toBe(false)
  const debajo = await aviso(page).evaluate((e) => {
    const c = e.getBoundingClientRect()
    return Array.from(document.querySelectorAll('main :is(button, input, textarea, [role=combobox], p, h1, h2)')).filter((x) => { const r = x.getBoundingClientRect(); return r.width && r.left < c.right && c.left < r.right && r.top < c.bottom && c.top < r.bottom }).map((x) => x.textContent)
  })
  expect(debajo).toEqual([])
  // Con el ratón, «Entendido» tampoco mueve el foco.
  await leer(page)
  await entendido(page).click()
  await expect(aviso(page)).toHaveCount(0)
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe(antes.foco)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/ticket/t1')
  expect(api.cobrado?.metodo).toBe('tarjeta')
})

test('en el cobro, con el foco en el aviso, Enter lo cierra sin confirmar y Esc no cancela', async ({ page }) => {
  const { api } = await entrar(page, 'caja.norte', (x) => { x.publicar('Uno', 'a') })
  await page.goto('/titular/maria/cobrar')
  await cobroListo(page)
  await elegirMetodo(page)
  const efectivo = page.getByRole('group', { name: /^Método/ }).getByRole('button', { name: 'Efectivo', exact: true })
  await efectivo.focus()
  await expect(aviso(page)).toBeVisible()
  await leer(page)
  await entendido(page).focus()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Enter')
  await expect(aviso(page)).toHaveCount(0)
  await expect(page).toHaveURL('/titular/maria/cobrar')
  await expect(efectivo).toBeFocused()
  expect(api.cobrado).toBeFalsy()
})

const CON_MUCHOS_RENGLONES = 'Uno\nDos\nTres\nCuatro\nCinco\nSeis\nSiete\nOcho'
test('en el cobro, Enter con el foco en el texto de un aviso largo no confirma', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  const { api } = await entrar(page, 'caja.norte', (x) => { x.publicar('Uno', CON_MUCHOS_RENGLONES) })
  await page.goto('/titular/maria/cobrar')
  await cobroListo(page)
  await elegirMetodo(page)
  await expect(aviso(page)).toBeVisible()
  await leer(page)
  await entendido(page).focus()
  await page.keyboard.press('Shift+Tab')
  await expect(aviso(page).getByText('Ocho')).toBeFocused()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(400)
  await expect(page).toHaveURL('/titular/maria/cobrar')
  expect(api.cobrado).toBeFalsy()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(aviso(page)).toHaveCount(0)
  expect(api.cobrado).toBeFalsy()
})

test('en el cobro, si deja de caber con el foco dentro no se esconde: Enter lo cierra y no confirma', async ({ page }) => {
  const { api } = await entrar(page, 'caja.norte', (x) => { x.publicar('Uno', 'a') })
  await page.goto('/titular/maria/cobrar')
  await cobroListo(page)
  await elegirMetodo(page)
  await expect(aviso(page)).toBeVisible()
  await leer(page)
  await entendido(page).focus()
  await page.setViewportSize({ width: 1366, height: 560 })
  await page.waitForTimeout(300)
  await expect(entendido(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(aviso(page)).toHaveCount(0)
  await page.waitForTimeout(400)
  await expect(page).toHaveURL('/titular/maria/cobrar')
  expect(api.cobrado).toBeFalsy()
})

test('en el cobro, si el siguiente no cabe y el foco sigue en «Entendido», también se puede cerrar', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  const { api, f } = await entrar(page, 'caja.norte', (x) => {
    x.publicar('Corto', 'a', { inicio: '2026-12-29T21:00:00.000Z' })
    x.publicar('Largo', CON_MUCHOS_RENGLONES, { inicio: '2026-12-29T22:00:00.000Z' })
  })
  await page.goto('/titular/maria/cobrar')
  await cobroListo(page)
  await elegirMetodo(page)
  await expect(aviso(page)).toContainText('Corto')
  await leer(page)
  await entendido(page).focus()
  await page.keyboard.press('Enter')
  await expect(aviso(page)).toContainText('Largo')
  await expect(entendido(page)).toBeFocused()
  // Lo que ya venía en camino no lo cierra; leído, sí.
  await page.keyboard.press('Enter')
  await expect(aviso(page)).toContainText('Largo')
  await leer(page)
  await page.keyboard.press('Enter')
  await expect(aviso(page)).toHaveCount(0)
  expect(enviados(f)).toHaveLength(2)
  await expect(page).toHaveURL('/titular/maria/cobrar')
  expect(api.cobrado).toBeFalsy()
})

// La regla: si el aviso se va con el foco dentro, por lo que sea, lo que se siga tecleando no llega al cobro; después, Enter sí confirma.
/** Ya cambió de diseño y se escondió: lo que se teclee antes todavía va al aviso. */
const achicar = async (page: Page, width: number, height: number) => { await page.setViewportSize({ width, height }); await expect(aviso(page)).toHaveCount(0) }
const SE_VA: Record<string, (page: Page, f: AvisosFalsos) => Promise<unknown>> = {
  'se cerró con Enter': async (page) => { await entendido(page).focus(); await page.keyboard.press('Enter') },
  'lo retiran': async (page, f) => { f.avisos[0]!.retiradoEn = AHORA; await page.clock.fastForward(SONDEO + 100); await expect(aviso(page)).toHaveCount(0) },
  'se achica a 900x768': (page) => achicar(page, 900, 768),
  'se achica a 360x740': (page) => achicar(page, 360, 740),
  'se achica y regresa': async (page) => { await achicar(page, 900, 768); await page.setViewportSize({ width: 1920, height: 1080 }) },
}
async function enElCobro(page: Page) {
  await page.setViewportSize({ width: 1920, height: 1080 })
  const x = await entrar(page, 'caja.norte', (y) => { y.publicar('Uno', CON_MUCHOS_RENGLONES) })
  await page.goto('/titular/maria/cobrar')
  await cobroListo(page)
  await elegirMetodo(page)
  await expect(aviso(page)).toBeVisible()
  await leer(page)
  return x
}
const enElTexto = (page: Page) => aviso(page).getByText('Ocho')
for (const [donde, foco] of [['el texto', enElTexto], ['«Entendido»', entendido]] as const) {
  for (const [motivo, seVa] of Object.entries(SE_VA)) {
    test(`en el cobro, con el foco en ${donde}, ${motivo}: Enter, Espacio y Esc no hacen nada; después, Enter confirma`, async ({ page }) => {
      const { api, f } = await enElCobro(page)
      await page.getByRole('main').getByRole('button', { name: /^Confirmar/ }).last().focus()
      await foco(page).focus()
      await seVa(page, f)
      for (const tecla of ['Enter', 'Space', 'Escape']) await page.keyboard.press(tecla)
      await page.waitForTimeout(ESPERA + 200)
      await expect(page).toHaveURL('/titular/maria/cobrar')
      expect(api.cobrado).toBeFalsy()
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL('/ticket/t1')
      expect(api.cobrado).toBeTruthy()
    })
  }
}

test('en el cobro, viniendo de «Cancelar», el segundo Enter no lo cancela; el foco regresa y después sí', async ({ page }) => {
  await enElCobro(page)
  const cancelar = page.getByRole('main').getByRole('button', { name: /^Cancelar/ }).last()
  await cancelar.focus()
  await entendido(page).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(cancelar).toBeFocused()
  await page.waitForTimeout(ESPERA + 200)
  await expect(page).toHaveURL('/titular/maria/cobrar')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/titular/maria')
})

test('con el foco en el aviso, si se abre un cobro que toma el foco, lo que se teclea no le llega', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await entrar(page, 'caja.norte', (x) => { x.publicar('Uno', CON_MUCHOS_RENGLONES) })
  await page.goto('/titular/maria')
  await page.getByRole('main').getByRole('button', { name: /^Cobrar/ }).first().click()
  await cobroListo(page)
  await page.goBack()
  await expect(page).toHaveURL('/titular/maria')
  await expect(aviso(page)).toBeVisible()
  await enElTexto(page).focus()
  await page.evaluate(() => { const w = window as unknown as { llegaron: string[] }; w.llegaron = []; window.addEventListener('keydown', (e) => w.llegaron.push(e.key)) })
  const llegaron = () => page.evaluate(() => (window as unknown as { llegaron: string[] }).llegaron)
  await page.goForward()
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true)
  await page.keyboard.press('Enter')
  expect(await llegaron()).toEqual([])
  await page.waitForTimeout(ESPERA + 200)
  await page.keyboard.press('Enter')
  expect(await llegaron()).toEqual(['Enter'])
})

test('llevar el foco a otra parte (Ctrl K o un clic) no detiene ninguna tecla', async ({ page }) => {
  await enElCobro(page)
  const busqueda = page.getByLabel('Buscar', { exact: true })
  await enElTexto(page).focus()
  await page.keyboard.press('Control+KeyK')
  await expect(busqueda).toBeFocused()
  await page.keyboard.type('a b')
  await expect(busqueda).toHaveValue('a b')
  await enElTexto(page).focus()
  await busqueda.click()
  await page.keyboard.type(' c')
  await expect(busqueda).toHaveValue(/ c/)
  await busqueda.fill('')
})

test('en el cobro, salir del aviso con Tab: Esc cancela de inmediato, como siempre', async ({ page }) => {
  await enElCobro(page)
  await enElTexto(page).focus()
  await page.keyboard.press('Shift+Tab')
  await expect(page).toHaveURL('/titular/maria/cobrar')
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL('/titular/maria')
})

test('al volver la red no pide nada por su cuenta: espera a la vuelta del reloj', async ({ page, context }) => {
  const { f } = await entrar(page)
  await page.waitForLoadState('networkidle')
  f.pedidas.length = 0
  await context.setOffline(true)
  await page.waitForTimeout(200)
  await context.setOffline(false)
  await page.waitForTimeout(400)
  expect(f.pedidas).toEqual([])
  await sondear(page, f)
  expect(f.pedidas.map((p) => [p.que, p.sondeo])).toEqual([['GET /mios', true]])
})

test('si no cabe sin tapar el cobro, espera a que termine', async ({ page }) => {
  const { f } = await entrar(page)
  await page.setViewportSize({ width: 1366, height: 560 })
  await page.goto('/titular/maria/cobrar')
  await cobroListo(page)
  f.publicar('Uno', 'a')
  await sondear(page, f)
  await expect(aviso(page)).toHaveCount(0)
  await page.setViewportSize({ width: 1366, height: 768 })
  await expect(aviso(page)).toBeVisible()
  await page.setViewportSize({ width: 1366, height: 560 })
  await expect(aviso(page)).toHaveCount(0)
  await elegirMetodo(page)
  await page.getByRole('button', { name: /^Confirmar/ }).click()
  await expect(page).toHaveURL('/ticket/t1')
  await expect(aviso(page)).toBeVisible()
})

test('al contar la caja no tapa la cuenta ni las casillas, y no se pierde lo capturado', async ({ page }) => {
  const { f } = await entrar(page, 'caja.norte', (_, api) => {
    api.cierres = [{ id: 'c', fecha: '2026-12-28', saldoInicial: { centavos: 0, origen: 'arrastre', desdeCierre: null, diasSinCerrar: [] }, efectivoCobradoCentavos: 0, gastosEfectivoCentavos: 0, ticketsEfectivo: 0, gastosRegistrados: 0, gastosCancelados: 0, contadoCentavos: 0, retiroBancoCentavos: 0, ajusteSaldoCentavos: 0, observaciones: null, cerradoPor: { id: 'u3', nombre: 'super.norte' }, cerradoEn: '2026-12-28T23:00:00.000Z', ajuste: null } as unknown as ApiFalsa['cierres'][number]]
  })
  await page.goto('/corte/contar')
  const casilla = page.getByRole('main').getByRole('textbox').first()
  await casilla.fill('3')
  await expect(casilla).toBeFocused()
  f.publicar('Uno', 'a')
  await sondear(page, f)
  await expect(aviso(page)).toBeVisible()
  expect(await seTocan(aviso(page), page.locator('main [aria-label="Cuenta del corte"]'))).toBe(false)
  expect(await seTocan(aviso(page), page.locator('main [aria-label="Billetes y monedas"]'))).toBe(false)
  await expect(casilla).toBeFocused()
  await cerrar(page)
  await expect(casilla).toHaveValue('3')
  await expect(casilla).toBeFocused()
})

test('al contar el dinero inicial no tapa el total ni las casillas; con la caja ya guardada sale normal', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  const { f } = await entrar(page, 'admin.demo', (_, a) => { a.cajaInicial = null })
  await page.goto('/configuracion/caja')
  const casilla = page.locator('#contado-100000')
  await casilla.fill('3')
  // El propio no le sale a quien lo publicó.
  f.publicar('Uno', 'a', { autor: 'otra.admin' })
  await sondear(page, f)
  await expect(aviso(page)).toBeVisible()
  expect(await seTocan(aviso(page), page.locator('main [aria-label="Total contado"]'))).toBe(false)
  expect(await seTocan(aviso(page), page.getByRole('region', { name: 'Cuenta el dinero que hay ahora en la caja' }))).toBe(false)
  await expect(casilla).toBeFocused()
  // En una columna no hay hueco: espera a que termine de contar.
  await page.setViewportSize({ width: 360, height: 740 })
  await expect(aviso(page)).toHaveCount(0)
  for (const d of [50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50]) await page.locator(`#contado-${d}`).fill('1')
  await page.getByRole('button', { name: 'Revisar', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('heading', { name: 'Dinero contado en la caja' })).toBeVisible()
  await expect(aviso(page)).toBeVisible()
})

test('con un diálogo abierto espera a que se cierre', async ({ page }) => {
  const { f } = await entrar(page)
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: /^Atajos/ }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  f.publicar('Uno', 'a')
  await sondear(page, f)
  await expect(page.getByText('Uno', { exact: true })).not.toBeVisible()
  await page.keyboard.press('Escape')
  await expect(aviso(page)).toBeVisible()
})

test('al cambiar de privada o de persona no queda el aviso anterior', async ({ page }) => {
  const { f } = await entrar(page, 'caja.ambas', (x) => { x.publicar('De Norte', 'a', { roles: ['cajero'] }) })
  await expect(aviso(page)).toContainText('De Norte')
  // Detenida la respuesta de la otra privada: mientras llega, no se ve nada.
  let soltar = () => {}
  const espera = new Promise<void>((r) => { soltar = r })
  await page.route('**/api/v1/avisos-equipo/mios', async (r) => { await espera; await r.fallback() })
  await page.getByRole('button', { name: /Cambiar de privada/ }).click()
  await page.getByRole('menuitem', { name: /Demo Sur/ }).click()
  await expect(page.getByText('Ahora trabajas en Demo Sur')).toBeVisible()
  await expect(page.getByText('De Norte')).toHaveCount(0)
  soltar()
  await sondear(page, f)
  await expect(page.getByText('De Norte')).toHaveCount(0)
  // Quien lo entendió fue una persona: a otra sí le sale.
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page).toHaveURL('/entrar')
  await expect(page.getByText('De Norte')).toHaveCount(0)
  await identificarse(page, 'caja.norte')
  await expect(aviso(page)).toContainText('De Norte')
  await cerrar(page)
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page).toHaveURL('/entrar')
  await identificarse(page, 'super.norte')
  await expect(aviso(page)).toHaveCount(0)
})

test('AC-8: los sondeos llevan X-Sondeo; lo que hace la persona, no', async ({ page }) => {
  const otras: { ruta: string; sondeo: boolean }[] = []
  page.on('request', (r) => { const u = new URL(r.url()); if (/\/(solicitudes|pagos-en-linea)$/.test(u.pathname)) otras.push({ ruta: u.pathname.split('/').at(-1)!, sondeo: r.headers()['x-sondeo'] === '1' }) })
  const { f } = await entrar(page, 'super.norte', (x) => { x.publicar('Uno', 'a') })
  await expect(aviso(page)).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(f.pedidas.map((p) => p.sondeo)).toEqual(f.pedidas.map(() => false))
  expect(new Set(otras.map((o) => o.ruta))).toEqual(new Set(['solicitudes', 'pagos-en-linea']))
  expect(otras.some((o) => o.sondeo)).toBe(false)
  f.pedidas.length = otras.length = 0
  await sondear(page, f)
  await sondear(page, f)
  expect(f.pedidas.map((p) => [p.que, p.sondeo])).toEqual([['GET /mios', true], ['GET /mios', true]])
  expect(otras.filter((o) => o.ruta === 'solicitudes')).toHaveLength(2)
  expect(otras.filter((o) => o.ruta === 'pagos-en-linea')).toHaveLength(1)
  expect(otras.every((o) => o.sondeo)).toBe(true)
  await entendido(page).click()
  await expect.poll(() => enviados(f)).toEqual([expect.objectContaining({ sondeo: false })])
})

test('la sesión vencida que descubre un sondeo lleva a la entrada', async ({ page }) => {
  const { api } = await entrar(page)
  api.vencida = true
  await page.clock.fastForward(SONDEO + 100)
  await expect(page).toHaveURL('/entrar')
})

test.describe('administrador', () => {
  const crear = (f: AvisosFalsos) => f.pedidas.filter((p) => p.que === 'POST /')
  const llenar = async (page: Page, titulo: string) => {
    await page.getByLabel('Título').fill(titulo)
    await page.getByLabel('Texto').fill('Haz el corte antes.\nGracias.')
  }

  test('publica ahora desde Inicio, no le sale a él, y lo retira', async ({ page }) => {
    const { f } = await entrar(page, 'admin.demo')
    await page.goto('/inicio')
    const tarjeta = page.getByRole('region', { name: 'Avisos al equipo' })
    await expect(tarjeta).toContainText('No hay avisos publicados. El que publiques le sale a tu equipo en la pantalla que tenga abierta.')
    await tarjeta.getByRole('link', { name: 'Nuevo aviso' }).click()
    await expect(page.getByRole('navigation', { name: 'Principal' }).locator('[aria-current]')).toHaveText(['Inicio'])
    await llenar(page, 'Hoy cerramos a las 18:00')
    await expect(page.getByRole('region', { name: 'Así se verá' })).toContainText('Aviso de admin.demo')
    await page.getByRole('button', { name: 'Publicar ahora' }).click()
    await expect(page).toHaveURL('/avisos-equipo')
    await expect(page.getByText('Aviso publicado.')).toBeVisible()
    expect(crear(f).map((p) => p.cuerpo)).toEqual([{ titulo: 'Hoy cerramos a las 18:00', texto: 'Haz el corte antes.\nGracias.', roles: ['cajero', 'supervisor', 'administrador'], fin: '2026-12-29T23:59' }])
    expect(crear(f)[0]!.sondeo).toBe(false)
    const fila = page.getByRole('list', { name: 'Avisos' }).getByRole('listitem')
    await expect(fila).toContainText(['VigenteHoy cerramos a las 18:00'])
    await expect(fila).toContainText('Para: todosDesde 29 dic 2026, 17:20Hasta 29 dic 2026, 23:59')
    await sondear(page, f)
    await expect(aviso(page)).toHaveCount(0)
    await fila.getByRole('button', { name: /^Retirar/ }).click()
    await expect(page.getByRole('dialog')).toContainText('¿Retirar «Hoy cerramos a las 18:00»?')
    f.sinRed = /retirar/
    await page.getByRole('button', { name: 'Retirar aviso' }).click()
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('No se pudo conectar')
    f.sinRed = null
    await page.getByRole('button', { name: 'Retirar aviso' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(fila).toContainText('Retirado 29 dic 2026, 17:20')
    await expect(fila.getByRole('button')).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  })

  test('errores al lado de su campo, y el foco en el primero', async ({ page }) => {
    const { f } = await entrar(page, 'admin.demo')
    await page.goto('/avisos-equipo/nuevo')
    await page.getByRole('button', { name: 'Publicar ahora' }).click()
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(['Escribe el título.', 'Escribe el texto.'])
    await expect(page.getByLabel('Título')).toBeFocused()
    await llenar(page, '🙂'.repeat(70))
    await expect(page.getByLabel('Título')).toHaveValue('🙂'.repeat(60))
    await expect(page.getByText('60 de 60')).toBeVisible()
    await page.getByLabel('Termina: hora').fill('17:00')
    await page.getByRole('button', { name: 'Publicar ahora' }).click()
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(['La hora en que termina ya pasó.'])
    await expect(page.getByLabel('Termina: fecha')).toBeFocused()
    await page.getByLabel('En otra fecha').check()
    await page.getByLabel('Empieza: fecha').fill('2027-01-02')
    await page.getByLabel('Empieza: hora').fill('09:00')
    await expect(page.getByLabel('Termina: fecha')).toHaveValue('2027-01-02')
    await page.getByLabel('Termina: hora').fill('08:00')
    await page.getByRole('button', { name: 'Programar aviso' }).click()
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(['Termina antes de empezar. Cambia la fecha o la hora.'])
    expect(crear(f)).toHaveLength(1)
    await page.getByLabel('Termina: hora').fill('19:00')
    await page.getByRole('button', { name: 'Programar aviso' }).click()
    await expect(page.getByText('Aviso programado.')).toBeVisible()
    expect(crear(f).at(-1)!.cuerpo).toMatchObject({ inicio: '2027-01-02T09:00', fin: '2027-01-02T19:00' })
  })

  test('AC-10: reintentar no lo publica dos veces; corregirlo tras un fallo estrena llave; dos clics, un envío', async ({ page }) => {
    const { f } = await entrar(page, 'admin.demo')
    await page.goto('/avisos-equipo/nuevo')
    await llenar(page, 'Uno')
    f.pierdeRespuesta = /^POST \/$/
    const publicar = page.getByRole('button', { name: 'Publicar ahora' })
    await publicar.click()
    await expect(page.getByRole('main').getByRole('alert')).toContainText('No se pudo conectar')
    await expect(page.getByLabel('Título')).toHaveValue('Uno')
    f.pierdeRespuesta = null
    // Lo mismo, otra vez.
    await publicar.evaluate((b: HTMLButtonElement) => { b.click(); b.click() })
    await expect(page).toHaveURL('/avisos-equipo')
    expect(crear(f)).toHaveLength(2)
    expect(crear(f)[0]!.llave).toBe(crear(f)[1]!.llave)
    expect(f.avisos).toHaveLength(1)
    await page.goto('/avisos-equipo/nuevo')
    await llenar(page, 'Dos mal')
    f.sinRed = /^POST \/$/
    await publicar.click()
    await expect(page.getByRole('main').getByRole('alert')).toBeVisible()
    f.sinRed = null
    await page.getByLabel('Título').fill('Dos bien')
    await publicar.click()
    await expect(page).toHaveURL('/avisos-equipo')
    expect(crear(f)[2]!.llave).not.toBe(crear(f)[3]!.llave)
    expect(f.avisos.map((a) => a.titulo)).toEqual(['Uno', 'Dos bien'])
  })

  test('si se sale con el envío en camino, no lo regresa: le avisa, con un enlace', async ({ page }) => {
    const { f } = await entrar(page, 'admin.demo')
    let soltar = () => {}
    const espera = new Promise<void>((r) => { soltar = r })
    await page.route('**/api/v1/avisos-equipo', async (r) => { if (r.request().method() === 'POST') await espera; await r.fallback() })
    await page.goto('/avisos-equipo/nuevo')
    await llenar(page, 'Uno')
    await page.getByRole('button', { name: 'Publicar ahora' }).click()
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /^Caja/ }).click()
    // La dirección cambia antes de que se pinte la pantalla: hasta entonces «Nuevo aviso» sigue ahí.
    await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
    soltar()
    await expect(page.getByText('Aviso publicado.')).toBeVisible()
    await expect(page).toHaveURL('/')
    expect(f.avisos).toHaveLength(1)
    await page.getByRole('link', { name: 'Ver avisos' }).click()
    await expect(page).toHaveURL('/avisos-equipo')
  })

  for (const usuario of ['caja.norte', 'super.norte']) {
    test(`${usuario} no entra ni pide la lista`, async ({ page }) => {
      const { f } = await entrar(page, usuario)
      for (const ruta of ['/avisos-equipo', '/avisos-equipo/nuevo']) {
        await page.goto(ruta)
        await expect(page.getByRole('main')).toContainText('Avisos al equipo es del administrador')
      }
      expect(f.pedidas.every((p) => p.que === 'GET /mios')).toBe(true)
    })
  }
})

test('con teclado: se llega con Tab, «Entendido» y el foco regresa a donde estaba', async ({ page }) => {
  await entrar(page, 'caja.norte', (x) => { x.publicar('Uno', 'a') })
  await expect(aviso(page)).toBeVisible()
  await leer(page)
  // Es lo último de la página: se llega con Tab desde lo último de la pantalla.
  const ultimo = page.getByRole('main').locator('a, button').last()
  await ultimo.focus()
  await page.keyboard.press('Tab')
  await expect(entendido(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(aviso(page)).toHaveCount(0)
  await expect(ultimo).toBeFocused()
})

const LARGO = 'Cobra solo en efectivo o por transferencia. Si alguien ya pagó con tarjeta y no ve su pago, toma su nombre, la unidad y la hora, y avísale a tu supervisor. No le cobres otra vez aunque te lo pida: el cargo puede estar en camino. En cuanto quede la terminal, este aviso se quita.'
const sembrar = (f: AvisosFalsos) => {
  f.publicar('La terminal del banco está en revisión', 'Cobra solo en efectivo o por transferencia.', { roles: ['cajero'], inicio: '2026-12-18T17:00:00.000Z', fin: '2026-12-30T05:59:00.000Z', retiradoEn: '2026-12-18T18:40:00.000Z' })
  f.publicar('El 24 cerramos a las 14:00', 'El 25 no hay servicio.', { inicio: '2026-12-22T15:00:00.000Z', fin: '2026-12-24T20:00:00.000Z' })
  f.publicar('Empieza la promoción de anualidad', 'Un mes de regalo al pagar el año.', { roles: ['cajero', 'supervisor'], inicio: '2027-01-02T15:00:00.000Z', fin: '2027-01-16T05:59:00.000Z' })
  f.publicar('El 1 de enero no hay servicio', 'Díselo a quien venga a pagar. El 2 de enero abrimos a las 9:00.', { roles: ['cajero'], inicio: '2026-12-28T15:00:00.000Z', fin: '2027-01-02T05:59:00.000Z' })
  f.publicar('Hoy cerramos a las 18:00', LARGO, { inicio: '2026-12-29T23:20:00.000Z' })
}
for (const [width, height] of [[1366, 768], [768, 1024], [360, 740]] as const) {
  test.describe(`a ${width}`, () => {
    test.use({ viewport: { width, height }, ...(width < 1024 ? { hasTouch: true, isMobile: width < 600 } : {}) })
    async function revisar(page: Page, nombre: string) {
      const m = await page.evaluate(() => ({
        desborde: document.documentElement.scrollWidth > document.documentElement.clientWidth || document.querySelector('main')!.scrollWidth > document.querySelector('main')!.clientWidth,
        chicos: innerWidth >= 1024 ? [] : Array.from(document.querySelectorAll('main a, main button, [aria-label="Aviso al equipo"] button')).filter((e) => { const c = e.getBoundingClientRect(); return c.width < 43.5 || c.height < 43.5 }).map((e) => e.textContent),
      }))
      expect(m).toEqual({ desborde: false, chicos: [] })
      await quieto(page)
      const axe = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
      expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
      if (process.env.CAPTURAS_056) await page.screenshot({ path: `${process.env.CAPTURAS_056}/${nombre}-${width}.png` })
    }

    test('la ventana en Inicio y en la ficha: cabe, y no tapa la barra de acción', async ({ page }) => {
      await entrar(page, 'caja.norte', sembrar)
      await page.goto('/inicio')
      await expect(aviso(page)).toContainText('1 de 2')
      await expect(page.getByRole('region', { name: 'Avisos al equipo' })).toContainText('admin.demo · hasta 1 ene 2027, 23:59')
      await revisar(page, '09-aviso-en-inicio')
      await cerrar(page)
      await expect(aviso(page)).toContainText('2 de 2')
      if (width < 1024) {
        await leer(page)
        await aviso(page).getByRole('button', { name: 'Ver todo' }).click()
        await expect(aviso(page).getByRole('button')).toHaveText(['Entendido'])
        await expect(aviso(page).getByText(/este aviso se quita\.$/)).toBeVisible()
      }
      await revisar(page, '09b-aviso-largo')
      await page.goto('/titular/maria')
      await expect(aviso(page)).toBeVisible()
      const barra = page.locator('[data-barra-de-accion]')
      if (width < 1024) expect(await seTocan(aviso(page), barra)).toBe(false)
      await revisar(page, '09c-aviso-en-la-ficha')
    })

    test('durante un cobro', async ({ page }) => {
      await entrar(page, 'caja.norte', sembrar)
      await expect(aviso(page)).toBeVisible()
      await page.goto('/titular/maria/cobrar')
      await expect(page.getByRole('button', { name: /^Confirmar/ })).toBeVisible()
      await page.waitForLoadState('networkidle')
      if (width >= 1024) await expect(aviso(page)).toBeVisible()
      else await expect(aviso(page)).toHaveCount(0)
      if (process.env.CAPTURAS_056) await page.screenshot({ path: `${process.env.CAPTURAS_056}/08-aviso-durante-un-cobro-${width}.png` })
    })

    test('lista y captura', async ({ page }) => {
      await entrar(page, 'admin.demo', sembrar)
      await page.goto('/inicio')
      await expect(page.getByRole('region', { name: 'Avisos al equipo' })).toContainText('Para: cajeros · hasta 1 ene 2027, 23:59')
      await page.getByRole('region', { name: 'Avisos al equipo' }).scrollIntoViewIfNeeded()
      await revisar(page, '04-inicio-administrador')
      await page.goto('/avisos-equipo')
      await expect(page.getByRole('list', { name: 'Avisos' }).getByRole('listitem')).toHaveCount(5)
      await revisar(page, '13-avisos-lista')
      await page.goto('/avisos-equipo/nuevo')
      await page.getByLabel('Título').fill('Empieza la promoción de anualidad')
      await page.getByLabel('En otra fecha').check()
      await page.getByRole('button', { name: 'Programar aviso' }).click()
      await expect(page.getByRole('main').getByRole('alert')).toHaveText(['Escribe el texto.', 'Elige la fecha y la hora.'])
      await revisar(page, '12-nuevo-aviso-errores')
    })
  })
}

import { expect, test, type Page } from '@playwright/test'
import { abrirFicha, cambiarA, entrarComo, importarTitular } from './f1'
import { elegirMetodo } from '../metodo'

// Dos sesiones cobran al mismo titular contra la API real con F1 (hoy, 5 dic 2026). La segunda confirmaba oct–dic y la API le cobraba
// ene–mar: el total era el mismo. Con `desde`, responde 409 MES_YA_PAGADO.

const confirmar = (p: Page) => p.getByRole('button', { name: /^Confirmar/ })
const talon = (p: Page) => p.getByRole('region', { name: 'Vista previa del cobro' })

async function abrirCobro(p: Page, nombre: string) {
  await abrirFicha(p, nombre)
  await p.getByRole('button', { name: /^Cobrar/ }).first().click()
  await elegirMetodo(p)
  await expect(talon(p)).toContainText('oct–dic 2026 (3)')
  await expect(confirmar(p)).toBeEnabled()
}

test('la segunda caja no cobra meses que no vio', async ({ page, browser }) => {
  test.setTimeout(90_000)
  const { nombre, tags } = await importarTitular(page, ['2026-09'])
  await cambiarA(page, 'caja.norte')
  const contexto = await browser.newContext({ baseURL: test.info().project.use.baseURL })
  const otra = await contexto.newPage()
  await entrarComo(otra, 'super.norte')
  await abrirCobro(page, nombre)
  await abrirCobro(otra, nombre)
  await confirmar(otra).click()
  await expect(otra.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
  await contexto.close()

  const respuesta = page.waitForResponse((r) => r.url().endsWith('/api/v1/tickets') && r.request().method() === 'POST')
  await confirmar(page).click()
  const r = await respuesta
  // MES_YA_PAGADO hasta la spec 035; la API de la 036 responde MESES_CAMBIARON en la caja.
  expect(r.status()).toBe(409)
  expect(['MES_YA_PAGADO', 'MESES_CAMBIARON']).toContain(((await r.json()) as { codigo?: string }).codigo)
  await expect(page.getByRole('alert').filter({ hasText: /Otra caja ya cobró esos meses\.|Los meses por cobrar cambiaron\./ })).toBeVisible()
  await expect(page.getByRole('group', { name: `TAG ${tags[0]}`, exact: true })).toContainText('ene 2027')
  await expect(confirmar(page)).toBeDisabled()
})

test('si la respuesta se pierde, reintentar devuelve el mismo ticket', async ({ page }) => {
  test.setTimeout(90_000)
  const { nombre, tags } = await importarTitular(page, ['2026-09'])
  await cambiarA(page, 'caja.norte')
  await abrirCobro(page, nombre)
  let guardado: { id: string } | null = null
  await page.route('**/api/v1/tickets', async (r) => {
    if (r.request().method() !== 'POST' || guardado) return r.fallback()
    guardado = (await (await r.fetch()).json()) as { id: string }
    return r.abort('failed')
  })
  await confirmar(page).click()
  const reintentar = talon(page).getByRole('button', { name: /^Reintentar/ })
  await expect(reintentar).toBeEnabled()
  await page.context().setOffline(true)
  await page.waitForTimeout(300)
  await page.context().setOffline(false)
  await page.waitForTimeout(1_000)
  await expect(reintentar).toBeEnabled()
  await reintentar.click()
  await expect(page).toHaveURL(new RegExp(`/ticket/${guardado!.id}$`))
  await expect(page.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
  await abrirFicha(page, nombre)
  await expect(page.getByRole('table', { name: 'TAGs del titular' }).getByRole('row', { name: new RegExp(tags[0]!) })).toContainText('dic 2026')
})

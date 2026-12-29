import { expect, test, type Locator, type Page } from '@playwright/test'
import { abrirFicha, cambiarA, entrarComo, importarTitular, numeroTag, pasarDocumentos, sufijo } from './f1'
import { elegirMetodo } from '../metodo'

// El TAG nuevo de un escolar contra la API real con F1: por ciclo, por los tres caminos. El ciclo lo puede cambiar admin.spec.ts a la vez,
// así que se compara con el que leyó esta pantalla.

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const mes = (f: string) => `${MESES[Number(f.slice(5, 7)) - 1]} ${f.slice(0, 4)}`
const tarjeta = (page: Page, nombre: string) => page.getByRole('group', { name: nombre, exact: true })

/** Abre el cobro y devuelve el fin del ciclo que leyó. */
async function finDelCiclo(page: Page, abrir: () => Promise<void>): Promise<string> {
  const lectura = page.waitForResponse((r) => r.url().endsWith('/api/v1/ciclos/actual') && r.request().method() === 'GET')
  await abrir()
  return ((await (await lectura).json()) as { ciclo: { fin: string } }).ciclo.fin
}

/** Cobra lo que se ve: el total del ticket es el de la pantalla y cada TAG queda vigente hasta el fin del ciclo. */
async function cobrar(page: Page, nombre: string, fin: string, tags: string[], fechas: Locator[]) {
  for (const f of fechas) await expect(f).toHaveValue(fin)
  await elegirMetodo(page)
  const confirmar = page.getByRole('button', { name: /^Confirmar/ })
  await expect(confirmar).toBeEnabled()
  const enPantalla = (await page.getByRole('status', { name: /^Total \$/ }).textContent())!.trim()
  const respuesta = page.waitForResponse((r) => r.url().endsWith('/api/v1/tickets') && r.request().method() === 'POST')
  await confirmar.click()
  const ticket = (await (await respuesta).json()) as { totalCentavos: number; renglones: { tipo: string; numero: string | null; vigenteHasta: string | null }[] }
  await expect(page.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
  expect(`$${(ticket.totalCentavos / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`).toBe(enPantalla)
  expect(ticket.renglones.filter((r) => r.tipo === 'ciclo').map((r) => [r.numero, r.vigenteHasta]).sort()).toEqual(tags.map((t) => [t, fin]).sort())
  expect(ticket.renglones.some((r) => r.tipo === 'mensual')).toBe(false)
  await abrirFicha(page, nombre)
  for (const t of tags) await expect(page.getByRole('table', { name: 'TAGs del titular' }).getByRole('row', { name: new RegExp(t) })).toContainText(mes(fin))
}

test.describe('TAG nuevo de un escolar (API real)', () => {
  for (const relacion of ['Padre de familia', 'Personal escolar']) {
    test(`${relacion}: alta, ficha → Agregar TAG y Cobrar → Agregar TAG nuevo`, async ({ page }) => {
      test.setTimeout(120_000)
      await entrarComo(page, 'caja.norte')
      const nombre = `Escolar ${sufijo()}`
      const [uno, dos, tres] = [numeroTag('3'), numeroTag('4'), numeroTag('5')]

      // 1. Alta guiada.
      await page.getByRole('heading', { name: 'Caja', level: 1 }).click()
      await page.keyboard.press('Alt+KeyN')
      await page.getByRole('button', { name: 'Escolar', exact: true }).click()
      await page.getByLabel('Nombre', { exact: true }).fill(nombre)
      await page.getByLabel('Teléfono').fill('5555500314')
      await page.getByRole('group', { name: 'Relación con la escuela' }).getByRole('button', { name: relacion }).click()
      if (relacion === 'Personal escolar') await page.getByLabel('Escuela', { exact: true }).fill('Colegio Demo')
      else {
        await page.getByLabel('Alumno', { exact: true }).fill('Alumno Demo')
        await page.getByRole('combobox', { name: 'Nivel' }).click()
        await page.getByRole('option', { name: 'Primaria' }).click()
      }
      const siguiente = page.getByRole('button', { name: /^Siguiente/ })
      await siguiente.click()
      await expect(page.getByRole('button', { name: 'Agregar vehículo' })).toBeVisible()
      await siguiente.click()
      await page.getByRole('button', { name: 'Agregar TAG' }).click()
      await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(uno)
      await siguiente.click()
      await pasarDocumentos(page, false)
      let fin = await finDelCiclo(page, () => page.getByRole('button', { name: /^Cobrar el alta/ }).click())
      await cobrar(page, nombre, fin, [uno], [tarjeta(page, `TAG ${uno}`).getByLabel('Vigente hasta')])

      // 2. Ficha → Agregar TAG (al corriente).
      await page.getByRole('button', { name: 'Agregar TAG' }).click()
      await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(dos)
      fin = await finDelCiclo(page, () => page.getByRole('button', { name: /^Cobrar/ }).click())
      await cobrar(page, nombre, fin, [dos], [tarjeta(page, `TAG ${dos}`).getByLabel('Vigente hasta')])

      // 3. Cobrar → Agregar TAG nuevo: los que ya están al corriente se quitan del ticket.
      fin = await finDelCiclo(page, () => page.getByRole('button', { name: /^Cobrar/ }).first().click())
      for (const t of [uno, dos]) await page.getByRole('button', { name: `Quitar el TAG ${t} del ticket` }).click()
      await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
      await page.getByLabel('Número del TAG nuevo (8 dígitos)').fill(tres)
      await cobrar(page, nombre, fin, [tres], [tarjeta(page, 'TAG nuevo 1').getByLabel('Vigente hasta')])
    })
  }

  test('con un TAG vencido, Agregar TAG trae los dos y se pagan en el mismo ticket', async ({ page }) => {
    test.setTimeout(120_000)
    const { nombre, tags: [vencido] } = await importarTitular(page, ['2026-07'], 'escolar')
    await cambiarA(page, 'caja.norte')
    await abrirFicha(page, nombre)
    await page.getByRole('button', { name: 'Agregar TAG' }).click()
    const nuevo = numeroTag('3')
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(nuevo)
    const fin = await finDelCiclo(page, () => page.getByRole('button', { name: /^Cobrar/ }).click())
    await cobrar(page, nombre, fin, [vencido!, nuevo], [vencido!, nuevo].map((t) => tarjeta(page, `TAG ${t}`).getByLabel('Vigente hasta')))
  })
})

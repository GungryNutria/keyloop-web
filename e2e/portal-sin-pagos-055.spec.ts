import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { quieto } from './quieto'
import { CELULARES, CONTRASENA_R, ResidenteFalso } from './residente-falsa'

// Spec 055: el portal abre en producción con los pagos en línea apagados (`privada.pagosEnLinea: false`), y mientras tanto con todo el portal apagado
// (la API contesta 404 a `/residente/*`). Con la API simulada y datos inventados. Con CAPTURAS_055=<carpeta> guarda las capturas.

const MEDIDAS = [['360', { width: 360, height: 740 }], ['1366', { width: 1366, height: 768 }]] as const

async function revisar(page: Page, nombre: string) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  await quieto(page)
  expect((await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  if (process.env.CAPTURAS_055) await page.screenshot({ path: `${process.env.CAPTURAS_055}/${nombre}.png`, fullPage: true, animations: 'disabled' })
}

for (const [px, viewport] of MEDIDAS) {
  test.describe(`a ${px} px`, () => {
    test.use({ viewport })

    test('con los pagos apagados: lo que debe y que pague en la caja; Pagar escrito a mano no cobra', async ({ page }) => {
      const api = new ResidenteFalso()
      api.aPagar = [422, 'PAGO_EN_LINEA_NO_DISPONIBLE', 'El pago en línea no está disponible. Puedes pagar en la caja.']
      await api.instalar(page)
      await page.goto('/residente/entrar')
      await page.getByLabel('Celular').fill(CELULARES.ana)
      await page.getByRole('button', { name: 'Continuar' }).click()
      await page.getByLabel('Contraseña', { exact: true }).fill(CONTRASENA_R)
      await page.getByRole('button', { name: 'Entrar', exact: true }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()

      const debes = page.getByRole('region', { name: 'Lo que debes' })
      await expect(debes).toContainText('Para pagar, acércate a la caja.')
      await expect(page.getByRole('link', { name: /pagar/i })).toHaveCount(0)
      await expect(page.locator('main')).not.toContainText(/SPEI|en línea|muy pronto/i)
      // Con la privada apagada ni se pregunta cuánto se pagaría.
      expect(api.selecciones).toEqual([])
      await revisar(page, `inicio-sin-pagos-${px}`)

      await page.goto('/residente/pagar')
      await expect(page.getByText('El pago en línea no está disponible.')).toBeVisible()
      await expect(page.getByRole('button', { name: /^Generar referencia/ })).toHaveCount(0)
      expect(api.cuerposDePago).toEqual([])
      await revisar(page, `pagar-escrito-a-mano-${px}`)
    })

    test('con el portal apagado: nadie entra, y se dice', async ({ page }) => {
      await page.route('**/api/v1/residente/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' }) }))
      await page.goto('/residente/entrar')
      await page.getByLabel('Celular').fill(CELULARES.ana)
      await page.getByRole('button', { name: 'Continuar' }).click()
      await expect(page.getByRole('alert').first()).toBeVisible()
      await expect(page.getByLabel('Contraseña', { exact: true })).toHaveCount(0)
      await revisar(page, `portal-apagado-${px}`)
    })
  })
}

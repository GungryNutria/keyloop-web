import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { CELULARES, PAGO_ID, ResidenteFalso } from './residente-falsa'

// Specs 025 y 031 juntas: el residente crea su cuenta sin código aceptando los términos y condiciones, y paga por SPEI hasta ver el pago
// aplicado, sin recargar. API simulada (contrato de keyloop-api #104 + #118). Solo local. Con CAPTURAS=<carpeta> guarda cada paso.

const MEDIDAS = [
  ['360', { width: 360, height: 740 }],
  ['1366', { width: 1366, height: 768 }],
] as const

async function paso(page: Page, nombre: string, { axe = true } = {}) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  if (axe) {
    await page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished)))
    const r = await new AxeBuilder({ page }).analyze()
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([])
  }
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png`, fullPage: true, animations: 'disabled' })
}

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true })

for (const [px, viewport] of MEDIDAS) {
  test.describe(`del registro sin código al pago aplicado, a ${px} px`, () => {
    test.use({ viewport })
    let api: ResidenteFalso
    test.beforeEach(async ({ page }) => {
      api = new ResidenteFalso()
      api.modo = 'ninguno'
      api.pagosEnLinea = true
      await api.instalar(page)
      await page.goto('/residente/entrar')
      await page.getByLabel('Celular').fill(CELULARES.nuevo)
      await page.getByRole('button', { name: 'Continuar' }).click()
      await page.getByLabel('Contraseña', { exact: true }).fill('Nueva-clave-9')
      await page.getByLabel('Repite la contraseña', { exact: true }).fill('Nueva-clave-9')
      await page.getByRole('checkbox', { name: /^He leído y acepto el aviso de privacidad/ }).check()
    })

    test('registro con términos, Pagar, referencia, aplicado y Mis tickets', async ({ page }) => {
      test.setTimeout(90_000)
      const crear = page.getByRole('button', { name: 'Crear contraseña y entrar' })
      await expect(crear).toBeDisabled()
      await paso(page, `r1-registro-falta-terminos-${px}`)
      await page.getByRole('checkbox', { name: /^Acepto los términos y condiciones/ }).check()
      await expect(crear).toBeEnabled()
      await paso(page, `r2-registro-listo-${px}`)
      await crear.click()

      // Los términos ya van en el alta: entra directo, sin la pantalla de volver a aceptar.
      await expect(h1(page, 'Hola, Ana')).toBeVisible()
      expect(api.llamadas.find((l) => l.ruta === '/acceso/crear')?.cuerpo).toMatchObject({ terminos: api.terminosCondiciones })
      expect(api.llamadas.some((l) => l.metodo === 'POST' && l.ruta === '/terminos')).toBe(false)
      const pagar = page.getByRole('region', { name: 'Lo que debes' }).getByRole('link', { name: 'Pagar en línea', exact: true })
      await expect(pagar).toBeVisible()
      await expect(page.getByRole('list', { name: 'Tus TAGs' })).toBeVisible()
      await paso(page, `r3-inicio-${px}`)
      await pagar.click()

      const resumen = page.getByRole('region', { name: 'Resumen y pago' })
      await expect(resumen).toContainText('Cargo por servicio en línea')
      await expect(resumen).toContainText('Total a transferir$1,206.00')
      await resumen.getByRole('checkbox', { name: /^Acepto los términos y condiciones/ }).check()
      await paso(page, `r4-pagar-${px}`)
      await resumen.getByRole('button', { name: 'Generar referencia de pago' }).click()

      await expect(page).toHaveURL(new RegExp(`/residente/pagos/${PAGO_ID}$`))
      await expect(h1(page, 'Transfiere $1,206.00')).toBeVisible()
      await expect(page.getByRole('region', { name: 'Datos para tu transferencia' })).toContainText('Vence el')
      await paso(page, `r5-referencia-${px}`)

      // La transferencia llega: la pantalla lo nota sola en su siguiente consulta.
      api.estadosDelPago = ['aplicado']
      api.enCurso = false
      await expect(h1(page, 'Pago aplicado')).toBeVisible({ timeout: 45_000 })
      await expect(page.locator('dl')).toContainText('Total pagado$1,206.00')
      await expect(page.getByRole('button', { name: /ticket/i })).toBeVisible()
      await paso(page, `r6-aplicado-${px}`)

      await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Tickets' }).click()
      await expect(page.getByText('En línea · SPEI').first()).toBeVisible()
      // Sin axe: «PDF» no está en el nombre accesible del botón (`label-content-name-mismatch`), anterior a estas specs.
      await paso(page, `r7-tickets-${px}`, { axe: false })
      expect(api.cuerposDeMas).toEqual([])
    })

    test('409 TERMINOS_DESACTUALIZADOS al crear la cuenta: lo dice, ofrece recargar y no entra', async ({ page }) => {
      api.terminosCondiciones = { version: '2027-02-01', sha256: 'f'.repeat(64) }
      await page.getByRole('checkbox', { name: /^Acepto los términos y condiciones/ }).check()
      await page.getByRole('button', { name: 'Crear contraseña y entrar' }).click()
      await expect(page.getByText('Actualizamos los términos y condiciones. Recarga la página.')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Recargar' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Crear contraseña y entrar' })).toHaveCount(0)
      expect(api.conContrasena.has(CELULARES.nuevo)).toBe(false)
      await paso(page, `r8-terminos-desactualizados-${px}`)
    })
  })
}

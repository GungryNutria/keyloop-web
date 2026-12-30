import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { CELULARES, CODIGO, CONTRASENA_R, ResidenteFalso } from './residente-falsa'
import { quieto } from './quieto'

// Spec 025 (T-5 en la API, T-8 en la web; diseño 025, frames 15 y 16): los términos y condiciones en el portal. La casilla obligatoria al
// crear la contraseña, la página pública (mismo sha256 que keyloop-api) y la compuerta 409 ACEPTAR_TERMINOS con la
// pantalla combinada (aviso + T&C, dos POST). Contrato de keyloop-api #104. Solo local. Con CAPTURAS=<carpeta> guarda las capturas.

const MEDIDAS = [
  ['360', { width: 360, height: 740 }],
  ['1366', { width: 1366, height: 768 }],
] as const

const AVISO = /^He leído y acepto el aviso de privacidad/
const TERMINOS = /^Acepto los términos y condiciones/

async function sinViolaciones(page: Page) {
  await quieto(page)
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations, JSON.stringify(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`))).toEqual([])
}

async function revisar(page: Page, captura?: string) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  if (captura && process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${captura}.png`, fullPage: true, animations: 'disabled' })
}

async function entrar(page: Page, celular: string) {
  await page.goto('/residente/entrar')
  await page.getByLabel('Celular').fill(celular)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Contraseña', { exact: true }).fill(CONTRASENA_R)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}

for (const [nombre, viewport] of MEDIDAS) {
  test.describe(`términos y condiciones a ${nombre} px`, () => {
    test.use({ viewport })

    test('registro (frame 15): la casilla de T&C es obligatoria, junto al aviso, y manda `terminos {version, sha256}`', async ({ page }) => {
      const api = new ResidenteFalso()
      await api.instalar(page)
      await page.goto('/residente/entrar')
      await page.getByLabel('Celular').fill(CELULARES.nuevo)
      await page.getByRole('button', { name: 'Continuar' }).click()
      await page.getByLabel('Código de 6 dígitos').fill(CODIGO)
      await page.getByLabel('Contraseña', { exact: true }).fill('Nueva-clave-9')
      const crear = page.getByRole('button', { name: 'Crear contraseña y entrar' })
      const terminos = page.getByRole('checkbox', { name: TERMINOS })
      await expect(terminos).not.toBeChecked()
      const liga = page.getByRole('link', { name: /^términos y condiciones/ })
      await expect(liga).toHaveAttribute('href', '/residente/terminos')
      await expect(liga).toHaveAttribute('target', '_blank')
      await page.getByRole('checkbox', { name: AVISO }).check()
      // Frame 15: el aviso marcado y los T&C no; el botón sigue deshabilitado, sin texto de error.
      await expect(crear).toBeDisabled()
      await expect(page.getByRole('alert')).toHaveCount(0)
      await revisar(page, `15-registro-${nombre}`)
      await terminos.check()
      await expect(crear).toBeEnabled()
      await revisar(page, `15-registro-listo-${nombre}`)
      await sinViolaciones(page)
      await crear.click()
      await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
      expect(api.llamadas.find((l) => l.ruta === '/acceso/contrasena')?.cuerpo).toMatchObject({
        terminos: { version: '2026-12-29', sha256: '4a77726db7ca5e47bece4befcba7f955d1aa217676452b31e6ca716c3e603b3c' },
      })
    })

    test('compuerta (frame 16): sin aviso ni T&C, una pantalla con los dos; dos POST y a Inicio', async ({ page }) => {
      const api = new ResidenteFalso()
      api.avisoAceptado.clear()
      api.terminosAceptados.clear()
      await api.instalar(page)
      await entrar(page, CELULARES.ana)
      await expect(page).toHaveURL(/\/residente\/aviso-privacidad\/aceptar$/)
      await expect(page.getByRole('heading', { level: 1, name: 'Actualizamos nuestros documentos' })).toBeVisible()
      await expect(page.getByRole('heading', { level: 2, name: 'Aviso de privacidad' })).toBeVisible()
      await expect(page.getByRole('heading', { level: 2, name: 'Términos y condiciones' })).toBeVisible()
      await expect(page.getByText('antes 2026-12-21', { exact: false })).toBeVisible()
      await expect(page.getByText('Qué cambió', { exact: true })).toHaveCount(1)
      await expect(page.getByText('Cargo por servicio en línea de $6.00 por transferencia. En la caja no se cobra.', { exact: true })).toBeVisible()
      await expect(page.getByText('Si un pago no se puede aplicar, te lo devolvemos completo en un máximo de 10 días hábiles.', { exact: true })).toBeVisible()
      await expect(page.getByText('Borrador', { exact: true })).toHaveCount(0)
      const continuar = page.getByRole('button', { name: 'Continuar' })
      await page.getByRole('checkbox', { name: AVISO }).check()
      await expect(continuar).toBeDisabled()
      await page.getByRole('checkbox', { name: TERMINOS }).check()
      await revisar(page, `16-reaceptar-${nombre}`)
      await sinViolaciones(page)
      await continuar.click()
      await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
      expect(api.llamadas.filter((l) => l.metodo === 'POST' && ['/aviso-privacidad', '/terminos'].includes(l.ruta)).map((l) => [l.ruta, l.cuerpo])).toEqual([
        ['/aviso-privacidad', api.avisoVigente],
        ['/terminos', api.terminosCondiciones],
      ])
    })
  })
}

test('compuerta: un 409 ACEPTAR_TERMINOS a media sesión lleva a la pantalla, solo con los T&C', async ({ page }) => {
  const api = new ResidenteFalso()
  await api.instalar(page)
  await entrar(page, CELULARES.ana)
  await expect(page.getByRole('list', { name: 'Tus TAGs' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Lo que debes' })).toBeVisible()
  api.terminosAceptados.clear() // la API publicó otra versión
  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Tickets' }).click()
  await expect(page).toHaveURL(/\/aviso-privacidad\/aceptar$/)
  await expect(page.getByRole('checkbox', { name: TERMINOS })).not.toBeChecked()
  await expect(page.getByRole('checkbox', { name: AVISO })).toHaveCount(0)
  await page.getByRole('checkbox', { name: TERMINOS }).check()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Hola, Ana|Tickets/ })).toBeVisible()
  expect(api.llamadas.filter((l) => l.metodo === 'POST' && l.ruta === '/aviso-privacidad')).toHaveLength(0)
})

test('compuerta: TERMINOS_DESACTUALIZADOS (la API ya pide otra versión) avisa y ofrece recargar, sin casilla', async ({ page }) => {
  const api = new ResidenteFalso()
  api.terminosAceptados.clear()
  api.terminosCondiciones = { version: '2027-02-01', sha256: 'f'.repeat(64) }
  await api.instalar(page)
  await entrar(page, CELULARES.ana)
  await expect(page).toHaveURL(/\/aviso-privacidad\/aceptar$/)
  await expect(page.getByText('Actualizamos nuestros documentos otra vez. Recarga la página.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Recargar' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: TERMINOS })).toHaveCount(0)
})

for (const [nombre, viewport] of MEDIDAS) {
  test(`página pública de los T&C a ${nombre} px: el texto definitivo de la versión vigente, sin «Borrador», sesión ni API`, async ({ page }) => {
    await page.setViewportSize(viewport)
    const api: string[] = []
    page.on('request', (r) => { if (new URL(r.url()).pathname.startsWith('/api')) api.push(r.url()) })
    await page.goto('/residente/terminos')
    await expect(page.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible()
    await expect(page.getByText('Versión vigente: 2026-12-29 · publicada el 29 dic 2026')).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'TÉRMINOS Y CONDICIONES DEL PORTAL Y LA APP' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 3 })).toHaveCount(14)
    await expect(page.getByText('Borrador', { exact: true })).toHaveCount(0)
    await expect(page.getByText('PROVISIONAL', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Términos y condiciones' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Aviso de privacidad' })).toBeVisible()
    await revisar(page, `terminos-publico-${nombre}`)
    await sinViolaciones(page)
    expect(api).toEqual([])
    // La ruta vieja de reembolsos ya no existe.
    await page.goto('/residente/reembolsos')
    await expect(page.getByRole('heading', { level: 1, name: /reembolsos/i })).toHaveCount(0)
  })
}

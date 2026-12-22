import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { CELULARES, CODIGO, CONTRASENA_R, ResidenteFalso } from './residente-falsa'

// Spec 023 (T-3): aviso de privacidad en el portal del residente, con la API simulada (contrato keyloop-api PR #87). Maquetas en
// docs/diseno/023/. Solo local (el e2e no corre en Actions). Con CAPTURAS_023=<carpeta> guarda las capturas con los nombres de las maquetas.

const MEDIDAS = [
  ['360', { width: 360, height: 740 }],
  ['1366', { width: 1366, height: 768 }],
] as const

const AVISO = /^He leído y acepto el aviso de privacidad/

async function sinViolaciones(page: Page) {
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations, JSON.stringify(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`))).toEqual([])
}

async function sinScrollHorizontal(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
}

async function captura(page: Page, nombre: string, completa = false) {
  const carpeta = process.env.CAPTURAS_023
  // `animations: 'disabled'` termina las transiciones de MUI: sin eso, un botón recién habilitado sale gris en la captura.
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: completa, animations: 'disabled' })
}

async function hastaCrearContrasena(page: Page) {
  await page.goto('/residente/entrar')
  await page.getByLabel('Celular').fill(CELULARES.nuevo)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Código de 6 dígitos').fill(CODIGO)
  await expect(page.getByRole('heading', { level: 1, name: 'Crea tu contraseña' })).toBeVisible()
}

async function entrar(page: Page, celular: string) {
  await page.goto('/residente/entrar')
  await page.getByLabel('Celular').fill(celular)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Contraseña', { exact: true }).fill(CONTRASENA_R)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}

for (const [nombre, viewport] of MEDIDAS) {
  test.describe(`aviso de privacidad a ${nombre} px`, () => {
    test.use({ viewport })

    test('AC-13: la página pública muestra la versión vigente, sin «Borrador» (T-4: texto definitivo) y sin llamar a la API', async ({ page }) => {
      const api: string[] = []
      page.on('request', (r) => { if (new URL(r.url()).pathname.startsWith('/api')) api.push(r.url()) })
      await page.goto('/residente/aviso-privacidad')
      await expect(page.getByRole('heading', { level: 1, name: 'Aviso de privacidad' })).toBeVisible()
      await expect(page.getByText('Versión vigente: 2026-12-20 · publicada el 20 dic 2026')).toBeVisible()
      await expect(page.getByRole('heading', { level: 2, name: 'AVISO DE PRIVACIDAD INTEGRAL' })).toBeVisible()
      await expect(page.getByText('Borrador', { exact: true })).toHaveCount(0)
      await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Aviso de privacidad' })).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('link', { name: /^Entrar/ })).toHaveAttribute('href', '/residente')
      await sinScrollHorizontal(page)
      await sinViolaciones(page)
      await captura(page, `03-aviso-publico-${nombre}`, true)
      expect(api).toEqual([])
    })

    test('AC-14 y AC-15: casillas al activar; la del aviso es obligatoria y su liga abre en otra pestaña', async ({ page }) => {
      const api = new ResidenteFalso()
      await api.instalar(page)
      await hastaCrearContrasena(page)
      await page.getByLabel('Contraseña', { exact: true }).fill('Nueva-clave-9')
      const crear = page.getByRole('button', { name: 'Crear contraseña y entrar' })
      const aviso = page.getByRole('checkbox', { name: AVISO })
      const whatsapp = page.getByRole('checkbox', { name: 'Acepto recibir notificaciones vía WhatsApp' })
      await expect(aviso).not.toBeChecked()
      await expect(whatsapp).not.toBeChecked()
      await expect(crear).toBeDisabled()
      const liga = page.getByRole('link', { name: 'aviso de privacidad (se abre en otra pestaña)' })
      await expect(liga).toHaveAttribute('target', '_blank')
      await expect(liga).toHaveAttribute('rel', /noopener/)
      await expect(liga).toHaveAttribute('href', '/residente/aviso-privacidad')
      await expect(aviso).toHaveAttribute('aria-describedby', 'ayuda-aviso')
      await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Aviso de privacidad' })).toBeVisible()
      await sinScrollHorizontal(page)
      await sinViolaciones(page)
      await captura(page, `01-crear-contrasena-casillas-${nombre}`, true)

      // Tocar la liga abre otra pestaña y no marca la casilla.
      const [pestana] = await Promise.all([page.context().waitForEvent('page'), liga.click()])
      await pestana.close()
      await expect(aviso).not.toBeChecked()

      await aviso.check()
      // Spec 025 (T-5): los términos y condiciones también son obligatorios.
      await expect(crear).toBeDisabled()
      await page.getByRole('checkbox', { name: /^Acepto los términos y condiciones/ }).check()
      await expect(crear).toBeEnabled()
      await captura(page, `02-crear-contrasena-lista-${nombre}`, true)
      await crear.click()
      await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
      expect(api.llamadas.find((l) => l.ruta === '/acceso/contrasena')?.cuerpo).toEqual({
        celular: CELULARES.nuevo, proposito: 'activar', verificacion: 'verif-demo', contrasena: 'Nueva-clave-9', avisoPrivacidad: api.avisoVigente,
        terminos: api.terminosCondiciones,
      })
      // Pie del portal con sesión (maqueta 06).
      await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Aviso de privacidad' })).toHaveAttribute('href', '/residente/aviso-privacidad')
      await sinScrollHorizontal(page)
      await captura(page, `06-pie-portal-${nombre}`, true)
    })

    test('AC-14: el pie de Entrar lleva al aviso en la misma pestaña', async ({ page }) => {
      await new ResidenteFalso().instalar(page)
      await page.goto('/residente/entrar')
      const liga = page.getByRole('contentinfo').getByRole('link', { name: 'Aviso de privacidad' })
      await expect(liga).toBeVisible()
      await expect(liga).not.toHaveAttribute('target', /.+/)
      await captura(page, `05-pie-entrada-${nombre}`, true)
      await liga.click()
      await expect(page).toHaveURL(/\/residente\/aviso-privacidad$/)
    })

    test('AC-20: 409 AVISO_DESACTUALIZADO al activar muestra el aviso y «Recargar» en lugar del botón', async ({ page }) => {
      const api = new ResidenteFalso()
      api.avisoVigente = { version: '2027-01-15', sha256: 'f'.repeat(64) }
      await api.instalar(page)
      await hastaCrearContrasena(page)
      await page.getByLabel('Contraseña', { exact: true }).fill('Nueva-clave-9')
      await page.getByRole('checkbox', { name: AVISO }).check()
      await page.getByRole('checkbox', { name: /^Acepto los términos y condiciones/ }).check()
      await page.getByRole('button', { name: 'Crear contraseña y entrar' }).click()
      await expect(page.getByRole('status')).toContainText('Actualizamos el aviso de privacidad. Recarga la página.')
      await expect(page.getByRole('button', { name: 'Crear contraseña y entrar' })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Recargar' })).toBeVisible()
      await sinViolaciones(page)
      await captura(page, `07-aviso-desactualizado-${nombre}`, true)
      await page.getByRole('button', { name: 'Recargar' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Entrar' })).toBeVisible()
    })

    test('AC-16: sin aceptar, entrar lleva a la re-aceptación; al aceptar va a Inicio', async ({ page }) => {
      const api = new ResidenteFalso()
      api.avisoAceptado.clear()
      await api.instalar(page)
      await entrar(page, CELULARES.ana)
      await expect(page).toHaveURL(/\/residente\/aviso-privacidad\/aceptar$/)
      await expect(page.getByRole('heading', { level: 1, name: 'Aviso de privacidad' })).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0)
      await expect(page.getByRole('contentinfo')).toHaveCount(0)
      const continuar = page.getByRole('button', { name: 'Continuar' })
      await expect(continuar).toBeDisabled()
      await expect(page.getByRole('button', { name: 'Salir' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Eliminar mi cuenta' })).toBeVisible()
      await sinScrollHorizontal(page)
      await sinViolaciones(page)
      await captura(page, `04-reaceptar-${nombre}`)
      // Otra ruta del portal también lleva aquí.
      await page.goto('/residente/tickets')
      await expect(page).toHaveURL(/\/residente\/aviso-privacidad\/aceptar$/)
      await page.getByRole('checkbox', { name: 'He leído y acepto el aviso de privacidad' }).check()
      await continuar.click()
      await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
      expect(api.llamadas.find((l) => l.ruta === '/aviso-privacidad')?.cuerpo).toEqual(api.avisoVigente)
    })
  })
}

test('AC-16: con dos fichas, al aceptar va a Elegir', async ({ page }) => {
  const api = new ResidenteFalso()
  api.avisoAceptado.clear()
  await api.instalar(page)
  await entrar(page, CELULARES.dos)
  await expect(page).toHaveURL(/\/aviso-privacidad\/aceptar$/)
  await page.getByRole('checkbox', { name: 'He leído y acepto el aviso de privacidad' }).check()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Elige qué ver' })).toBeVisible()
})

test('AC-16: un 409 ACEPTAR_AVISO a media sesión lleva a la re-aceptación', async ({ page }) => {
  const api = new ResidenteFalso()
  await api.instalar(page)
  await entrar(page, CELULARES.ana)
  await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
  // El saludo sale de /yo antes que /inicio y /adeudo respondan: si alguna sigue en vuelo, recibe el 409 antes del clic y el
  // menú se desmonta. Se espera a que Inicio termine para que el 409 lo provoque la navegación a Tickets.
  await expect(page.getByRole('list', { name: 'Tus TAGs' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Lo que debes' })).toBeVisible()
  api.avisoAceptado.clear() // la API publicó una versión nueva
  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Tickets' }).click()
  await expect(page).toHaveURL(/\/aviso-privacidad\/aceptar$/)
  await expect(page.getByRole('checkbox', { name: 'He leído y acepto el aviso de privacidad' })).not.toBeChecked()
})

test('re-aceptación con otra versión en la API: el aviso de recargar, sin casilla ni Continuar', async ({ page }) => {
  const api = new ResidenteFalso()
  api.avisoAceptado.clear()
  api.avisoVigente = { version: '2027-01-15', sha256: 'f'.repeat(64) }
  await api.instalar(page)
  await entrar(page, CELULARES.ana)
  await expect(page.getByRole('status')).toContainText('Actualizamos el aviso de privacidad. Recarga la página.')
  await expect(page.getByRole('button', { name: 'Continuar' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Recargar' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Salir' })).toBeVisible()
})

test('re-aceptación: «Eliminar mi cuenta» usa el diálogo de Perfil sin aceptar el aviso (B-6)', async ({ page }) => {
  const api = new ResidenteFalso()
  api.avisoAceptado.clear()
  await api.instalar(page)
  await entrar(page, CELULARES.ana)
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Eliminar mi cuenta' })
  await dialogo.getByLabel('Para confirmar, escribe tu contraseña').fill(CONTRASENA_R)
  await dialogo.getByRole('button', { name: 'Eliminar cuenta' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Entrar' })).toBeVisible()
  expect(api.llamadas.some((l) => l.ruta === '/aviso-privacidad')).toBe(false)
  expect(api.conContrasena.has(CELULARES.ana)).toBe(false)
})

test('re-aceptación: «Salir» cierra la sesión', async ({ page }) => {
  const api = new ResidenteFalso()
  api.avisoAceptado.clear()
  await api.instalar(page)
  await entrar(page, CELULARES.ana)
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Entrar' })).toBeVisible()
  expect(api.sesion).toBeNull()
})

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// E2E del shell (T-23) contra una API simulada con la forma del contrato de T-5.

async function arrancar(page: Page) {
  const api = new ApiFalsa()
  await api.instalar(page)
  return api
}

async function entrarComo(page: Page, usuario: string) {
  await page.goto('/')
  await expect(page).toHaveURL(/\/entrar$/)
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
}

async function elegirConEnter(page: Page) {
  await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
  await page.keyboard.press('Enter')
}

const riel = (page: Page) => page.getByRole('navigation', { name: 'Principal' })

async function sinViolacionesGraves(page: Page) {
  // Como responsivo.spec: sin transiciones a medias (menús y diálogos entran con un fundido y axe mide el color de ese instante).
  await page.waitForTimeout(450)
  const r = await new AxeBuilder({ page }).analyze()
  const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(graves, JSON.stringify(graves.map((v) => ({ id: v.id, nodos: v.nodes.map((n) => n.target) })))).toEqual([])
}

test.describe('Entrar y privada activa', () => {
  test('AC-6 (web): el título del navegador y Entrar dicen InnovAccess, sin Keyloop', async ({ page }) => {
    await arrancar(page)
    await page.goto('/')
    await expect(page).toHaveURL(/\/entrar$/)
    await expect(page).toHaveTitle('InnovAccess')
    await expect(page.getByRole('img', { name: 'InnovAccess' })).toBeVisible()
    await expect(page.locator('body')).not.toContainText(/keyloop/i)
  })

  test('AC-UX-69: caja.norte entra directo a la búsqueda de Demo Norte, con el foco y sin selector', async ({ page }) => {
    await arrancar(page)
    await entrarComo(page, 'caja.norte')
    await expect(page).toHaveURL('/')
    await expect(page.getByLabel('Buscar', { exact: true })).toBeFocused()
    await expect(riel(page)).toContainText('Privada activa')
    await expect(riel(page)).toContainText('Demo Norte')
    await expect(page.getByRole('button', { name: /Cambiar de privada/ })).toHaveCount(0)
  })

  test('AC-UX-69: caja.ambas ve Elegir privada y entra con Enter (2 interacciones o menos)', async ({ page }) => {
    const api = await arrancar(page)
    await entrarComo(page, 'caja.ambas') // interacción 1: Enter envía el formulario
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
    await expect(page.getByRole('radio')).toHaveCount(2)
    await expect(page.getByRole('radio', { name: /Demo Norte/ })).toBeChecked()
    await sinViolacionesGraves(page)
    await page.keyboard.press('Enter') // interacción 2
    await expect(page).toHaveURL('/')
    await expect(riel(page)).toContainText('Demo Norte')
    expect(api.cambios).toEqual(['Demo Norte'])
  })

  test('FX-27: la última privada que usó viene preseleccionada, y flechas y número eligen', async ({ page }) => {
    await arrancar(page)
    await entrarComo(page, 'caja.ambas')
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
    await page.keyboard.press('2')
    await expect(page.getByRole('radio', { name: /Demo Sur/ })).toBeChecked()
    await page.keyboard.press('Enter')
    await expect(riel(page)).toContainText('Demo Sur')
    // Sale y vuelve a entrar: Demo Sur viene preseleccionada.
    await riel(page).getByRole('button', { name: 'Salir' }).click()
    await expect(page).toHaveURL(/\/entrar$/)
    await page.getByLabel('Usuario').fill('caja.ambas')
    await page.getByLabel('Contraseña').fill(CONTRASENA)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('radio', { name: /Demo Sur/ })).toBeChecked()
  })

  test('FX-27: Esc en Elegir privada regresa a Entrar', async ({ page }) => {
    await arrancar(page)
    await entrarComo(page, 'caja.ambas')
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible() // el teclado vale cuando la pantalla ya montó
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL(/\/entrar$/)
  })

  test('FX-27: usuario sin privadas no entra a la caja', async ({ page }) => {
    await arrancar(page)
    await entrarComo(page, 'caja.vacia')
    await expect(page.getByRole('heading', { name: 'No tienes privadas asignadas' })).toBeVisible()
    await expect(page.getByText('Pídeselo al administrador.')).toBeVisible()
    await expect(page.getByLabel('Buscar', { exact: true })).toHaveCount(0)
    await sinViolacionesGraves(page)
  })

  test('Entrar: usuario o contraseña incorrectos muestran el mensaje de la API y no entran', async ({ page }) => {
    await arrancar(page)
    await page.goto('/entrar')
    await page.getByLabel('Usuario').fill('caja.norte')
    await page.getByLabel('Contraseña').fill('mala')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alert')).toHaveText('Usuario o contraseña incorrectos.')
    await expect(page).toHaveURL(/\/entrar$/)
    await sinViolacionesGraves(page)
  })
})

test.describe('Cambio de privada (AC-UX-70)', () => {
  test('admin.demo cambia de Demo Norte a Demo Sur en 3 interacciones: Alt P, flecha y Enter', async ({ page }) => {
    const api = await arrancar(page)
    await entrarComo(page, 'admin.demo')
    await elegirConEnter(page) // Demo Norte, la primera
    await expect(riel(page)).toContainText('Demo Norte')
    await page.getByLabel('Buscar', { exact: true }).fill('maria')

    await page.keyboard.press('Alt+KeyP') // 1
    await expect(page.getByRole('menu', { name: 'Tus privadas' })).toBeVisible()
    await sinViolacionesGraves(page)
    await page.keyboard.press('ArrowDown') // 2
    await page.keyboard.press('Enter') // 3

    await expect(riel(page)).toContainText('Demo Sur')
    await expect(page.getByText('Ahora trabajas en Demo Sur')).toBeVisible()
    const busqueda = page.getByLabel('Buscar', { exact: true })
    await expect(busqueda).toHaveValue('')
    await expect(busqueda).toBeFocused()
    expect(api.cambios).toEqual(['Demo Norte', 'Demo Sur'])
  })

  test('El selector también cambia con el número y con clic; elegir la activa no cambia nada', async ({ page }) => {
    const api = await arrancar(page)
    await entrarComo(page, 'admin.demo')
    await elegirConEnter(page)
    await page.getByRole('button', { name: /Cambiar de privada/ }).click()
    await page.keyboard.press('1') // la activa: no llama a la API
    await expect(page.getByRole('menu')).toHaveCount(0)
    await page.keyboard.press('Alt+KeyP')
    await page.keyboard.press('3')
    await expect(riel(page)).toContainText('Demo Poniente')
    expect(api.cambios).toEqual(['Demo Norte', 'Demo Poniente'])
  })

  test('FX-27: una privada que ya no es suya regresa a Elegir privada y no cambia nada', async ({ page }) => {
    const api = await arrancar(page)
    await entrarComo(page, 'admin.demo')
    await elegirConEnter(page)
    await expect(riel(page)).toContainText('Demo Norte')
    api.persona!.privadas = ['norte', 'poniente'] // el acceso a Demo Sur se retiró mientras tanto
    await page.keyboard.press('Alt+KeyP')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter') // Demo Sur: la API responde 404
    await expect(page).toHaveURL(/\/privada$/)
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
    await expect(page.getByText('Ahora trabajas en')).toHaveCount(0)
    expect(api.cambios).toEqual(['Demo Norte'])
  })
})

test.describe('Sesión y permisos', () => {
  test('401: si la sesión vence en medio del trabajo, la siguiente llamada regresa a Entrar', async ({ page }) => {
    const api = await arrancar(page)
    await entrarComo(page, 'admin.demo')
    await elegirConEnter(page)
    await expect(riel(page)).toContainText('Demo Norte')
    api.vencida = true
    await page.keyboard.press('Alt+KeyP')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter') // PUT /sesion/privada responde 401
    await expect(page).toHaveURL(/\/entrar$/)
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()
  })

  test('409 ELEGIR_PRIVADA: la API pide elegir y la web lleva a Elegir privada', async ({ page }) => {
    const api = await arrancar(page)
    await entrarComo(page, 'admin.demo')
    await elegirConEnter(page)
    await expect(riel(page)).toContainText('Demo Norte')
    api.exigirElegir = true
    api.activa = null
    await page.keyboard.press('Alt+KeyP')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter') // PUT /sesion/privada responde 409 ELEGIR_PRIVADA
    await expect(page).toHaveURL(/\/privada$/)
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
  })

  test('Sin permiso: el cajero que abre Configuración por enlace directo ve la tarjeta, no la pantalla', async ({ page }) => {
    await arrancar(page)
    await entrarComo(page, 'caja.norte')
    await expect(riel(page).getByRole('link', { name: 'Configuración' })).toHaveCount(0)
    await page.goto('/configuracion')
    await expect(page.getByText('Configuración es del administrador')).toBeVisible()
    await expect(page.getByText('Tu rol (Cajero) no puede ver esta pantalla.')).toBeVisible()
    await sinViolacionesGraves(page)
    await page.getByRole('link', { name: 'Volver a la caja' }).click()
    await expect(page).toHaveURL('/')
  })

  test('El riel solo muestra lo que el rol usa', async ({ page }) => {
    await arrancar(page)
    await entrarComo(page, 'super.norte')
    await expect(riel(page).getByRole('link')).toHaveText([
      // Spec 020 F2 (T-7): «Pagos en línea» entre «Corte de caja» y «Carga al panel» (`pago.ver`: supervisor y administrador).
      // Spec 056: «Inicio» va primero.
      /^Inicio/, /^Caja/, /Solicitudes/, /Corte de caja/, /Pagos en línea/, /Carga al panel/, /Inventario/, /Reportes/,
    ])
    await expect(riel(page)).toContainText('super.norte · Supervisor')
  })

  test('Cobranza ya no está en el riel y /cobranza (marcadores viejos) lleva a la caja', async ({ page }) => {
    await arrancar(page)
    await entrarComo(page, 'caja.norte')
    await expect(riel(page).getByRole('link', { name: /^Cobranza/ })).toHaveCount(0)
    await page.goto('/cobranza')
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByLabel('Buscar', { exact: true })).toBeVisible()
  })
})

test.describe('Atajos de teclado', () => {
  test('F8 y Alt T navegan y bloquean la acción del navegador; Ctrl K enfoca la búsqueda', async ({ page }) => {
    await arrancar(page)
    await entrarComo(page, 'caja.norte')
    await expect(page.getByLabel('Buscar', { exact: true })).toBeFocused()
    // Registra, después del manejador de la app, si el teclazo quedó con defaultPrevented.
    await page.evaluate(() => {
      const w = window as unknown as { __prevenidos: Record<string, boolean> }
      w.__prevenidos = {}
      window.addEventListener('keydown', (e) => {
        w.__prevenidos[e.code + (e.altKey ? '+Alt' : '') + (e.ctrlKey ? '+Ctrl' : '')] = e.defaultPrevented
      })
    })
    await page.keyboard.press('F8')
    await expect(page).toHaveURL(/\/solicitudes$/)
    await page.keyboard.press('Alt+KeyT')
    await expect(page).toHaveURL(/\/corte$/)
    await page.keyboard.press('Control+KeyK')
    await expect(page).toHaveURL('/')
    await expect(page.getByLabel('Buscar', { exact: true })).toBeFocused()
    const prevenidos = await page.evaluate(() => (window as unknown as { __prevenidos: Record<string, boolean> }).__prevenidos)
    expect(prevenidos).toMatchObject({ F8: true, 'KeyT+Alt': true, 'KeyK+Ctrl': true })
  })

  test('Los atajos de una letra no actúan mientras se escribe: "/" y "?" quedan en el campo', async ({ page }) => {
    await arrancar(page)
    await entrarComo(page, 'caja.norte')
    const busqueda = page.getByLabel('Buscar', { exact: true })
    await busqueda.pressSequentially('uno/b-204?')
    await expect(busqueda).toHaveValue('uno/b-204?')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('"/" enfoca la búsqueda y "?" abre el mapa de atajos; Esc lo cierra', async ({ page }) => {
    await arrancar(page)
    await entrarComo(page, 'caja.norte')
    await page.getByRole('heading', { name: 'Caja', level: 1 }).click()
    await page.keyboard.press('/')
    await expect(page.getByLabel('Buscar', { exact: true })).toBeFocused()
    await page.getByRole('heading', { name: 'Caja', level: 1 }).click()
    await page.keyboard.press('Shift+Slash')
    const dialogo = page.getByRole('dialog', { name: 'Atajos de teclado' })
    await expect(dialogo).toBeVisible()
    await expect(dialogo).toContainText('Cambiar de privada')
    await expect(dialogo).toContainText('Alt R')
    await sinViolacionesGraves(page)
    await page.keyboard.press('Escape')
    await expect(dialogo).toHaveCount(0)
  })

  test('Alt P no hace nada con una sola privada', async ({ page }) => {
    await arrancar(page)
    await entrarComo(page, 'caja.norte')
    await page.keyboard.press('Alt+KeyP')
    await expect(page.getByRole('menu')).toHaveCount(0)
  })
})

test.describe('Aspecto y accesibilidad (AC-UX-13, 14, 15)', () => {
  test('Entrar, Elegir privada y la caja no tienen violaciones graves y no hacen scroll horizontal a 1366 x 768', async ({ page }) => {
    await arrancar(page)
    await page.goto('/entrar')
    await sinViolacionesGraves(page)
    await page.getByLabel('Usuario').fill('caja.ambas')
    await page.getByLabel('Contraseña').fill(CONTRASENA)
    await page.keyboard.press('Enter')
    await elegirConEnter(page)
    await expect(riel(page)).toContainText('Demo Norte')
    await sinViolacionesGraves(page)
    const desborda = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    expect(desborda).toBe(false)
    const ancho = await riel(page).evaluate((e) => e.getBoundingClientRect().width)
    expect(ancho).toBe(232)
  })

  test('El orden de tabulación del riel sigue el orden visual: selector, navegación y salir', async ({ page }) => {
    await arrancar(page)
    await entrarComo(page, 'admin.demo')
    await elegirConEnter(page)
    await page.getByLabel('Buscar', { exact: true }).blur()
    await page.getByRole('button', { name: /Cambiar de privada/ }).focus()
    await page.keyboard.press('Tab')
    await expect(riel(page).getByRole('link', { name: 'Inicio' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(riel(page).getByRole('link', { name: /^Caja/ })).toBeFocused()
  })
})

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { quieto } from './quieto'

// Spec 017, ola 1: W-1 (días para pagar en Configuración > Cobranza) y W-4 (aviso del día de corte en Caja y Carga al panel).
// Contrato: keyloop-api PR #59 (merge en develop a7a4585). Diseño: docs/diseno/017/spec/01-ola1.md. Con CAPTURAS_017=<carpeta> guarda las
// capturas con los nombres de los frames.

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: /^Entrar a/ }).click()
  await expect(page).toHaveURL('/')
  return api
}

async function sinViolacionesGraves(page: Page) {
  await quieto(page)
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function captura(page: Page, nombre: string, region?: ReturnType<Page['getByRole']>) {
  const carpeta = process.env.CAPTURAS_017
  if (!carpeta) return
  await page.screenshot({ path: `${carpeta}/${nombre}.png` })
  // La tarjeta completa, con las ayudas que quedan bajo el pliegue a 768 de alto.
  if (region) await region.screenshot({ path: `${carpeta}/${nombre}-tarjeta.png` })
}

// Operación de Aron y Emmanuel: D = 15, N = 10, gracia 0. Periodo dic 2026 ⇒ corte el 26 dic 2026.
const OPERACION = (api: ApiFalsa) => { api.cobranza = { diaInicioPeriodo: 15, diasParaPagar: 10, mesesGracia: 0, diasAviso: 7 } }

test.describe('W-1: días para pagar en Configuración > Cobranza', () => {
  const panel = (page: Page) => page.getByRole('region', { name: 'Cobranza', exact: true })
  const dia = (page: Page) => page.getByRole('spinbutton', { name: 'Día de inicio del periodo' })
  const dias = (page: Page) => page.getByRole('spinbutton', { name: 'Días para pagar' })
  const gracia = (page: Page) => page.getByRole('spinbutton', { name: 'Meses de gracia' })
  const avisoCampo = (page: Page) => page.getByRole('spinbutton', { name: 'Días de aviso' })
  const revisar = (page: Page) => page.getByRole('button', { name: 'Revisar cambio' })
  const confirmacion = (page: Page) => page.getByRole('region', { name: /^Confirmar/ })
  const ayudas = (page: Page) => panel(page).locator(':scope > p').allInnerTexts()
  const AYUDAS_15_10_0 = [
    'Cada periodo va del 15 al 15 del mes siguiente y lleva el nombre del mes en que empieza. Por ejemplo, dic 2026 va del 15 dic 2026 al 15 ene 2027.',
    'Con 10 días para pagar, quien no pagó el periodo que empezó el 15 sale de la carga el 26. Del 16 al 25 debe el periodo, pero sigue en la carga.',
    'Sin meses de gracia: en el corte del 26 sale quien deba el periodo en curso.',
    'Con 7 días de aviso, un TAG que vence el día 15 o en los próximos 7 días se marca como próximo a vencer; en pantalla sigue «Al corriente».',
  ]

  async function abrir(page: Page) {
    await page.goto('/configuracion/cobranza')
    await expect(dias(page)).toBeVisible()
  }

  test('rejilla 2×2 con Días para pagar junto al día, ayudas nuevas sin MOROSO ni SUSPENDER (frame 01)', async ({ page }) => {
    await entrar(page, 'admin.demo', (api) => { OPERACION(api); api.hoyPrivada = '2026-12-16' })
    await abrir(page)
    expect(await panel(page).locator('label').allInnerTexts()).toEqual(['Día de inicio del periodo', 'Días para pagar', 'Meses de gracia', 'Días de aviso'])
    await expect(dias(page)).toHaveValue('10')
    await expect(dias(page)).toHaveAttribute('min', '0')
    await expect(dias(page)).toHaveAttribute('max', '13')
    await expect(dias(page)).toHaveCSS('text-align', 'right')
    // Rejilla: día | días para pagar en la primera fila; gracia | aviso en la segunda; columnas de 200 px separadas 24 px, filas 12 px.
    const [c1, c2, c3, c4] = await Promise.all([dia(page), dias(page), gracia(page), avisoCampo(page)].map(async (c) => (await c.boundingBox())!))
    expect(c1!.y).toBe(c2!.y)
    expect(c3!.y).toBe(c4!.y)
    expect(c3!.x).toBe(c1!.x)
    expect(c2!.x - c1!.x).toBe(224)
    expect(c1!.width).toBe(200)
    expect(await ayudas(page)).toEqual(AYUDAS_15_10_0)
    expect((await panel(page).innerText())).not.toMatch(/MOROSO|SUSPENDER/)
    await expect(revisar(page)).toBeDisabled()
    await sinViolacionesGraves(page)
    await captura(page, '01-cobranza-1366', panel(page))
  })

  test('D + N > 28: el error va en Días para pagar aunque se movió el día; Revisar deshabilitado y ayudas con lo guardado (frame 02)', async ({ page }) => {
    await entrar(page, 'admin.demo', (api) => { OPERACION(api); api.hoyPrivada = '2026-12-16' })
    await abrir(page)
    await dia(page).fill('20')
    const alerta = panel(page).getByRole('alert')
    await expect(alerta).toHaveText('Con el día de inicio 20, son máximo 8 días para pagar.')
    await expect(dias(page)).toHaveAttribute('aria-invalid', 'true')
    await expect(dia(page)).not.toHaveAttribute('aria-invalid', 'true')
    await expect(dias(page)).toHaveAttribute('max', '8')
    await expect(revisar(page)).toBeDisabled()
    expect(await ayudas(page)).toEqual(AYUDAS_15_10_0)
    await sinViolacionesGraves(page)
    await captura(page, '02-cobranza-error-1366', panel(page))
    // Borde: 20 + 8 = 28 vale.
    await dias(page).fill('8')
    await expect(alerta).toHaveCount(0)
    await expect(revisar(page)).toBeEnabled()
    await dias(page).fill('')
    await expect(alerta).toHaveText('Escribe un entero, 0 o más.')
  })

  test('cambiar solo los días para pagar: confirmación de un cambio, nota de "no día" y PATCH solo con diasParaPagar', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { OPERACION(a); a.hoyPrivada = '2026-12-16' })
    await abrir(page)
    await dias(page).fill('12')
    expect((await ayudas(page))[1]).toBe('Con 12 días para pagar, quien no pagó el periodo que empezó el 15 sale de la carga el 28. Del 16 al 27 debe el periodo, pero sigue en la carga.')
    await revisar(page).click()
    await expect(confirmacion(page).getByRole('heading')).toHaveText('Confirmar cambio: días para pagar de 10 a 12')
    await expect(confirmacion(page).getByRole('note')).toHaveCount(0)
    await expect(confirmacion(page).getByText('Cambia el estado de cobranza de los TAGs de esta privada y, con él, quién entra a la carga al panel. Solo cambia esta privada.')).toBeVisible()
    await confirmacion(page).getByRole('button', { name: /^Guardar/ }).click()
    await expect(page.getByText('Cobranza guardada. Solo cambia esta privada.')).toBeVisible()
    expect(api.parchesConfig).toEqual([{ diasParaPagar: 12 }])
    await expect(dias(page)).toHaveValue('12')
  })

  test('400 VALIDACION de la API en diasParaPagar: el mensaje sale en la confirmación', async ({ page }) => {
    // La web valida con el día del borrador; si la API rechaza igual (p. ej. otra sesión cambió el día), se ve su mensaje.
    const api = await entrar(page, 'admin.demo', (a) => { OPERACION(a); a.hoyPrivada = '2026-12-16' })
    await abrir(page)
    await dias(page).fill('13')
    await revisar(page).click()
    api.cobranza.diaInicioPeriodo = 20
    await confirmacion(page).getByRole('button', { name: /^Guardar/ }).click()
    await expect(confirmacion(page).getByRole('alert')).toHaveText('Los días para pagar más el día de inicio del periodo no pueden pasar del día 28.')
  })
})

test.describe('W-4: aviso del día de corte', () => {
  const region = (page: Page) => page.getByRole('region', { name: 'Carga del periodo' })
  // Hoy de la privada 27 dic (después del corte del 26); la última carga fue el 12 dic a las 18:05 de Monterrey.
  const DESPUES_DEL_CORTE = (api: ApiFalsa) => {
    OPERACION(api)
    api.hoyPrivada = '2026-12-27'
    api.cargas = [
      { id: 'cg2', generadaEn: '2026-12-13T00:05:00.000Z', generadaPor: { id: 'u3', nombre: 'super.norte' }, filas: 212, tags: 320 },
      { id: 'cg1', generadaEn: '2026-11-26T15:12:00.000Z', generadaPor: { id: 'u3', nombre: 'super.norte' }, filas: 210, tags: 315 },
    ]
  }

  test.beforeEach(async ({ page }) => {
    // El reloj del navegador antes del corte: si la web lo usara, no habría aviso.
    await page.clock.setFixedTime(new Date('2026-12-20T12:00:00-06:00'))
  })

  test('supervisor en Caja (1366): arriba del h1, con botón a Carga al panel, y la banda en Carga (frames 03 y 05)', async ({ page }) => {
    await entrar(page, 'super.norte', DESPUES_DEL_CORTE)
    await expect(region(page)).toBeVisible()
    await expect(region(page)).toContainText('Ya puedes descargar la carga del periodo.')
    await expect(region(page)).toContainText('El corte fue el 26 dic 2026 y la última carga es del 12 dic 2026.')
    const h1 = page.getByRole('heading', { name: 'Caja', level: 1 })
    expect((await region(page).boundingBox())!.y).toBeLessThan((await h1.boundingBox())!.y)
    expect((await region(page).boundingBox())!.width).toBeLessThanOrEqual(720)
    await expect(region(page)).toHaveCSS('border-left-width', '4px')
    await expect(region(page)).not.toHaveAttribute('aria-live')
    await sinViolacionesGraves(page)
    await captura(page, '03-aviso-caja-1366')

    await region(page).getByRole('button', { name: 'Ir a Carga al panel' }).click()
    await expect(page).toHaveURL('/carga')
    await expect(region(page)).toHaveText(/Ya puedes descargar la carga del periodo\.\s*El corte fue el 26 dic 2026 y la última carga es del 12 dic 2026\. Revisa el resumen y descarga\./)
    await expect(region(page).getByRole('button')).toHaveCount(0)
    await sinViolacionesGraves(page)
    await captura(page, '05-aviso-carga-1366')
  })

  test('administrador en Caja a 360: texto en lugar del botón y sin desbordar (frame 04)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await entrar(page, 'admin.demo', DESPUES_DEL_CORTE)
    await expect(region(page)).toContainText('Descárgala desde una computadora, en Carga al panel.')
    await expect(region(page).getByRole('button')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    await captura(page, '04-aviso-caja-360')
  })

  test('sin cargas: "todavía no hay cargas"', async ({ page }) => {
    await entrar(page, 'super.norte', (api) => { DESPUES_DEL_CORTE(api); api.cargas = [] })
    await expect(region(page)).toContainText('El corte fue el 26 dic 2026 y todavía no hay cargas.')
  })

  test('el cajero no ve el aviso ni pide GET /cargas', async ({ page }) => {
    const api = await entrar(page, 'caja.norte', DESPUES_DEL_CORTE)
    await expect(page.getByRole('heading', { name: 'Caja', level: 1 })).toBeVisible()
    await page.waitForTimeout(300)
    await expect(region(page)).toHaveCount(0)
    expect(api.peticiones.filter((p) => p.includes('/api/v1/cargas'))).toEqual([])
  })

  test('antes del corte (hoy de la privada 25 dic) no hay aviso, aunque no haya cargas', async ({ page }) => {
    await entrar(page, 'super.norte', (api) => { DESPUES_DEL_CORTE(api); api.hoyPrivada = '2026-12-25'; api.cargas = [] })
    await expect(page.getByRole('heading', { name: 'Caja', level: 1 })).toBeVisible()
    await page.waitForTimeout(300)
    await expect(region(page)).toHaveCount(0)
  })

  test('con una carga del día del corte no hay aviso; si GET /cargas falla, tampoco y sin error', async ({ page }) => {
    const api = await entrar(page, 'super.norte', (a) => {
      DESPUES_DEL_CORTE(a)
      a.cargas = [{ id: 'cg3', generadaEn: '2026-12-26T15:00:00.000Z', generadaPor: { id: 'u3', nombre: 'super.norte' }, filas: 212, tags: 318 }]
    })
    await expect(page.getByRole('heading', { name: 'Caja', level: 1 })).toBeVisible()
    await page.waitForTimeout(300)
    await expect(region(page)).toHaveCount(0)

    api.fallaCargas = true
    api.cargas = []
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Caja', level: 1 })).toBeVisible()
    await expect.poll(() => api.peticiones.filter((p) => p === 'GET /api/v1/cargas').length).toBeGreaterThanOrEqual(2)
    await page.waitForTimeout(300)
    await expect(region(page)).toHaveCount(0)
    await expect(page.getByRole('alert')).toHaveCount(0)
  })
})

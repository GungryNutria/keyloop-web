import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'

// T-18 (spec 003, REQ-21, FX-2 paso 4): "TAGs dados de baja" aparte de "TAGs" (AC-19, AC-UX-10). Datos ficticios; API simulada.

const ESCRITORIO = { width: 1366, height: 768 }
const MOVIL_390 = { width: 390, height: 844 }

async function entrar(page: Page, usuario = 'super.norte') {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  return api
}

const base = { motivoEstado: null, bajaEn: null, reemplazaA: null, reemplazadoPor: null, noReactivable: null, sinCobro: false, adeudoPrevio: null }
const vehiculo = (id: string, descripcion: string, placas: string) => ({ id: `v-${id}`, descripcion, placas })

/** María después de reponer 10000002 por 10000777 (AC-24). Desde la spec 017 (D-8) no hay sacados: los 3 vigentes son activos. */
function mariaRepuesta(extra: Record<string, unknown> = {}, conBajas = true) {
  const tags = [
    { ...base, id: 't1', numero: '10000001', pagadoHasta: '2026-11', estadoCobranza: 'MOROSO', mesesAtraso: 1, estadoAdmin: 'activo', vehiculo: vehiculo('1', 'Versa gris', 'ABC-123') },
    { ...base, id: 't7', numero: '10000777', pagadoHasta: '2026-12', estadoCobranza: 'AVISAR', mesesAtraso: 0, estadoAdmin: 'activo', vehiculo: vehiculo('7', 'Aveo rojo', 'XYZ-456'), reemplazaA: { id: 't2', numero: '10000002' } },
    { ...base, id: 't3', numero: '10000003', pagadoHasta: '2027-01', estadoCobranza: 'OK', mesesAtraso: 0, estadoAdmin: 'activo', vehiculo: vehiculo('3', 'Mazda blanca', 'MZD-221') },
    ...(conBajas ? [{ ...base, id: 't2', numero: '10000002', pagadoHasta: '2026-09', estadoCobranza: 'SUSPENDER', mesesAtraso: 3, estadoAdmin: 'cancelado', vehiculo: null, noReactivable: 'REPUESTO',
      motivoEstado: 'reposición', bajaEn: '2026-12-06T16:00:00.000Z', reemplazadoPor: { id: 't7', numero: '10000777' } }] : []),
  ]
  return { ...fichaDeMaria(), tags, ...extra }
}

async function abrir(page: Page, api: ApiFalsa, ficha: ReturnType<typeof mariaRepuesta>, medida = ESCRITORIO) {
  await page.setViewportSize(medida)
  api.titulares.set('maria', ficha as never)
  await page.goto('/titular/maria')
  await expect(page.getByRole('heading', { level: 1, name: 'María Ejemplo · Residente' })).toBeVisible()
}

test.describe('TAGs dados de baja en la ficha (REQ-21)', () => {
  test('AC-19: "TAGs (3)" con los activos; la baja va aparte, colapsada, con fecha, motivo y reemplazo', async ({ page }) => {
    const api = await entrar(page)
    await abrir(page, api, mariaRepuesta())
    await expect(page.getByRole('heading', { level: 2, name: 'TAGs (3)' })).toBeVisible()
    const tabla = page.getByRole('table', { name: 'TAGs del titular' })
    await expect(tabla.getByRole('row')).toHaveCount(4)
    await expect(tabla).toContainText('10000001')
    await expect(tabla).toContainText('10000777')
    await expect(tabla).toContainText('10000003')
    await expect(tabla.getByRole('row', { name: /^10000002/ })).toHaveCount(0)
    // "Reemplaza a" va en la línea secundaria del TAG nuevo.
    await expect(tabla.getByRole('row', { name: /10000777/ })).toContainText('Reemplaza a 10000002')

    const boton = page.getByRole('button', { name: 'Dados de baja (1)' })
    await expect(boton).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByRole('table', { name: 'TAGs dados de baja' })).toHaveCount(0)
    await boton.click()
    await expect(boton).toHaveAttribute('aria-expanded', 'true')
    const bajas = page.getByRole('table', { name: 'TAGs dados de baja' })
    const fila = bajas.getByRole('row', { name: /10000002/ })
    await expect(fila).toContainText('6 dic 2026')
    await expect(fila).toContainText('Reposición')
    await expect(fila).toContainText('Reemplazado por 10000777')
    await expect(fila).toContainText('CANCELADO')
    // Sin acciones de cobro ni indicador de cobranza; un repuesto no se reactiva (spec 017, UX-W3-2): el botón no hace nada.
    await expect(fila.getByRole('button')).toHaveCount(1)
    await expect(fila.getByRole('button', { name: 'Reactivar el TAG 10000002' })).toHaveAttribute('aria-disabled', 'true')
    await expect(fila).not.toContainText('SUSPENDER')
  })

  test('AC-UX-10: la sección se abre con Enter y con Espacio y cambia aria-expanded', async ({ page }) => {
    const api = await entrar(page)
    await abrir(page, api, mariaRepuesta())
    const boton = page.getByRole('button', { name: 'Dados de baja (1)' })
    await boton.focus()
    await page.keyboard.press('Enter')
    await expect(boton).toHaveAttribute('aria-expanded', 'true')
    await expect(boton).toBeFocused()
    await page.keyboard.press('Space')
    await expect(boton).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Space')
    await expect(boton).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByRole('table', { name: 'TAGs dados de baja' })).toContainText('Reemplazado por 10000777')
  })

  for (const usuario of ['super.norte', 'caja.norte']) {
    test(`sin TAGs vigentes, el único cancelado también se ve${usuario === 'super.norte' ? ' y el supervisor lo reactiva' : '; el cajero, sin acciones'}`, async ({ page }) => {
      const api = await entrar(page, usuario)
      const cancelado = { ...base, id: 't9', numero: '10000009', pagadoHasta: '2026-12', estadoCobranza: 'AVISAR', mesesAtraso: 0, estadoAdmin: 'cancelado', vehiculo: null, motivoEstado: 'Sale de turno', bajaEn: '2026-12-05T16:00:00.000Z' }
      await abrir(page, api, { ...fichaDeMaria(), tags: [cancelado] } as never)
      await expect(page.getByText('Sin TAG: no se cobra hasta que tenga uno.')).toBeVisible()
      const bajas = page.getByRole('table', { name: 'TAGs dados de baja' })
      await expect(bajas).toHaveCount(0)
      await page.getByRole('button', { name: 'Dados de baja (1)' }).click()
      const fila = bajas.getByRole('row', { name: /10000009/ })
      await expect(fila).toContainText('CANCELADO')
      const r = await new AxeBuilder({ page }).analyze()
      expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
      if (process.env.CAPTURAS_026) await page.screenshot({ path: `${process.env.CAPTURAS_026}/bajas-${usuario}.png` })
      if (usuario === 'caja.norte') { await expect(fila.getByRole('button')).toHaveCount(0); return }
      await fila.getByRole('button', { name: 'Reactivar el TAG 10000009' }).click()
      const dialogo = page.getByRole('dialog', { name: 'Reactivar el TAG 10000009' })
      await dialogo.getByLabel('Motivo (obligatorio)').fill('Regresa de turno')
      await dialogo.getByRole('button', { name: 'Reactivar TAG' }).click()
      await expect(page.getByRole('table', { name: 'TAGs del titular' })).toContainText('10000009')
      expect(api.estadosDeTag).toMatchObject([{ id: 't9', cuerpo: { accion: 'reactivar', motivo: 'Regresa de turno' } }])
    })
  }

  test('un titular sin TAGs dados de baja no muestra la sección', async ({ page }) => {
    const api = await entrar(page)
    await abrir(page, api, mariaRepuesta({}, false))
    await expect(page.getByRole('heading', { level: 2, name: 'TAGs (3)' })).toBeVisible()
    await expect(page.getByText('TAGs dados de baja')).toHaveCount(0)
  })

  test('en 390 px "TAGs (3)" son tarjetas, la baja está colapsada y al abrirla es una tarjeta', async ({ page }) => {
    const api = await entrar(page)
    await abrir(page, api, mariaRepuesta(), MOVIL_390)
    const vigentes = page.getByRole('list', { name: 'TAGs del titular' }).getByRole('listitem')
    await expect(vigentes).toHaveCount(3)
    await expect(vigentes.nth(1)).toContainText('Reemplaza a 10000002')
    const boton = page.getByRole('button', { name: 'Dados de baja (1)' })
    await expect(boton).toHaveAttribute('aria-expanded', 'false')
    expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await boton.click()
    const tarjeta = page.getByRole('list', { name: 'TAGs dados de baja' }).getByRole('listitem')
    await expect(tarjeta).toContainText('6 dic 2026')
    await expect(tarjeta).toContainText('Reposición')
    await expect(tarjeta).toContainText('Reemplazado por 10000777')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
    const r = await new AxeBuilder({ page }).analyze()
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
  })

  test('un TAG pendiente de activar de antes de la migración se queda en "TAGs" con un aviso neutro de legado', async ({ page }) => {
    const api = await entrar(page)
    const ficha = mariaRepuesta({}, false)
    ficha.tags.push({ ...base, id: 't6', numero: '10000006', pagadoHasta: '2026-12', estadoCobranza: 'OK', mesesAtraso: 0, estadoAdmin: 'pendiente_activar', vehiculo: vehiculo('6', 'Moto negra', 'M-0041') } as never)
    await abrir(page, api, ficha)
    await expect(page.getByRole('heading', { level: 2, name: 'TAGs (4)' })).toBeVisible()
    await expect(page.getByRole('note')).toContainText('10000006 quedó pendiente de activar antes de que la reposición dejara el TAG nuevo activo al cobrar')
  })

  // Capturas de la implementación: CAPTURAS=<carpeta> npx playwright test tags-baja -g capturas
  test('capturas de TAGs dados de baja', async ({ page }) => {
    test.skip(!process.env.CAPTURAS, 'solo bajo demanda')
    const api = await entrar(page)
    await abrir(page, api, mariaRepuesta())
    await page.screenshot({ path: `${process.env.CAPTURAS}/t18-ficha-1366-bajas-cerrada.png` })
    await page.getByRole('button', { name: 'Dados de baja (1)' }).click()
    await page.screenshot({ path: `${process.env.CAPTURAS}/t18-ficha-1366-bajas-abierta.png` })
    await abrir(page, api, mariaRepuesta(), { width: 390, height: 1500 })
    await page.screenshot({ path: `${process.env.CAPTURAS}/t18-ficha-390-bajas-cerrada.png` })
    await page.getByRole('button', { name: 'Dados de baja (1)' }).click()
    await page.screenshot({ path: `${process.env.CAPTURAS}/t18-ficha-390-bajas-abierta.png` })
  })
})

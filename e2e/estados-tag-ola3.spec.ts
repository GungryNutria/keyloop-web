import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { ApiFalsa, CONTRASENA, fichaDeMaria, historialDeMaria } from './api-falsa'

// Spec 017, ola 3 (W-3): fin de Sacar/Reintegrar y Reactivar. Contrato: keyloop-api PR #67 (feat/017-pr-c-fin-sacado bc83755).
// Diseño: docs/diseno/017b/spec/02-ola2-3.md (frames 07 a 11). Datos ficticios, API simulada. "Hoy" es el 5 dic 2026 (periodo dic 2026).
// Con CAPTURAS_017=<carpeta> guarda las capturas con los nombres de los frames.

type Movimiento = components['schemas']['MovimientoDto']

const ESCRITORIO = { width: 1366, height: 768 }
const MOVIL = { width: 360, height: 740 }

async function entrar(page: Page, usuario = 'super.norte') {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Principal' }).or(page.getByRole('button', { name: /menú/i })).first()).toBeVisible()
  return api
}

async function sinViolacionesGraves(page: Page) {
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_017
  if (!carpeta) return
  await page.waitForTimeout(400) // que termine la transición de entrada de los diálogos
  await page.screenshot({ path: `${carpeta}/${nombre}.png` })
}

const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

const baja = (id: string, numero: string, pagadoHasta: string | null, motivoEstado: string, bajaEn: string, extra: Record<string, unknown> = {}) => ({
  id, numero, pagadoHasta, estadoCobranza: pagadoHasta ? 'SUSPENDER' : 'SIN_PAGO', suspension: pagadoHasta ? 'MOROSO' : null, mesesAtraso: 6, estadoAdmin: 'cancelado',
  noReactivable: null, sinCobro: false, vehiculo: null, motivoEstado, bajaEn, reemplazaA: null, reemplazadoPor: null, adeudoPrevio: null, ...extra,
})

/** Frame 07: los 2 TAGs de María más 3 bajas: un sacado migrado (reactivable), un repuesto y uno de un ticket anulado. */
const mariaConBajas = () => {
  const f = fichaDeMaria()
  return {
    ...f,
    tags: [
      ...(f.tags as unknown[]),
      baja('b1', '00037745', '2026-06', 'sacado', '2026-12-04T16:00:00.000Z'),
      baja('b2', '00048812', '2026-10', 'reposición', '2026-12-03T16:00:00.000Z', { noReactivable: 'REPUESTO', reemplazadoPor: { id: 'tm1', numero: '10000001' } }),
      baja('b3', '00050031', null, 'anulación', '2026-12-02T16:00:00.000Z', { noReactivable: 'ANULADO' }),
    ],
  }
}

async function abrirFicha(page: Page, api: ApiFalsa, medida = ESCRITORIO) {
  await page.setViewportSize(medida)
  api.titulares.set('maria', mariaConBajas() as never)
  await page.goto('/titular/maria')
  await expect(page.getByRole('heading', { level: 1, name: 'María Ejemplo · Residente' })).toBeVisible()
}

test.describe('W-3 · Ficha del supervisor (frames 07 y 08)', () => {
  test('bajas cerradas por omisión; al abrir, Reactivar en el sacado y deshabilitado-pero-enfocable con su porqué en repuesto y anulado', async ({ page }) => {
    const api = await entrar(page)
    await abrirFicha(page, api)
    // UX-W3-1: sin Sacar ni Reintegrar; Cancelar sigue en los activos, en su menú ⋮ (spec 019, UX-2).
    await expect(page.getByRole('button', { name: /^(Sacar|Reintegrar)/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Más acciones del TAG 10000001' })).toBeVisible()
    // La ficha no crece por omisión: "Dados de baja" va plegado en la cabecera de TAGs (spec 019) y no hay botones Reactivar.
    const seccion = page.getByRole('button', { name: 'Dados de baja (3)' })
    await expect(seccion).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator('#tags-baja-cuerpo')).toBeHidden()
    await expect(page.getByRole('button', { name: /^Reactivar/ })).toHaveCount(0)
    await captura(page, '07-ficha-bajas-cerrada-1366')

    await seccion.click()
    const bajas = page.getByRole('table', { name: 'TAGs dados de baja' })
    await expect(bajas.getByRole('columnheader', { name: 'Acciones' })).toBeVisible()
    const sacado = bajas.getByRole('row', { name: /00037745/ })
    await expect(sacado).toContainText('Sacado')
    await expect(sacado).toContainText('CANCELADO')
    await expect(sacado.getByRole('button', { name: 'Reactivar el TAG 00037745' })).not.toHaveAttribute('aria-disabled')

    for (const [numero, porque] of [['00048812', 'Lo reemplazó otro TAG: no se reactiva.'], ['00050031', 'Su ticket se anuló: no se reactiva.']]) {
      const boton = bajas.getByRole('button', { name: `Reactivar el TAG ${numero}` })
      await expect(boton).toHaveAttribute('aria-disabled', 'true')
      await expect(boton).toHaveAccessibleDescription(porque)
      await expect(bajas.getByRole('row', { name: new RegExp(numero) })).toContainText(porque)
      await boton.focus()
      await expect(boton).toBeFocused()
      // Playwright trata `aria-disabled` como deshabilitado: se fuerza el clic para probar que no hace nada.
      await boton.click({ force: true })
      await page.keyboard.press('Enter')
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
    expect(api.estadosDeTag).toEqual([])
    await sinDesborde(page)
    await sinViolacionesGraves(page)
    await captura(page, '07-ficha-bajas-reactivar-1366')
  })

  test('diálogo: avisa del adeudo y de la carga, motivo obligatorio; al reactivar el TAG pasa a "TAGs", sale el aviso y el foco va a Cobrar', async ({ page }) => {
    const api = await entrar(page)
    await abrirFicha(page, api)
    await page.getByRole('button', { name: 'Dados de baja (3)' }).click()
    await page.getByRole('button', { name: 'Reactivar el TAG 00037745' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Reactivar el TAG 00037745' })
    await expect(dialogo).toContainText('Vuelve a quedar activo, con su adeudo: está pagado hasta jun 2026, así que debe desde jul 2026, incluidos los meses que estuvo cancelado.')
    await expect(dialogo.getByRole('note')).toHaveText('No entra en la carga al panel hasta que se cobre. Si hay que perdonar meses, aplica un descuento al cobrar.')
    const motivo = dialogo.getByRole('textbox', { name: /Motivo/ })
    await expect(motivo).toBeFocused()
    await expect(motivo).toHaveAttribute('placeholder', 'Por qué se reactiva')
    const confirmar = dialogo.getByRole('button', { name: 'Reactivar TAG' })
    await expect(confirmar).toBeDisabled()
    await captura(page, '08-dialogo-reactivar-1366')
    await sinViolacionesGraves(page)
    await motivo.fill('Regresó a vivir a la privada')
    await confirmar.click()
    await expect(dialogo).toHaveCount(0)
    expect(api.estadosDeTag).toEqual([{ id: 'b1', cuerpo: { accion: 'reactivar', motivo: 'Regresó a vivir a la privada' } }])
    await expect(page.getByText('Se reactivó el TAG 00037745.')).toBeVisible()
    await expect(page.getByRole('table', { name: 'TAGs del titular' })).toContainText('00037745')
    await expect(page.getByRole('button', { name: 'Dados de baja (2)' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Cobrar/ })).toBeFocused()
  })

  test('el error de la API (409 TITULAR_EN_BAJA) va en el diálogo con su mensaje y no cierra', async ({ page }) => {
    const api = await entrar(page)
    api.errorEstadoTag = { status: 409, codigo: 'TITULAR_EN_BAJA', mensaje: 'El titular está dado de baja: no se puede reactivar su TAG.' }
    await abrirFicha(page, api)
    await page.getByRole('button', { name: 'Dados de baja (3)' }).click()
    await page.getByRole('button', { name: 'Reactivar el TAG 00037745' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Reactivar el TAG 00037745' })
    await dialogo.getByRole('textbox', { name: /Motivo/ }).fill('Regresó')
    await dialogo.getByRole('button', { name: 'Reactivar TAG' }).click()
    await expect(dialogo.getByRole('alert')).toHaveText('El titular está dado de baja: no se puede reactivar su TAG.')
    // Al cerrar y volver a abrir, el error del intento anterior no reaparece (review de W-3, N4).
    await dialogo.getByRole('button', { name: 'Volver' }).click()
    await page.getByRole('button', { name: 'Reactivar el TAG 00037745' }).click()
    await expect(page.getByRole('dialog', { name: 'Reactivar el TAG 00037745' })).toBeVisible()
    await expect(page.getByRole('dialog').getByRole('alert')).toHaveCount(0)
  })

  test('el diálogo Cancelar dice que un supervisor puede reactivarlo', async ({ page }) => {
    const api = await entrar(page)
    await abrirFicha(page, api)
    await page.getByRole('button', { name: 'Más acciones del TAG 10000001' }).click()
    await page.getByRole('menuitem', { name: 'Cancelar TAG' }).click()
    await expect(page.getByRole('dialog', { name: 'Cancelar el TAG 10000001' })).toContainText('Sale de la carga al panel; su historial se conserva. Un supervisor puede reactivarlo.')
  })
})

test.describe('W-3 · Cajero (frame 10)', () => {
  test('sin Cancelar ni Reactivar; las bajas sin columna Acciones', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await abrirFicha(page, api)
    await expect(page.getByRole('button', { name: /^Más acciones del TAG/ })).toHaveCount(0)
    await page.getByRole('button', { name: 'Dados de baja (3)' }).click()
    const bajas = page.getByRole('table', { name: 'TAGs dados de baja' })
    await expect(bajas.getByRole('row', { name: /00037745/ })).toContainText('Sacado')
    await expect(bajas.getByRole('columnheader', { name: 'Acciones' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Reactivar/ })).toHaveCount(0)
    await captura(page, '10-ficha-cajero-1366')
  })
})

test.describe('W-3 · 360 px (frames 09 y 11)', () => {
  test('tarjetas: Reactivar a lo ancho con 44 px; el deshabilitado con su texto al lado; diálogo a 16 px por lado', async ({ page }) => {
    const api = await entrar(page)
    await abrirFicha(page, api, MOVIL)
    await page.getByRole('button', { name: 'Dados de baja (3)' }).click()
    const tarjetas = page.getByRole('list', { name: 'TAGs dados de baja' }).getByRole('listitem')
    await expect(tarjetas).toHaveCount(3)
    await expect(tarjetas.nth(0)).toContainText('Sacado')
    const reactivar = tarjetas.nth(0).getByRole('button', { name: 'Reactivar el TAG 00037745' })
    const caja = (await reactivar.boundingBox())!
    const tarjeta = (await tarjetas.nth(0).boundingBox())!
    expect(caja.height).toBeGreaterThanOrEqual(44)
    expect(caja.width).toBeGreaterThan(tarjeta.width - 40)
    await expect(tarjetas.nth(1)).toContainText('Lo reemplazó otro TAG: no se reactiva.')
    await expect(tarjetas.nth(1).getByRole('button', { name: 'Reactivar el TAG 00048812' })).toHaveAttribute('aria-disabled', 'true')
    await sinDesborde(page)
    await sinViolacionesGraves(page)
    await tarjetas.nth(0).scrollIntoViewIfNeeded()
    await captura(page, '11-ficha-360')
    await reactivar.click()
    const dialogo = page.getByRole('dialog', { name: 'Reactivar el TAG 00037745' })
    const papel = (await dialogo.boundingBox())!
    expect(papel.x).toBe(16)
    for (const b of await dialogo.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await captura(page, '09-dialogo-reactivar-360')
  })
})

test.describe('W-3 · Cobro e Historial', () => {
  test('un cancelado en la propuesta de cobro dice que primero se reactiva', async ({ page }) => {
    const api = await entrar(page)
    api.avisosDePropuesta = [{ tagId: 'b1', numero: '00037745', motivo: 'CANCELADO' }]
    await page.goto('/titular/maria/cobrar')
    await expect(page.getByRole('note').filter({ hasText: '00037745' })).toHaveText(
      'El TAG 00037745 no se cobra: está cancelado. Para cobrarlo o reponerlo, primero un supervisor lo reactiva en la ficha.')
  })

  test('historial: la migración la firma "Sistema" (cancelado, era SACADO) y la reactivación la firma el supervisor', async ({ page }) => {
    const api = await entrar(page)
    const base = historialDeMaria()[0]!
    const mov = (id: number, en: string, accion: string, frase: string, extra: Partial<Movimiento>): Movimiento => ({ ...base, id, en, tipo: 'tags', accion, frase, ...extra })
    api.historial = [
      mov(201, '2026-12-17T16:00:00.000Z', 'reactivar', 'TAG 00037745: reactivado', { usuario: { id: 'u3', nombre: 'super.norte' }, motivo: 'Regresó a vivir a la privada' }),
      mov(200, '2026-12-17T06:00:00.000Z', 'cancelar', 'TAG 00037745: cancelado (era SACADO)', { autor: 'sistema', usuario: null }),
    ]
    await page.goto('/titular/maria?vista=historial')
    const historial = page.getByRole('tabpanel', { name: 'Historial' })
    await expect(historial).toContainText('TAG 00037745: reactivado')
    await expect(historial).toContainText('TAG 00037745: cancelado (era SACADO)')
    await expect(historial).toContainText('Sistema')
    await expect(historial).toContainText('super.norte')
  })
})

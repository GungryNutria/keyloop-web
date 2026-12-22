import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// Spec 027 (PR-2 web): suspensión automática de TAGs y casas sin ningún pago registrado. API simulada con el contrato de keyloop-api
// #107 (`suspendido.automatica`, `reactivaSuspension`, `tagsNacenSuspendidos`, 422 con `detalles.automatica`) y datos ficticios.
// Hoy, 5 dic 2026: periodo en curso dic 2026. Con CAPTURAS_027=<carpeta> guarda una captura por paso.

const ANCHOS = [1366, 360] as const

async function entrar(page: Page, api: ApiFalsa, usuario: string) {
  api.persona = null
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await expect(page).toHaveURL('/')
}

const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

/** A 360 el botón «Abrir menú» ya falla `label-content-name-mismatch` en cualquier pantalla (previo; ver cierre.spec): se excluye. */
async function sinViolacionesGraves(page: Page) {
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  // `scrollable-region-focusable` en el `main` es del shell en escritorio (AGENTS.md), no de estas pantallas.
  const graves = r.violations.filter((v) => (v.impact === 'serious' || v.impact === 'critical') && v.id !== 'scrollable-region-focusable')
  expect(graves, JSON.stringify(graves.map((v) => v.id))).toEqual([])
}

/** El `main` es el que desplaza (barra fija): para ver la pantalla entera, la ventana crece a su alto y luego vuelve. */
async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_027
  if (!carpeta) return
  const antes = page.viewportSize()!
  const alto = await page.evaluate(() => (document.querySelector('main')?.scrollHeight ?? 0) + (document.querySelector('header')?.clientHeight ?? 0) + 120)
  await page.setViewportSize({ width: antes.width, height: Math.max(antes.height, alto) })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: true })
  await page.setViewportSize(antes)
}

/** El TAG 10000001 de María nunca ha pagado y quedó suspendido automáticamente en dic 2026. */
function tagAutomatico(api: ApiFalsa) {
  Object.assign((api.titulares.get('maria')!.tags as Record<string, unknown>[])[0]!, {
    pagadoHasta: null, estadoCobranza: 'SIN_PAGO', suspension: null, mesesAtraso: 0, suspendido: { desde: '2026-12', vigente: true, adeudoPrevio: null, automatica: true },
  })
}

test.describe('Spec 027 · suspensión automática (sin pagos)', () => {
  for (const ancho of ANCHOS) {
    test(`ficha a ${ancho}: «Suspendido automáticamente (sin pagos)» y «Cobrar para reactivar» (cajero y supervisor) en el TAG y en la casa`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width: ancho, height: ancho === 360 ? 780 : 768 })
      const api = new ApiFalsa()
      api.solicitudesPendientes = 0
      tagAutomatico(api)
      await api.instalar(page)

      // TAG (privada por TAG): el cajero y el supervisor ven lo mismo; nadie ve «Reanudar».
      for (const usuario of ['caja.norte', 'super.norte']) {
        await entrar(page, api, usuario)
        await page.goto('/titular/maria')
        const tag = ancho === 360
          ? page.getByRole('list', { name: 'TAGs del titular' }).getByRole('listitem').filter({ hasText: '10000001' })
          : page.getByRole('table', { name: 'TAGs del titular' }).getByRole('row', { name: /10000001/ })
        await expect(tag).toContainText('Suspendido automáticamente (sin pagos)')
        await expect(tag.getByRole('button', { name: 'Cobrar para reactivar el TAG 10000001' })).toBeVisible()
        await expect(tag.getByRole('button', { name: /Reanudar/ })).toHaveCount(0)
        await expect(tag).not.toContainText('Lo reanuda un supervisor')
        await sinDesborde(page)
        await captura(page, `01-ficha-tag-${usuario.split('.')[0]}-${ancho}`)
      }
      await sinViolacionesGraves(page)
      await page.getByRole('button', { name: 'Cobrar para reactivar el TAG 10000001' }).click()
      await expect(page).toHaveURL('/titular/maria/cobrar')

      // Casa (privada por casa): la casa que nunca pagó cuota, en la ficha del titular y en la de la unidad, también para el cajero.
      api.modalidad = 'por_unidad'
      api.pagadoCasa = null
      api.suspendidoCasa = { desde: '2026-12', vigente: true, adeudoPrevio: null, automatica: true }
      await entrar(page, api, 'caja.norte')
      for (const ruta of ['/titular/maria', '/unidad/u101']) {
        await page.goto(ruta)
        const casa = page.getByRole('region', { name: /Cuota de la casa/ })
        await expect(casa).toContainText('Suspendido automáticamente (sin pagos)')
        await expect(casa).toContainText('Se reactiva al cobrarle la cuota hasta el mes en curso.')
        await expect(casa.getByRole('button', { name: /Reanudar casa/ })).toHaveCount(0)
        await expect(casa).not.toContainText('La reanuda un supervisor')
        await sinDesborde(page)
        await captura(page, `02-casa-${ruta.split('/')[1]}-${ancho}`)
      }
      await page.getByRole('region', { name: /Cuota de la casa/ }).getByRole('button', { name: 'Cobrar para reactivar la casa UNO-A-101' }).click()
      await expect(page).toHaveURL(/\/titular\/[^/]+\/cobrar$/)
    })

    test(`caja a ${ancho}: «Reactiva el TAG», «Reactiva la casa» y el 422 automático dice cómo reactivar`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width: ancho, height: ancho === 360 ? 780 : 768 })
      const api = new ApiFalsa()
      api.solicitudesPendientes = 0
      tagAutomatico(api)
      api.estadosDePropuesta = ['SIN_PAGO', 'MOROSO']
      api.reactivaEnPropuesta = ['tm1']
      await api.instalar(page)
      await entrar(page, api, 'caja.norte')

      // TAG: la propuesta lo trae con el mes en curso y la marca; el otro TAG, no.
      await page.goto('/titular/maria/cobrar')
      const tarjeta = page.getByRole('group', { name: 'TAG 10000001', exact: true })
      await expect(tarjeta.getByRole('note')).toContainText('Reactiva el TAG · Está suspendido por no tener pagos: se reactiva si el cobro incluye dic 2026.')
      await expect(page.getByRole('group', { name: 'TAG 10000002', exact: true })).not.toContainText('Reactiva el TAG')
      await sinDesborde(page)
      await captura(page, `03-caja-reactiva-tag-${ancho}`)

      // El 422 de suspensión automática (el cobro no incluye el mes en curso: no llega o se lo salta) dice cómo reactivarlo, no solo el mensaje crudo.
      api.errorReactivacion = {
        codigo: 'TAG_SUSPENDIDO', mensaje: 'El TAG 10000001 está suspendido por no tener pagos: se reactiva cobrando el mes en curso (2026-12).',
        detalles: { tagId: 'tm1', automatica: true, periodo: '2026-12' },
      }
      await tarjeta.getByRole('button', { name: 'Un mes más para 10000001' }).click()
      const alerta = page.getByRole('region', { name: 'Vista previa del cobro' }).getByRole('alert')
      await expect(alerta).toHaveText('El TAG 10000001 sigue suspendido por no tener pagos. Para reactivarlo, el cobro debe incluir dic 2026.')
      await captura(page, `04-caja-422-automatica-${ancho}`)
      api.errorReactivacion = null

      // Casa: en lugar del aviso «no se cobra», la cuota con «Reactiva la casa».
      api.modalidad = 'por_unidad'
      api.pagadoCasa = null
      api.suspendidoCasa = { desde: '2026-12', vigente: true, adeudoPrevio: null, automatica: true }
      api.casaReactiva = true
      await page.goto('/titular/maria')
      await page.goto('/titular/maria/cobrar')
      const cuota = page.getByRole('group', { name: 'Cuota de la casa UNO-A-101' })
      await expect(cuota.getByRole('note').first()).toContainText('Reactiva la casa · Está suspendida por no tener pagos: se reactiva si el cobro incluye dic 2026.')
      await expect(page.getByText(/no se cobra en este ticket/)).toHaveCount(0)
      await sinDesborde(page)
      await sinViolacionesGraves(page)
      await captura(page, `05-caja-reactiva-casa-${ancho}`)
    })

    test(`vista previa a ${ancho}: el plástico vendido sin mes queda suspendido y se avisa antes de cobrar`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.setViewportSize({ width: ancho, height: ancho === 360 ? 780 : 768 })
      const api = new ApiFalsa()
      api.solicitudesPendientes = 0
      await api.instalar(page)
      await entrar(page, api, 'caja.norte')

      // Agregar TAG → cobro: con su mes no hay aviso; al quitar su tarjeta queda solo el plástico y la API lo devuelve en `tagsNacenSuspendidos`.
      await page.goto('/titular/maria/agregar-tag')
      await page.getByRole('group', { name: 'TAG 1', exact: true }).getByLabel('Número de TAG 1 (8 dígitos)').fill('10000005')
      await page.getByRole('button', { name: /^Cobrar/ }).click()
      await expect(page).toHaveURL(/\/titular\/maria\/cobrar$/)
      const talon = page.getByRole('region', { name: 'Vista previa del cobro' })
      await expect(talon).toContainText('10000005')
      await expect(talon).not.toContainText('queda suspendido')
      await page.getByRole('button', { name: 'Quitar el TAG 10000005 del ticket' }).click()
      await expect(talon.getByRole('note')).toHaveText('El TAG 10000005 queda suspendido hasta que se le cobre el mes en curso.')
      expect((api.borradores.at(-1) as { renglones: { tagIndiceAlta?: number }[] }).renglones.some((r) => r.tagIndiceAlta === 0)).toBe(false)
      await expect(talon).not.toContainText('Nace suspendido')
      await sinDesborde(page)
      await captura(page, `06-vista-previa-nace-suspendido-${ancho}`)
    })
  }
})

test('Cobranza: pasar a por casa con TAGs suspendidos muestra el mensaje de la API, que distingue los automáticos (HAY_TAGS_SUSPENDIDOS)', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 1366, height: 768 })
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  const mensaje = 'Hay 3 TAG(s) suspendidos (1 suspendido(s) por un supervisor: reanúdalos; 2 suspendido(s) por no tener pagos: cóbralos o cancélalos) antes de cambiar al cobro por casa.'
  api.errorModalidad = { codigo: 'HAY_TAGS_SUSPENDIDOS', mensaje, detalles: { tagsSuspendidos: 3, automaticos: 2 } }
  await api.instalar(page)
  api.persona = null
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('admin.demo')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  // El administrador elige la privada (como `entrar` de cobro-por-casa.spec).
  await page.getByRole('button', { name: /^Entrar a/ }).click()
  await expect(page).toHaveURL('/')
  await page.goto('/configuracion/cobranza')
  const panel = page.getByRole('region', { name: 'Modalidad de cobro' })
  await panel.getByRole('radio', { name: /^Por casa/ }).check()
  await panel.getByRole('button', { name: 'Revisar cambio' }).click()
  await page.getByRole('region', { name: /^Confirmar cambio: modalidad de cobro/ }).getByRole('button', { name: /^Guardar/ }).click()
  await expect(page.getByText(mensaje)).toBeVisible()
  await captura(page, '07-cobranza-hay-tags-suspendidos-1366')
})

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, type SuspensionFalsa } from './api-falsa'
import { quieto } from './quieto'

// SCRUM-79: la caja no puede quedar en negativo. Con $100.00 en la caja (datos ficticios), cada salida de efectivo dice por qué no se pudo, no
// pierde lo capturado y deja pasar por transferencia. Con CAPTURAS_079=<carpeta> guarda las pantallas (frames 11a y 11b).

const CORTE = '2026-12-04'
const POCO = { centavos: 10000, cierreFecha: CORTE }

/** 10000001, pagado tres meses más allá del actual: $1,050.00 por reembolsar, todo en caja. */
const PAGADO = (api: ApiFalsa) => {
  Object.assign((api.titulares.get('maria')!.tags as Record<string, unknown>[])[0]!, { pagadoHasta: '2027-03', estadoCobranza: 'OK', suspension: null, mesesAtraso: 0 })
  api.sugeridos.tm1 = {
    desde: '2027-01', hasta: '2027-03', meses: 3, mesesSinTicket: 0, centavos: 105000, cajaCentavos: 105000, enLineaCentavos: 0,
    desglose: [{ ticketId: 't1240', folio: 1240, en: '2026-09-12T16:00:00.000Z', tipo: 'mensual', desde: '2027-01', hasta: '2027-03', meses: 3, porMesCentavos: 35000, subtotalCentavos: 105000, metodo: 'efectivo', retenido: false, motivoRetenido: null }],
  }
}
const SUSPENSION: SuspensionFalsa = {
  id: 'ss-1', tagId: 'tm1', tagNumero: '10000001', titularId: 'maria', titularNombre: 'María Ejemplo', pagadoHasta: '2027-03', motivo: 'Se mudó a otra ciudad.', por: { id: 'u2', nombre: 'caja.norte' },
  en: '2026-12-04T21:40:00.000Z', estado: 'pendiente', resueltaPor: null, motivoRechazo: null, reembolso: null,
}

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  api.enCaja = { ...POCO }
  api.cierres = [{
    id: 'c-ayer', fecha: CORTE, saldoInicial: { centavos: 10000, origen: 'arrastre', desdeCierre: '2026-12-03', diasSinCerrar: [] }, efectivoCobradoCentavos: 0, gastosEfectivoCentavos: 0, ticketsEfectivo: 0,
    gastosRegistrados: 0, gastosCancelados: 0, contadoCentavos: 10000, retiroBancoCentavos: 0, ajusteSaldoCentavos: 0, observaciones: null, cerradoPor: { id: 'u3', nombre: 'super.norte' }, cerradoEn: `${CORTE}T23:00:00.000Z`, ajuste: null,
  }]
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page).toHaveURL('/')
  return api
}

/** El aviso completo a la vista sin desplazarse, y sin una barra encima. */
async function aLaVista(alerta: Locator) {
  await expect(alerta).toBeInViewport({ ratio: 1 })
  expect(await alerta.evaluate((e) => {
    const r = e.getBoundingClientRect()
    return [r.top + 2, r.bottom - 2].every((y) => e.contains(document.elementFromPoint(r.left + r.width / 2, y)))
  })).toBe(true)
}

async function revisar(page: Page, nombre: string) {
  await quieto(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  expect(r.violations.filter((v) => (v.impact === 'serious' || v.impact === 'critical') && v.id !== 'scrollable-region-focusable').map((v) => [v.id, v.nodes[0]?.html])).toEqual([])
  const carpeta = process.env.CAPTURAS_079
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}-${page.viewportSize()!.width}.png` })
}

for (const ancho of [360, 1180, 1366]) {
  test.describe(`SCRUM-79 a ${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: ancho === 360 ? 740 : 768 } })

    for (const usuario of ['admin.demo', 'super.norte', 'caja.norte']) {
      test(`gasto: ${usuario} (frames 11a y 11b)`, async ({ page }) => {
        const api = await entrar(page, usuario)
        await page.goto('/corte')
        await page.getByRole('button', { name: 'Agregar gasto' }).click()
        const v = page.getByRole('dialog', { name: 'Agregar gasto' })
        await v.getByLabel('Monto').fill('3000')
        await v.getByLabel('Concepto').fill('Reparación del portón')
        await v.getByRole('button', { name: 'Agregar gasto' }).click()
        const alerta = v.getByRole('alert')
        await expect(alerta).toBeFocused()
        await expect(alerta).toContainText('No hay suficiente efectivo en la caja para este gasto.')
        await expect(alerta).toContainText('Un administrador puede meter dinero con «Meter o quitar dinero hoy».')
        if (usuario === 'caja.norte') await expect(alerta).not.toContainText('$')
        else await expect(alerta).toContainText('Hay $100.00 en efectivo.')
        const enlace = alerta.getByRole('link', { name: /^Ir al corte del vie 4 dic 2026/ })
        await expect(enlace).toHaveCount(usuario === 'admin.demo' ? 1 : 0)
        await expect(v.getByLabel('Monto')).toHaveValue('$3,000.00')
        await expect(v.getByLabel('Concepto')).toHaveValue('Reparación del portón')
        await revisar(page, `11-gasto-${usuario.split('.')[0]}`)
        if (usuario === 'admin.demo') {
          // Se abre aparte: la ventana sigue con lo escrito y basta con volver a intentar.
          const [otra] = await Promise.all([page.waitForEvent('popup'), enlace.click()])
          expect(otra.url()).toContain(`/corte?dia=${CORTE}`)
          await otra.close()
        }
        api.enCaja = { centavos: 300000, cierreFecha: CORTE }
        await v.getByRole('button', { name: 'Agregar gasto' }).click()
        await expect(v).toHaveCount(0)
        expect(api.gastos.map((g) => [g.montoCentavos, g.concepto])).toEqual([[300000, 'Reparación del portón']])
      })
    }

    test('anular con devolución: se cambia a transferencia sin volver a escribir el motivo', async ({ page }) => {
      const api = await entrar(page, 'admin.demo', (a) => { a.enCaja = { centavos: 5000, cierreFecha: CORTE } })
      await page.goto('/ticket/t0')
      await page.getByRole('button', { name: 'Anular ticket', exact: true }).click()
      const f = page.getByRole('region', { name: 'Anular el ticket 100' })
      await f.getByRole('radio', { name: 'Sí' }).check()
      await f.getByRole('radio', { name: 'Efectivo' }).click()
      await f.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill('Se cobró al titular equivocado')
      await f.getByRole('button', { name: /^Anular y devolver/ }).click()
      await expect(f.getByRole('alert')).toContainText('No se anuló el ticket.')
      await expect(f.getByRole('alert')).toContainText('Hay $50.00 en efectivo. Devuélvela por transferencia')
      await expect(f.getByRole('alert').getByRole('link')).toHaveAttribute('href', `/corte?dia=${CORTE}`)
      await expect(f.getByRole('alert')).toContainText('Se abre en otra pestaña. Lo que escribiste se queda aquí.')
      await aLaVista(f.getByRole('alert'))
      await revisar(page, '11-anular')
      await f.getByRole('radio', { name: 'Transferencia' }).click()
      await f.getByRole('button', { name: /^Anular y devolver/ }).click()
      await expect(page.getByRole('note', { name: 'ANULADO' })).toBeVisible()
      expect(api.anulaciones).toHaveLength(2)
    })

    test('suspender con reembolso: sigue el motivo y pasa por transferencia', async ({ page }) => {
      const api = await entrar(page, 'admin.demo', PAGADO)
      await page.goto('/titular/maria')
      await page.getByRole('button', { name: 'Suspender el TAG 10000001' }).click()
      const d = page.getByRole('dialog', { name: 'Suspender el TAG 10000001' })
      await d.getByRole('textbox', { name: 'Justificación (obligatoria)' }).fill('Vendió el coche')
      await d.getByRole('button', { name: /^Suspender y reembolsar/ }).click()
      await expect(d.getByRole('alert')).toContainText('No se suspendió el TAG ni se reembolsó nada.')
      await expect(d.getByRole('alert')).toContainText('Hay $100.00 en efectivo.')
      await expect(d.getByRole('textbox', { name: 'Justificación (obligatoria)' })).toHaveValue('Vendió el coche')
      await aLaVista(d.getByRole('alert'))
      await revisar(page, '11-suspender')
      await d.getByRole('radio', { name: 'Transferencia' }).click()
      await d.getByRole('button', { name: /^Suspender y reembolsar/ }).click()
      await expect(d).toHaveCount(0)
      expect(api.reembolsos).toHaveLength(1)
    })
  })
}

for (const ancho of [360, 1366]) test(`aprobar una suspensión a ${ancho}: la solicitud sigue en la lista y se aprueba por transferencia`, async ({ page }) => {
  await page.setViewportSize({ width: ancho, height: ancho === 360 ? 740 : 768 })
  const api = await entrar(page, 'super.norte', PAGADO)
  api.suspensiones.push({ ...SUSPENSION })
  await page.goto('/solicitudes')
  const detalle = page.getByRole('region', { name: 'Detalle de la solicitud' })
  await detalle.getByRole('button', { name: /^Aprobar/ }).click()
  await expect(detalle.getByRole('alert')).toContainText('Hay $100.00 en efectivo.')
  await expect(detalle.getByRole('alert').getByRole('link')).toHaveCount(0)
  await expect(page.getByRole('listbox', { name: 'Solicitudes pendientes' }).getByRole('option')).toHaveCount(1)
  await aLaVista(detalle.getByRole('alert'))
  await revisar(page, '11-solicitud')
  await detalle.getByRole('radio', { name: 'Transferencia' }).click()
  await detalle.getByRole('button', { name: /^Aprobar/ }).click()
  await expect(page.getByRole('listbox', { name: 'Solicitudes pendientes' })).toHaveCount(0)
  expect(api.reembolsos).toHaveLength(1)
})

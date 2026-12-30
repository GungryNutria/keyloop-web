import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'
import { quieto } from './quieto'

// Spec 006 (AC-4, AC-5): descuento libre en el cobro, aviso en la confirmación, solicitud en la bandeja y sin la pestaña
// Descuentos. API simulada: María Ejemplo debe 10000001 ($90.00, 1 mes) y 10000002 ($270.00, 3 meses); total $360.00.
// Con CAPTURAS_006=<carpeta> guarda las capturas de cada pantalla.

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

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_006
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: false })
}

const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
const total = (page: Page) => talon(page).getByRole('status')
const dialogo = (page: Page) => page.getByRole('dialog')
const grupoDescuento = (page: Page) => page.getByRole('group', { name: 'Descuento' })

async function abrirCobro(page: Page) {
  await page.goto('/titular/maria/cobrar')
  await expect(total(page)).toHaveText('$360.00')
}

test.describe('Spec 006: descuento libre en el cobro', () => {
  test('AC-5: descuento por TAG, total actualizado y la confirmación avisa la solicitud', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await abrirCobro(page)
    await expect(page.getByRole('combobox', { name: /Descuento/ })).toHaveCount(0) // sin el selector de catálogo
    await captura(page, '01-cobro-boton')
    await grupoDescuento(page).getByRole('button', { name: /^Agregar descuento/ }).click()
    await expect(dialogo(page).getByRole('heading', { name: 'Agregar descuento' })).toBeVisible()
    await expect(dialogo(page).getByLabel('Monto del descuento')).toBeFocused()
    await dialogo(page).getByRole('button', { name: 'Por TAG' }).click()
    await dialogo(page).getByLabel('Monto para cada TAG').fill('50')
    await expect(dialogo(page).getByLabel('Descuento para 10000001')).toHaveValue('$50.00')
    await expect(dialogo(page).getByLabel('Descuento para 10000002')).toHaveValue('$50.00')
    await dialogo(page).getByLabel('Descuento para 10000002').fill('30')
    await expect(dialogo(page).getByText('Cobra $270.00')).toBeVisible()
    await dialogo(page).getByLabel('Justificación (obligatoria)').fill('Descuento por mantenimiento de la pluma')
    await expect(dialogo(page)).toContainText('39/300')
    await expect(dialogo(page).getByRole('note')).toContainText('Se generará una solicitud de descuento para revisión.')
    await expect(dialogo(page).getByRole('status')).toContainText('Descuento en 2 TAGs')
    await expect(dialogo(page).getByRole('status')).toContainText('−$80.00')
    await captura(page, '03-dialogo-por-tag')
    await sinViolacionesGraves(page)
    await dialogo(page).getByRole('button', { name: 'Aplicar descuento' }).click()
    await expect(dialogo(page)).toHaveCount(0)

    await expect(total(page)).toHaveText('$280.00')
    await expect(talon(page)).toContainText('Descuento por TAG (2)')
    await expect(talon(page)).toContainText('−$80.00')
    await expect(talon(page)).toContainText('Al confirmar se envía a revisión.')
    await expect(grupoDescuento(page)).toContainText('por TAG: 10000001, 10000002')
    await expect(grupoDescuento(page).getByRole('button', { name: /^Editar descuento/ })).toBeVisible()
    await captura(page, '05-cobro-con-descuento')

    await elegirMetodo(page)
    await talon(page).getByRole('button', { name: 'Confirmar' }).click()
    await expect(page).toHaveURL(/\/ticket\/t1$/)
    expect((api.tickets[0] as { descuento: unknown }).descuento).toEqual({
      alcance: 'tags', motivo: 'Descuento por mantenimiento de la pluma',
      tags: [{ tagId: 'tm1', montoCentavos: 5000 }, { tagId: 'tm2', montoCentavos: 3000 }],
    })
    const aviso = page.locator('#aviso-descuento')
    await expect(aviso).toContainText('Se envió la solicitud de descuento a revisión.')
    await expect(aviso).toContainText('con el descuento de $80.00')
    await expect(page.getByRole('button', { name: /^Siguiente/ })).toHaveAttribute('aria-describedby', 'aviso-descuento')
    const ticket = page.getByRole('region', { name: 'Ticket 101' })
    await expect(ticket).toContainText('TAG 10000002 · Mensualidades sep–nov 2026 (3)')
    await expect(ticket).toContainText('Descuento−$80.00')
    await expect(ticket).toContainText('Total$280.00')
    await captura(page, '09-confirmacion')
    await sinViolacionesGraves(page)
  })

  test('Alt S abre el diálogo; lo obligatorio se valida en el cliente y el 422 DESCUENTO_EXCEDE va bajo Monto', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await abrirCobro(page)
    await page.keyboard.press('Alt+KeyS')
    await expect(dialogo(page).getByRole('heading', { name: 'Agregar descuento' })).toBeVisible()
    await dialogo(page).getByRole('button', { name: 'Aplicar descuento' }).click()
    await expect(dialogo(page)).toContainText('Escribe el monto del descuento.')
    await expect(dialogo(page)).toContainText('Escribe la justificación del descuento.')
    await expect(dialogo(page).getByLabel('Monto del descuento')).toBeFocused()
    const pedidas = api.peticiones.filter((p) => p.endsWith('/cobro/vista-previa')).length
    await dialogo(page).getByLabel('Monto del descuento').fill('400')
    await dialogo(page).getByLabel('Justificación (obligatoria)').fill('Convenio')
    await dialogo(page).getByRole('button', { name: 'Aplicar descuento' }).click()
    await expect(dialogo(page)).toContainText('Máximo $359.99. El descuento no puede pasar de lo que se cobra antes de IVA ni dejar el total en $0.')
    await expect(dialogo(page).getByLabel('Monto del descuento')).toBeFocused()
    expect(api.peticiones.filter((p) => p.endsWith('/cobro/vista-previa')).length).toBeGreaterThan(pedidas)
    await captura(page, '04-dialogo-errores')
    await page.keyboard.press('Escape')
    await expect(dialogo(page)).toHaveCount(0)
    await expect(total(page)).toHaveText('$360.00')
  })

  test('por TAG: el 422 de un TAG del alta (tagIndiceAlta) va bajo el campo de ese TAG', async ({ page }) => {
    await entrar(page, 'caja.norte')
    await abrirCobro(page)
    await page.getByRole('group', { name: 'Extras' }).getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    await page.getByLabel('Número del TAG nuevo (8 dígitos)').fill('10000888')
    await expect(talon(page)).toContainText('TAG nuevo 10000888')
    await grupoDescuento(page).getByRole('button', { name: /^Agregar descuento/ }).click()
    await dialogo(page).getByRole('button', { name: 'Por TAG' }).click()
    await dialogo(page).getByLabel('Monto para cada TAG').fill('50')
    await dialogo(page).getByLabel('Descuento para 10000888').fill('95')
    await dialogo(page).getByLabel('Justificación (obligatoria)').fill('Convenio')
    await dialogo(page).getByRole('button', { name: 'Aplicar descuento' }).click()
    const campo = dialogo(page).getByLabel('Descuento para 10000888')
    await expect(campo).toBeFocused()
    await expect(dialogo(page)).toContainText('Máximo $90.00. El descuento del TAG pasa de lo que paga ese TAG.')
    await expect(campo).toHaveAttribute('aria-invalid', 'true')
    await expect(dialogo(page).getByLabel('Descuento para 10000001')).toHaveAttribute('aria-invalid', 'false')
  })

  test('si un cambio del cobro deja el descuento arriba del tope, el talón avisa y Confirmar se deshabilita; Quitar lo resuelve', async ({ page }) => {
    await entrar(page, 'caja.norte')
    await abrirCobro(page)
    await grupoDescuento(page).getByRole('button', { name: /^Agregar descuento/ }).click()
    await dialogo(page).getByLabel('Monto del descuento').fill('300')
    await dialogo(page).getByLabel('Justificación (obligatoria)').fill('Convenio')
    await dialogo(page).getByRole('button', { name: 'Aplicar descuento' }).click()
    await expect(total(page)).toHaveText('$60.00')
    await expect(talon(page)).toContainText('Descuento del total')
    await page.getByRole('button', { name: 'Quitar el TAG 10000002 del ticket' }).click()
    await expect(talon(page).getByRole('alert')).toHaveText('El descuento ya pasa del máximo ($89.99) con los cambios del cobro. Edita o quita el descuento.')
    await expect(talon(page).getByRole('button', { name: 'Confirmar' })).toBeDisabled()
    // Mockup 06: los renglones de lo que se cobra siguen a la vista (ya sin 10000002) y el total queda sin valor.
    await expect(talon(page)).toContainText('TAG 10000001 · Mensualidad nov 2026')
    await expect(talon(page)).not.toContainText('10000002')
    await expect(page.getByRole('group', { name: 'TAG 10000001' })).toContainText('$90.00')
    await expect(total(page)).toHaveText('—')
    await captura(page, '06-descuento-excede')
    await talon(page).getByRole('button', { name: 'Quitar el descuento' }).click()
    await expect(talon(page).getByRole('alert')).toHaveCount(0)
    await expect(total(page)).toHaveText('$90.00')
    await expect(grupoDescuento(page).getByRole('button', { name: /^Agregar descuento/ })).toBeFocused()
  })
})

test.describe('Spec 006: solicitud descuento_libre en la bandeja', () => {
  test('AC-5: "Descuento de $X · ticket N" con alcance, TAGs, justificación y Aprobar habilitado', async ({ page }) => {
    const api = await entrar(page, 'super.norte', (a) => { a.tipoSolicitud = 'descuento_libre' })
    await page.goto('/solicitudes')
    await expect(page.getByRole('option', { name: /Descuento de \$50\.00 · ticket 100/ })).toContainText('Cobró caja.norte')
    const detalle = page.getByRole('region', { name: 'Detalle de la solicitud' })
    await expect(detalle.getByRole('heading', { name: 'Descuento de $50.00 · ticket 100' })).toBeVisible()
    for (const texto of ['Alcance', 'Por TAG', 'TAGs', '10000001 · Mensualidad', '−$50.00', 'Justificación', 'Convenio de pago puntual', 'Cobró']) await expect(detalle).toContainText(texto)
    await expect(detalle).not.toContainText('El descuento libre llega en una fase posterior.')
    await expect(detalle).toContainText('Al aprobar: queda revisado. Al rechazar: el cobro no cambia y queda como reporte rechazado.')
    await expect(page.getByRole('note')).toHaveCount(0)
    await captura(page, '11-solicitudes')
    await sinViolacionesGraves(page)
    await expect(detalle.getByRole('button', { name: /^Aprobar/ })).toBeEnabled()
    await detalle.getByRole('button', { name: /^Aprobar/ }).click()
    await expect.poll(() => api.aprobadas).toEqual(['s0'])
  })

  test('ticket anulado: marco en la lista y nota en el detalle; sigue aprobable', async ({ page }) => {
    await entrar(page, 'super.norte', (a) => { a.tipoSolicitud = 'descuento_libre'; a.t0Anulado = true })
    await page.goto('/solicitudes')
    await expect(page.getByRole('option', { name: /Descuento de \$50\.00/ })).toContainText('TICKET ANULADO')
    const detalle = page.getByRole('region', { name: 'Detalle de la solicitud' })
    await expect(detalle.getByRole('note')).toContainText('Ticket anulado')
    await expect(detalle.getByRole('note')).toContainText('La solicitud sigue pendiente para dejar registro del descuento.')
    await expect(detalle.getByRole('button', { name: /^Aprobar/ })).toBeEnabled()
    await captura(page, '12-solicitudes-anulado')
    await sinViolacionesGraves(page)
  })
})

test('AC-4: Configuración sin pestaña Descuentos; /configuracion/descuentos lleva a Precios', async ({ page }) => {
  await entrar(page, 'admin.demo')
  await page.goto('/configuracion/descuentos')
  await expect(page).toHaveURL(/\/configuracion\/precios$/)
  await expect(page.getByRole('heading', { name: 'Configuración · Precios' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Descuentos' })).toHaveCount(0)
  await page.goto('/configuracion/privadas')
  await page.getByRole('button', { name: 'Nueva privada' }).click()
  await expect(page.getByText(/Precios, tasa de IVA, ciclos escolares, meses de gracia/)).toBeVisible()
  await captura(page, '14-configuracion')
})

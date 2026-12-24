import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'

// Spec 008 (AC-12): cobro por casa. Contrato: keyloop-api@cff8a1e. En la privada por casa, la casa UNO-A-101 (María Ejemplo y
// Jorge Muestra) paga una cuota que cubre sus TAGs. Con CAPTURAS_008=<carpeta> guarda capturas con los nombres de las maquetas
// de docs/diseno/008/.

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

const porCasa = (api: ApiFalsa) => { api.modalidad = 'por_unidad' }

async function sinViolacionesGraves(page: Page) {
  // axe mide colores: a media transición (fondo del botón entrando) da falsos "color-contrast"; se espera a que terminen.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'))
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_008
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: true })
}

const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
const cuota = (page: Page) => page.getByRole('group', { name: 'Cuota de la casa UNO-A-101' })
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })
/** El talón ya calculó (sin "Calculando total"): axe no ve Confirmar deshabilitado a medio cálculo (napkin). */
const calculado = async (page: Page) => {
  await expect(talon(page).locator('[aria-busy="false"]')).toHaveCount(1)
  await elegirMetodo(page)
  await expect(confirmar(page)).toBeEnabled()
}

test.describe('Configuración (spec 008, pantallas 1 a 3)', () => {
  test('Cobranza: la confirmación a Por casa muestra el impacto (P-13) y el PATCH lleva solo la modalidad', async ({ page }) => {
    const api = await entrar(page, 'admin.demo')
    await page.goto('/configuracion/cobranza')
    const panel = page.getByRole('region', { name: 'Modalidad de cobro' })
    await expect(panel.getByRole('radiogroup', { name: 'Modalidad de cobro' })).toBeVisible()
    await expect(panel.getByRole('radio', { name: /^Por TAG/ })).toBeChecked()
    // Sin cambio pendiente no hay "Revisar cambio" de la modalidad (el de Cobranza sigue siendo el único).
    await expect(panel.getByRole('button', { name: 'Revisar cambio' })).toHaveCount(0)
    await captura(page, '01-cobranza-modalidad-1366')

    await panel.getByRole('radio', { name: /^Por casa/ }).check()
    await panel.getByRole('button', { name: 'Revisar cambio' }).click()
    const confirmacion = page.getByRole('region', { name: 'Confirmar cambio: modalidad de cobro de Por TAG a Por casa' })
    await expect(confirmacion.getByRole('note')).toContainText('12 casas tienen TAGs con pagos distintos; cada casa arrancará con el más reciente.')
    await expect(confirmacion).toContainText('Cuota mensual por casa: $600.00 (en Precios)')
    await expect(confirmacion.getByRole('button', { name: 'Volver' })).toBeFocused()
    expect(api.peticiones).toContain('GET /api/v1/configuracion/modalidad/impacto')
    expect(api.parchesConfig).toEqual([])
    await sinViolacionesGraves(page)
    await captura(page, '02-cobranza-confirmar-por-casa-1366')

    await confirmacion.getByRole('button', { name: /^Guardar/ }).click()
    await expect(page.getByText('Modalidad de cobro guardada: Por casa. Solo cambia esta privada.')).toBeVisible()
    expect(api.parchesConfig).toEqual([{ modalidadCobro: 'por_unidad' }])
    await expect(confirmacion).toHaveCount(0)
    await expect(panel.getByRole('radio', { name: /^Por casa/ })).toBeChecked()
  })

  test('Cobranza: sin casas disparejas y cuota en $0.00; el regreso a Por TAG conserva lo pagado', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { a.impacto = { casas: 5, casasDisparejas: 0 }; a.cuotaCasa = 0 })
    await page.goto('/configuracion/cobranza')
    const panel = page.getByRole('region', { name: 'Modalidad de cobro' })
    await panel.getByRole('radio', { name: /^Por casa/ }).check()
    await panel.getByRole('button', { name: 'Revisar cambio' }).click()
    const confirmacion = page.getByRole('region', { name: /^Confirmar cambio: modalidad de cobro/ })
    await expect(confirmacion.getByRole('note')).toContainText('Cada casa arranca pagada hasta el mes de sus TAGs.')
    await expect(confirmacion).toContainText('Cuota mensual por casa: $0.00. Captúrala en Precios antes de cobrar.')
    await captura(page, '03-cobranza-confirmar-sin-disparejas-1366')
    await confirmacion.getByRole('button', { name: /^Guardar/ }).click()
    await expect(page.getByText('Modalidad de cobro guardada: Por casa.', { exact: false })).toBeVisible()

    await panel.getByRole('radio', { name: /^Por TAG/ }).check()
    await panel.getByRole('button', { name: 'Revisar cambio' }).click()
    const regreso = page.getByRole('region', { name: 'Confirmar cambio: modalidad de cobro de Por casa a Por TAG' })
    await expect(regreso.getByRole('note')).toContainText('Cada TAG conserva lo pagado de su casa.')
    await captura(page, '04-cobranza-confirmar-regreso-por-tag-1366')
    await regreso.getByRole('button', { name: /^Guardar/ }).click()
    await expect(page.getByText('Modalidad de cobro guardada: Por TAG. Solo cambia esta privada.')).toBeVisible()
    expect(api.parchesConfig).toEqual([{ modalidadCobro: 'por_unidad' }, { modalidadCobro: 'por_tag' }])
  })

  test('Nueva privada Por casa: el POST lleva la modalidad y el resumen la dice', async ({ page }) => {
    const api = await entrar(page, 'admin.demo')
    await page.goto('/configuracion/privadas')
    await page.getByRole('button', { name: 'Nueva privada' }).click()
    await page.getByLabel('Nombre de la privada').fill('Demo Oriente')
    await page.getByLabel('Organización para la carga al panel').fill('ORG-ORIENTE')
    await page.getByRole('radiogroup', { name: 'Modalidad de cobro' }).getByRole('radio', { name: /^Por casa/ }).check()
    await expect(page.getByText('Con Por casa, captura la cuota mensual por casa en Precios antes de cobrar.')).toBeVisible()
    await captura(page, '07-nueva-privada-por-casa-1366')
    await page.getByRole('button', { name: 'Ver resumen' }).click()
    await expect(page.getByRole('region', { name: 'Resumen antes de guardar' })).toContainText('Demo Oriente · ORG-ORIENTE · folio inicial 1 · Por casa')
    await sinViolacionesGraves(page)
    await page.getByRole('region', { name: 'Resumen antes de guardar' }).getByRole('button', { name: /^Guardar/ }).click()
    await expect.poll(() => api.altasPrivada).toEqual([{ nombre: 'Demo Oriente', organizacionCarga: 'ORG-ORIENTE', zonaHoraria: 'America/Monterrey', folioInicial: 1, modalidadCobro: 'por_unidad' }])
  })

  test('Precios en privada por casa: "Cuota mensual por casa" va primero, con su ayuda', async ({ page }) => {
    await entrar(page, 'admin.demo', porCasa)
    await page.goto('/configuracion/precios')
    await expect(page.getByText('Esta privada cobra por casa: la cuota de cada casa cubre los TAGs de sus residentes.')).toBeVisible()
    const campos = page.getByRole('region', { name: 'Precios por tipo de titular y esquema' }).getByRole('textbox')
    await expect(campos.first()).toHaveAccessibleName('Cuota mensual por casa')
    await expect(campos.first()).toHaveValue('$600.00')
    await expect(page.getByText('Una sola cuota para todas las casas.')).toBeVisible()
    await expect(page.getByText('En una casa, un TAG nuevo cobra solo este plástico.')).toBeVisible()
    await sinViolacionesGraves(page)
    await captura(page, '09-precios-por-casa-1366')
  })
})

test.describe('Cobro, Confirmación y fichas (spec 008, pantallas 4 a 6)', () => {
  test('cuota de la casa con meses, TAGs cubiertos sin meses y plástico: el borrador lleva cuotaCasa y la Confirmación la casa', async ({ page }) => {
    const api = await entrar(page, 'caja.norte', porCasa)
    await page.goto('/titular/maria/cobrar')
    await expect(cuota(page)).toBeVisible()
    await expect(page.getByText('Un ticket es de un solo titular. Ya trae la cuota de su casa con los meses propuestos.')).toBeVisible()
    // TAGs cubiertos solo informativos: sin tarjeta ni meses propios (D-5); el de Jorge sin Reponer.
    const cubiertos = cuota(page).getByRole('list', { name: 'TAGs cubiertos (3)' })
    await expect(cubiertos.getByRole('listitem')).toHaveCount(3)
    await expect(cubiertos.getByText('Cubierto por la casa')).toHaveCount(3)
    await expect(cubiertos.getByRole('listitem').nth(2)).toContainText('Kia Rio · JMR-552 · de Jorge Muestra')
    await expect(cubiertos.getByRole('listitem').nth(2).getByRole('button', { name: 'Reponer' })).toHaveCount(0)
    await expect(page.getByRole('group', { name: /^Meses de 1000000/ })).toHaveCount(0)
    await expect(page.getByRole('group', { name: 'TAG 10000001' })).toHaveCount(0)
    // Sin anualidad (P-10): 1 · 3 · 6 · 12.
    await expect(cuota(page).getByRole('group', { name: 'Atajos de meses de la cuota de la casa' }).getByRole('button')).toHaveText(['1', '3', '6', '12'])
    await cuota(page).getByRole('group', { name: 'Atajos de meses de la cuota de la casa' }).getByRole('button', { name: '3' }).click()
    await expect(cuota(page)).toContainText('dic 2026 a feb 2027 · Pagado hasta feb 2027')

    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    const nuevo = page.getByRole('group', { name: 'TAG nuevo 1', exact: true })
    await nuevo.getByLabel('Número del TAG nuevo (8 dígitos)').fill('10000999')
    await expect(nuevo.getByRole('group', { name: /^Meses de/ })).toHaveCount(0)
    await expect(nuevo.getByText('Cubierto por la casa')).toBeVisible()
    await expect(nuevo).toContainText('Se cobra solo el plástico. Nace pagado hasta feb 2027 con su casa y entra en la siguiente carga.')
    await expect(talon(page)).toContainText('3 cuotas de la casa UNO-A-101')
    await expect(talon(page)).toContainText('Casa pagada hasta feb 2027 · Al corriente · 3 TAGs al corriente')
    await expect(talon(page)).toContainText('TAG nuevo 10000999')
    await expect(talon(page)).toContainText('Plástico · cubierto por la casa')
    await expect(talon(page).getByRole('status', { name: 'Total $2,000.00' })).toBeVisible()
    await calculado(page)
    // El borrador: la cuota de la casa (sin mensualidad por TAG de los cubiertos, R-4) y el plástico como extra.
    expect(api.borradores.at(-1)).toEqual({
      titularId: 'maria', alta: { tags: [{ numero: '10000999' }] }, metodo: 'efectivo', renglones: [], extras: { nuevoTag: 1 }, cuotaCasa: { desde: '2026-12', meses: 3 },
    })
    expect(api.borradores.every((b) => (b.renglones as unknown[]).length === 0)).toBe(true)
    await sinViolacionesGraves(page)
    await captura(page, '12-cobro-casa-tag-nuevo-1366')

    await elegirMetodo(page)
    await confirmar(page).click()
    await expect(page).toHaveURL(/\/ticket\/t1/)
    expect(api.tickets).toEqual([{
      titularId: 'maria', alta: { tags: [{ numero: '10000999' }] }, metodo: 'efectivo', renglones: [], extras: { nuevoTag: 1 }, cuotaCasa: { desde: '2026-12', meses: 3 }, totalEsperadoCentavos: 200000,
    }])
    const ticket = page.getByRole('region', { name: 'Ticket 101' })
    await expect(ticket).toContainText('3 cuotas de la casa UNO-A-101 · dic 2026–feb 2027')
    await expect(ticket).toContainText('Casa: pagado hasta nov 2026 → feb 2027 · ahora')
    await expect(ticket).toContainText('Plástico · cubierto por la casa')
    const tagsCasa = ticket.getByRole('list', { name: 'TAGs al corriente con la casa (4)' })
    await expect(tagsCasa.getByRole('listitem')).toHaveCount(4)
    await expect(tagsCasa.getByRole('listitem').nth(0)).toContainText('Pagado hasta feb 2027 · sigue en la carga')
    await expect(tagsCasa.getByRole('listitem').nth(2)).toContainText('de Jorge Muestra')
    await expect(tagsCasa.getByRole('listitem').nth(3)).toContainText('10000999nuevo')
    await expect(tagsCasa.getByRole('listitem').nth(3)).toContainText('Pagado hasta feb 2027 · entra en la siguiente carga')
    await expect(ticket.getByRole('region', { name: 'Qué pasó con cada TAG' })).toHaveCount(0)
    await sinViolacionesGraves(page)
    await captura(page, '18-confirmacion-casa-1366')
  })

  test('P-6: casa sin pagos con TAG nuevo exige 1 mes; "−" y Quitar se deshabilitan y lo explica la nota', async ({ page }) => {
    const api = await entrar(page, 'caja.norte', (a) => { porCasa(a); a.pagadoCasa = null })
    await page.goto('/titular/maria/cobrar')
    await expect(cuota(page).getByRole('button', { name: 'Un mes menos de cuota' })).toBeDisabled()
    await expect(cuota(page).getByRole('button', { name: 'Quitar la cuota de la casa del ticket' })).toBeEnabled()
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    await page.getByRole('group', { name: 'TAG nuevo 1', exact: true }).getByLabel('Número del TAG nuevo (8 dígitos)').fill('10000999')
    const nota = cuota(page).getByRole('note')
    await expect(nota).toHaveText('La casa todavía no tiene pagos: con un TAG nuevo se cobra al menos 1 mes de cuota.')
    const quitar = cuota(page).getByRole('button', { name: 'Quitar la cuota de la casa del ticket' })
    await expect(quitar).toBeDisabled()
    await expect(quitar).toHaveAccessibleDescription(/La casa todavía no tiene pagos/)
    await expect(cuota(page).getByRole('button', { name: 'Un mes menos de cuota' })).toHaveAccessibleDescription(/La casa todavía no tiene pagos/)
    await calculado(page)
    expect(api.borradores.at(-1)).toMatchObject({ cuotaCasa: { meses: 1 }, extras: { nuevoTag: 1 } })
    await sinViolacionesGraves(page)
    await captura(page, '13-cobro-casa-sin-pagos-p6-1366')

    await page.getByRole('button', { name: 'Quitar el TAG nuevo 1 del ticket' }).click()
    await expect(nota).toHaveCount(0)
    await expect(quitar).toBeEnabled()
  })

  test('Agregar TAG con la casa al corriente: la cuota no se cobra por omisión y "Cobrar meses de cuota" la agrega', async ({ page }) => {
    const api = await entrar(page, 'caja.norte', (a) => { porCasa(a); a.pagadoCasa = '2026-12' })
    await page.goto('/titular/maria/agregar-tag')
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill('10000999')
    await page.getByRole('button', { name: /^Cobrar/ }).click()
    await expect(page.getByText('Un ticket es de un solo titular. Su casa está al corriente: este ticket cobra solo lo que agregues.')).toBeVisible()
    await expect(cuota(page)).toContainText('Pagado hasta dic 2026. No se cobra cuota en este ticket.')
    await calculado(page)
    expect(api.borradores.at(-1)).toEqual({ titularId: 'maria', alta: { tags: [{ numero: '10000999' }] }, metodo: 'efectivo', renglones: [], extras: { nuevoTag: 1 } })
    await captura(page, '14-cobro-solo-plastico-1366')
    await cuota(page).getByRole('button', { name: 'Cobrar meses de cuota' }).click()
    await expect(cuota(page).getByRole('button', { name: 'Un mes más de cuota' })).toBeFocused()
    await calculado(page)
    expect(api.borradores.at(-1)).toMatchObject({ cuotaCasa: { meses: 1 } })
  })

  test('P-7 (review F-1): solo el plástico con la casa en SUSPENDER; la Confirmación dice que el TAG no entra en la carga', async ({ page }) => {
    const api = await entrar(page, 'caja.norte', (a) => { porCasa(a); a.pagadoCasa = '2026-10' })
    await page.goto('/titular/maria/agregar-tag')
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill('10000999')
    await page.getByRole('button', { name: /^Cobrar/ }).click()
    // La casa debe: el ticket propone su cuota; el cajero la quita y cobra solo el plástico.
    await cuota(page).getByRole('button', { name: 'Quitar la cuota de la casa del ticket' }).click()
    await calculado(page)
    expect(api.borradores.at(-1)).not.toHaveProperty('cuotaCasa')
    await elegirMetodo(page)
    await confirmar(page).click()
    await expect(page).toHaveURL(/\/ticket\//)
    const tags = page.getByRole('region', { name: 'Qué pasó con cada TAG' })
    await expect(tags).toContainText('10000999')
    await expect(tags).toContainText('Pagado hasta oct 2026 · no entra en la siguiente carga')
    await expect(tags).not.toContainText(' · entra en la siguiente carga')
    await sinViolacionesGraves(page)
  })

  test('Ficha del titular y Ficha de unidad: la cuota de la casa, a quién cubre y la etiqueta en cada TAG', async ({ page }) => {
    await entrar(page, 'caja.norte', porCasa)
    await page.goto('/titular/maria')
    const seccion = page.getByRole('region', { name: 'Cuota de la casa UNO-A-101' })
    await expect(seccion).toContainText('Al corriente')
    await expect(seccion).toContainText('nov 2026')
    await expect(seccion).toContainText('1 mes')
    await expect(seccion).toContainText('Sus TAGs entran en la carga')
    await expect(seccion).toContainText('Cubre 3 TAGs: 2 de María Ejemplo y 1 de Jorge Muestra. Al cobrar, la cuota se paga una vez para toda la casa.')
    const tabla = page.getByRole('table', { name: 'TAGs del titular' })
    await expect(tabla.getByText('Cubierto por la casa')).toHaveCount(2)
    await expect(tabla.getByRole('img', { name: /^Pagado hasta/ })).toHaveCount(0)
    await sinViolacionesGraves(page)
    await captura(page, '20-ficha-titular-casa-1366')

    await seccion.getByRole('link', { name: 'Ver la casa UNO-A-101' }).click()
    await expect(page).toHaveURL('/unidad/u101')
    const casa = page.getByRole('region', { name: 'Cuota de la casa' })
    await expect(casa).toContainText('Cubre 3 TAGs: 2 de María Ejemplo y 1 de Jorge Muestra. Se cobra desde la ficha de cualquiera de sus residentes.')
    await expect(page.getByText('Cubierto por la casa')).toHaveCount(3)
    await expect(page.getByText('Sin cobro', { exact: true })).toHaveCount(1)
    await sinViolacionesGraves(page)
    await captura(page, '22-ficha-unidad-casa-1366')
  })
})

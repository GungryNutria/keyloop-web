import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'
import { quieto } from './quieto'
import { conColonias, elegirDomicilio } from './domicilios-falsos'

// SPEC 005, T-3 (AC-10, R-9): el administrador cambia el tipo del titular desde "Más acciones"; el diálogo pide unidad
// y teléfono según el destino, avisa qué cambia y la Ficha muestra el tipo nuevo y el adeudo anterior. API simulada.

const MOTIVO = 'Ahora es guardia de la caseta norte.'

async function entrar(page: Page, usuario = 'admin.demo', ajustar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  ajustar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  // El administrador tiene varias privadas: elige la primera (Demo Norte).
  if (usuario === 'admin.demo') {
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
    await page.keyboard.press('Enter')
  }
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  return api
}

/** María con teléfono real: TAGs pagados hasta oct y ago 2026 (con hoy dic 2026, adeudos de 1 y 3 meses). */
const maria = (cambios: Record<string, unknown> = {}) => ({ ...fichaDeMaria(), celular: '5555550101', ...cambios })
/** Juan Prueba: visita programada con teléfono provisional, sin unidad y un TAG sin pagos ni cobro. */
const juan = () => ({
  ...fichaDeMaria(), id: 'juan', nombre: 'Juan Prueba', tipo: 'visita_programada', celular: null, telefonoProvisional: true, tenencia: null, unidad: null,
  tags: [{ ...(fichaDeMaria().tags as object[])[0], id: 'tj1', numero: '10000011', pagadoHasta: null, estadoCobranza: 'OK', mesesAtraso: 0, sinCobro: true }],
})

async function abrirFicha(page: Page, api: ApiFalsa, ficha: Record<string, unknown> = maria()) {
  api.titulares.set(String(ficha.id), ficha as never)
  await page.goto(`/titular/${String(ficha.id)}`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(String(ficha.nombre))
}

const masAcciones = (page: Page) => page.getByRole('button', { name: 'Más acciones del titular' })
const dialogo = (page: Page) => page.getByRole('dialog')
const tipoNuevo = (page: Page) => dialogo(page).getByRole('combobox', { name: 'Tipo nuevo' })
const queCambia = (page: Page) => dialogo(page).getByRole('region', { name: 'Qué cambia' })

async function abrirDialogo(page: Page) {
  await masAcciones(page).click()
  await page.getByRole('menuitem', { name: 'Cambiar tipo' }).click()
  await expect(dialogo(page)).toBeVisible()
}

async function elegirTipo(page: Page, tipo: string) {
  await tipoNuevo(page).click()
  await page.getByRole('option', { name: tipo, exact: true }).click()
}

async function sinViolacionesGraves(page: Page) {
  await quieto(page) // un diálogo a medio aparecer es translúcido
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

test.describe('AC-10: quién ve "Cambiar tipo"', () => {
  test('el administrador ve "Cambiar tipo", un separador y "Dar de baja" al final', async ({ page }) => {
    const api = await entrar(page)
    await abrirFicha(page, api)
    await masAcciones(page).click()
    const menu = page.getByRole('menu')
    await expect(menu.getByRole('menuitem')).toHaveText(['Cambiar tipo', 'Dar de baja'])
    await expect(menu.getByRole('separator')).toHaveCount(1)
    await sinViolacionesGraves(page)
  })

  test('el supervisor ve el menú solo con "Dar de baja"', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    await abrirFicha(page, api)
    await masAcciones(page).click()
    await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Dar de baja'])
    await expect(page.getByRole('menu').getByRole('separator')).toHaveCount(0)
  })

  test('el cajero no ve el menú', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await abrirFicha(page, api)
    await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0)
    await expect(masAcciones(page)).toHaveCount(0)
  })
})

test.describe('AC-10: diálogo "Cambiar tipo"', () => {
  test('el combobox no ofrece el tipo actual; sin elegir no hay "Qué cambia"; Esc cierra y el foco vuelve a "Más acciones"', async ({ page }) => {
    const api = await entrar(page)
    await abrirFicha(page, api)
    await abrirDialogo(page)
    await expect(dialogo(page).getByRole('heading', { name: 'Cambiar tipo de María Ejemplo' })).toBeVisible()
    await expect(dialogo(page)).toContainText('Tipo actual: Residente')
    await expect(tipoNuevo(page)).toBeFocused()
    await expect(tipoNuevo(page)).toContainText('Elige el tipo nuevo')
    await expect(dialogo(page)).toContainText('Al elegirlo verás qué datos pide y qué cambia en el cobro y en la carga al panel.')
    await expect(queCambia(page)).toHaveCount(0)
    await expect(dialogo(page)).toContainText('0 de 300')
    await sinViolacionesGraves(page)
    await tipoNuevo(page).click()
    await expect(page.getByRole('option')).toHaveText(['Proveedor', 'Escolar', 'Visita programada', 'Personal especial'])
    await page.keyboard.press('Escape')
    await expect(dialogo(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialogo(page)).toHaveCount(0)
    await expect(masAcciones(page)).toBeFocused()
    expect(api.conversiones).toEqual([])
  })

  test('residente → personal especial: qué cambia, motivo obligatorio, POST exacto y la Ficha con el tipo nuevo y el adeudo anterior', async ({ page }) => {
    const api = await entrar(page)
    await abrirFicha(page, api)
    await abrirDialogo(page)
    await elegirTipo(page, 'Personal especial')
    await expect(dialogo(page).getByLabel('Departamento o casa')).toHaveCount(0)
    await expect(dialogo(page).getByLabel('Teléfono')).toHaveCount(0)
    await expect(queCambia(page).getByRole('heading', { level: 3, name: 'Qué cambia' })).toBeVisible()
    await expect(queCambia(page)).toHaveAttribute('aria-live', 'polite')
    await expect(queCambia(page).getByRole('listitem')).toHaveText([
      'Sus 2 TAGs dejan de cobrarse desde hoy.',
      'Lo que debía antes de hoy queda visible en su ficha como adeudo anterior. No se cobra mientras sea Personal especial.',
      'Sus TAGs entran en la siguiente carga al panel aunque deban meses, ahora como Personal especial.',
      'Se quita el tipo de residente (Propietario).',
      'Lo pagado y los tickets emitidos no cambian.',
    ])
    await dialogo(page).getByRole('button', { name: 'Cambiar tipo' }).click()
    const motivo = dialogo(page).getByLabel('Motivo (obligatorio)')
    await expect(dialogo(page)).toContainText('Escribe el motivo del cambio.')
    await expect(motivo).toBeFocused()
    expect(api.conversiones).toEqual([])
    await motivo.fill(`  ${MOTIVO}`)
    await page.keyboard.press('Enter')
    await expect(dialogo(page)).toBeVisible()
    await expect(motivo).toHaveValue(`  ${MOTIVO}\n`)
    await expect(motivo).toHaveAttribute('maxlength', '300')
    await expect(dialogo(page)).toContainText(`${MOTIVO.length + 3} de 300`)
    await sinViolacionesGraves(page)
    await dialogo(page).getByRole('button', { name: 'Cambiar tipo' }).click()
    await expect(dialogo(page)).toHaveCount(0)
    expect(api.conversiones).toEqual([{ id: 'maria', cuerpo: { tipo: 'personal_especial', motivo: MOTIVO } }])
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('María Ejemplo · Personal especial')
    await expect(page.getByRole('status').filter({ hasText: 'Tipo cambiado' })).toBeVisible()
    await expect(masAcciones(page)).toBeFocused()
    const tabla = page.getByRole('table', { name: 'TAGs del titular' })
    await expect(tabla.getByRole('row', { name: /10000002/ })).toContainText('Adeudo anterior: sep–nov 2026 (3 meses)')
    await expect(tabla.getByRole('row', { name: /10000001/ })).toContainText('Adeudo anterior: nov 2026 (1 mes)')
    await expect(page.getByRole('region', { name: 'Datos' })).not.toContainText('Residente')
    await sinViolacionesGraves(page)
  })

  test('visita → residente: pide unidad, tipo de residente y teléfono; valida, y manda unidad, tenencia y celular limpio', async ({ page }) => {
    const api = await entrar(page)
    await abrirFicha(page, api, juan())
    await abrirDialogo(page)
    await expect(dialogo(page)).toContainText('Tipo actual: Visita programada')
    await elegirTipo(page, 'Residente')
    const unidad = dialogo(page).getByLabel('Departamento o casa')
    const telefono = dialogo(page).getByLabel('Teléfono')
    await expect(unidad).toBeVisible()
    await expect(dialogo(page).getByRole('combobox', { name: 'Tipo de residente (opcional)' })).toContainText('Sin indicar')
    await expect(dialogo(page)).toContainText('Residente pide teléfono y este titular no tiene uno real.')
    await expect(queCambia(page).getByRole('listitem')).toHaveText([
      'Su TAG empieza a cobrarse como Residente desde este mes.',
      'Como nunca ha pagado, sale de la siguiente carga al panel hasta que pague. En la carga pasa al grupo de Residente.',
    ])
    // Tipo de residente y teléfono, lado a lado a 1366.
    const a = (await dialogo(page).getByRole('combobox', { name: 'Tipo de residente (opcional)' }).boundingBox())!
    const b = (await telefono.boundingBox())!
    expect(Math.abs(a.y - b.y)).toBeLessThan(2)
    expect(b.x).toBeGreaterThan(a.x + a.width)

    await dialogo(page).getByLabel('Motivo (obligatorio)').fill('Compró la casa 102 de la torre A.')
    await dialogo(page).getByRole('button', { name: 'Cambiar tipo' }).click()
    await expect(dialogo(page)).toContainText('Falta elegir el domicilio.')
    await expect(dialogo(page)).toContainText('Escriba un teléfono de 10 dígitos')
    await expect(unidad).toBeFocused()
    await telefono.fill('0000000000')
    await dialogo(page).getByRole('button', { name: 'Cambiar tipo' }).click()
    await expect(dialogo(page)).toContainText('Escriba el teléfono real del titular')
    await sinViolacionesGraves(page)

    // Esc con la lista abierta la cierra sin cerrar el diálogo.
    await unidad.fill('zzz')
    await expect(page.getByRole('option')).toHaveText(['No está en la lista: agregar «zzz»'])
    await page.keyboard.press('Escape')
    await expect(dialogo(page)).toBeVisible()
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await elegirDomicilio(page)
    await expect(dialogo(page)).toContainText('Torre A, depto 102')
    await expect(dialogo(page).getByRole('combobox', { name: 'Tipo de residente (opcional)' })).toBeFocused()
    await dialogo(page).getByRole('combobox', { name: 'Tipo de residente (opcional)' }).click()
    await page.getByRole('option', { name: 'Inquilino' }).click()
    await telefono.fill('555 555 0102')
    expect(api.conversiones).toEqual([])
    await dialogo(page).getByRole('button', { name: 'Cambiar tipo' }).click()
    await expect(dialogo(page)).toHaveCount(0)
    expect(api.conversiones).toEqual([{ id: 'juan', cuerpo: { tipo: 'residente', motivo: 'Compró la casa 102 de la torre A.', unidadId: 'u102', tenencia: 'inquilino', celular: '5555550102' } }])
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Juan Prueba · Residente')
    await expect(page.getByRole('table', { name: 'TAGs del titular' })).not.toContainText('Adeudo anterior')
  })

  test('SCRUM-84: a un residente que usa el portal se le avisa que lo pierde, al cambiar de tipo y al dar de baja; a los demás no', async ({ page }) => {
    const pierde = /Pierde su acceso al portal\./
    const api = await entrar(page)
    for (const [activadoEn, veces] of [['2026-12-04T01:21:00.000Z', 1], [null, 0]] as const) {
      await abrirFicha(page, api, maria({ portal: { activadoEn } }))
      await abrirDialogo(page)
      await elegirTipo(page, 'Proveedor')
      await expect(queCambia(page)).toBeVisible()
      await expect(queCambia(page).getByRole('listitem').filter({ hasText: pierde })).toHaveCount(veces)
      await quieto(page)
      await sinViolacionesGraves(page)
      if (process.env.CAPTURAS && veces) await page.screenshot({ path: `${process.env.CAPTURAS}/cambiar-tipo.png` })
      await dialogo(page).getByRole('button', { name: 'Cancelar' }).click()
      await expect(dialogo(page)).toHaveCount(0)
      await masAcciones(page).click()
      await page.getByRole('menuitem', { name: 'Dar de baja' }).click()
      await expect(dialogo(page)).toContainText('su historial se conserva.')
      await expect(dialogo(page).getByText(pierde)).toHaveCount(veces)
    }
  })

  test('al cambiar de destino se limpian los campos y el motivo se queda', async ({ page }) => {
    const api = await entrar(page)
    await abrirFicha(page, api, juan())
    await abrirDialogo(page)
    await elegirTipo(page, 'Proveedor')
    await expect(dialogo(page)).toContainText('Proveedor pide teléfono y este titular no tiene uno real.')
    await dialogo(page).getByLabel('Teléfono').fill('5555550199')
    await dialogo(page).getByLabel('Motivo (obligatorio)').fill('Abrió un negocio')
    await elegirTipo(page, 'Escolar')
    await expect(dialogo(page).getByLabel('Teléfono')).toHaveValue('')
    await expect(dialogo(page).getByLabel('Motivo (obligatorio)')).toHaveValue('Abrió un negocio')
    await elegirTipo(page, 'Personal especial')
    await expect(dialogo(page).getByLabel('Teléfono')).toHaveCount(0)
    await expect(queCambia(page).getByRole('listitem')).toHaveText(['Su TAG sigue sin cobro.', 'En la carga al panel pasa al grupo de Personal especial.', 'Se quita el teléfono provisional.'])
  })

  for (const ancho of [1366, 360]) {
    test(`a ${ancho}, el domicilio se elige con las mismas listas que en el alta y se puede agregar uno (spec 058)`, async ({ page }) => {
      const api = await entrar(page, 'admin.demo', (a) => { a.domicilios = conColonias() })
      await abrirFicha(page, api, juan())
      await abrirDialogo(page)
      await page.setViewportSize({ width: ancho, height: 768 })
      await elegirTipo(page, 'Residente')
      const nivel = (n: string) => dialogo(page).getByRole('combobox', { name: n, exact: true })
      await nivel('Colonia').fill('azul')
      await page.keyboard.press('Enter')
      // «Usar» una calle desde el diálogo de encima deja abierta solo la lista que sigue.
      await page.keyboard.type('Veletas')
      await expect(page.getByRole('option')).toHaveText('No está en la lista: agregar «Veletas»')
      await page.keyboard.press('Enter')
      await page.getByRole('button', { name: 'Usar Veleta' }).click()
      await expect(page.getByRole('dialog', { name: 'Agregar una calle' })).toHaveCount(0)
      await expect(nivel('Edificio o torre')).toBeFocused()
      await expect(page.getByRole('listbox')).toHaveCount(1)
      await expect(nivel('Edificio o torre')).toBeFocused()
      await page.keyboard.type('Torre 30')
      await expect(page.getByRole('option')).toBeInViewport()
      await page.keyboard.press('Enter')
      const agregar = page.getByRole('dialog', { name: 'Agregar un edificio' })
      await agregar.getByLabel('Departamento o casa').fill('204')
      await quieto(page)
      if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/cambiar-tipo-agregar-${ancho}.png` })
      // Esc cierra solo el de arriba.
      await page.keyboard.press('Escape')
      await expect(agregar).toHaveCount(0)
      await expect(dialogo(page)).toBeVisible()
      await nivel('Edificio o torre').fill('Torre 30')
      await expect(page.getByRole('option')).toHaveText('No está en la lista: agregar «Torre 30»')
      await page.keyboard.press('Enter')
      await agregar.getByLabel('Departamento o casa').fill('204')
      await agregar.getByRole('button', { name: 'Agregar y usar' }).click()
      await expect(dialogo(page)).toContainText('Torre 30, depto 204')
      await expect(dialogo(page).getByRole('combobox', { name: 'Tipo de residente (opcional)' })).toBeFocused()
      await sinViolacionesGraves(page)
      if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/cambiar-tipo-${ancho}.png` })
      expect(api.domicilios!.creadas).toEqual([{ calleId: 'veleta', edificio: 'Torre 30', interior: '204' }])
    })
  }

  test('personal especial → residente: la unidad viene elegida y no se exige; se cobra solo el adeudo anterior', async ({ page }) => {
    const api = await entrar(page)
    const adeudo = { desde: '2026-09', hasta: '2026-11', meses: 3 }
    const base = maria()
    const tags = ((base as Record<string, unknown>).tags as Record<string, unknown>[]).map((t) => ({ ...t, sinCobro: true, estadoCobranza: 'OK', mesesAtraso: 0, adeudoPrevio: t.id === 'tm2' ? adeudo : null }))
    await abrirFicha(page, api, { ...base, tipo: 'personal_especial', tenencia: null, tags })
    await expect(page.getByRole('table', { name: 'TAGs del titular' })).toContainText('Adeudo anterior: sep–nov 2026 (3 meses)')
    await abrirDialogo(page)
    await elegirTipo(page, 'Residente')
    await expect(dialogo(page)).toContainText('Torre A, depto 101')
    await expect(dialogo(page).getByLabel('Teléfono')).toHaveCount(0)
    await expect(queCambia(page).getByRole('listitem')).toHaveText([
      'Sus 2 TAGs se vuelven a cobrar como Residente desde este mes.',
      'Se cobra solo lo que debía antes de ser Personal especial: el adeudo anterior de cada TAG. Los meses como Personal especial no se cobran.',
      'Con atraso, sus TAGs salen de la siguiente carga al panel hasta que pague. En la carga pasan al grupo de Residente.',
    ])
    await dialogo(page).getByLabel('Motivo (obligatorio)').fill('Dejó el puesto de guardia.')
    await dialogo(page).getByRole('button', { name: 'Cambiar tipo' }).click()
    await expect(dialogo(page)).toHaveCount(0)
    expect(api.conversiones[0]!.cuerpo).toEqual({ tipo: 'residente', motivo: 'Dejó el puesto de guardia.', unidadId: 'u101' })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('María Ejemplo · Residente')
    await expect(page.getByRole('table', { name: 'TAGs del titular' })).not.toContainText('Adeudo anterior')
  })
})

test.describe('AC-10: errores de la API en el diálogo', () => {
  async function intentar(page: Page, api: ApiFalsa, tipo = 'Proveedor') {
    await abrirFicha(page, api)
    await abrirDialogo(page)
    await elegirTipo(page, tipo)
    await dialogo(page).getByLabel('Motivo (obligatorio)').fill('Cambio de giro')
    await dialogo(page).getByRole('button', { name: 'Cambiar tipo' }).click()
  }

  test('400 VALIDACION con campos: el mensaje va bajo su campo y el foco al primero', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => {
      a.fallaConversion = { estado: 400, cuerpo: { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.', campos: [{ campo: 'motivo', codigo: 'invalido', mensaje: 'El motivo admite hasta 300 caracteres.' }] } }
    })
    await intentar(page, api)
    await expect(dialogo(page).getByText('El motivo admite hasta 300 caracteres.')).toBeVisible()
    await expect(dialogo(page).getByLabel('Motivo (obligatorio)')).toBeFocused()
    await expect(dialogo(page).getByRole('alert').filter({ hasText: 'Hay datos inválidos' })).toHaveCount(0)
  })

  test('400 de teléfono de la API simulada real: bajo Teléfono', async ({ page }) => {
    const api = await entrar(page)
    await abrirFicha(page, api, juan())
    await abrirDialogo(page)
    await elegirTipo(page, 'Proveedor')
    await dialogo(page).getByLabel('Teléfono').fill('5555550199')
    await dialogo(page).getByLabel('Motivo (obligatorio)').fill('Abrió un negocio')
    // Simula que la API rechaza el número aunque el cliente lo aceptó.
    api.fallaConversion = { estado: 400, cuerpo: { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.', campos: [{ campo: 'celular', codigo: 'invalido', mensaje: 'Escriba un teléfono de 10 dígitos' }] } }
    await dialogo(page).getByRole('button', { name: 'Cambiar tipo' }).click()
    await expect(dialogo(page).getByLabel('Teléfono')).toBeFocused()
    await expect(dialogo(page)).toContainText('Escriba un teléfono de 10 dígitos')
  })

  test('422 MOTIVO_REQUERIDO: bajo el motivo', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { a.fallaConversion = { estado: 422, cuerpo: { codigo: 'MOTIVO_REQUERIDO', mensaje: 'El cambio de tipo necesita un motivo.' } } })
    await intentar(page, api)
    await expect(dialogo(page)).toContainText('El cambio de tipo necesita un motivo.')
    await expect(dialogo(page).getByLabel('Motivo (obligatorio)')).toBeFocused()
  })

  test('422 TIPO_SIN_CAMBIO: alerta y relee la ficha', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { a.fallaConversion = { estado: 422, cuerpo: { codigo: 'TIPO_SIN_CAMBIO', mensaje: 'El titular ya es de ese tipo.' } } })
    await intentar(page, api)
    await expect(dialogo(page).getByRole('alert')).toHaveText('El titular ya es de ese tipo.')
    await expect.poll(() => api.peticiones.filter((p) => p === 'GET /api/v1/titulares/maria').length).toBeGreaterThan(1)
    await expect(dialogo(page).getByRole('button', { name: 'Cambiar tipo' })).toBeEnabled()
  })

  test('409 TITULAR_EN_BAJA: alerta, relee, deshabilita "Cambiar tipo" y Cancelar pasa a "Cerrar"', async ({ page }) => {
    const api = await entrar(page)
    await abrirFicha(page, api)
    api.titulares.get('maria')!.estado = 'baja'
    await abrirDialogo(page)
    await elegirTipo(page, 'Proveedor')
    await dialogo(page).getByLabel('Motivo (obligatorio)').fill('Cambio de giro')
    await dialogo(page).getByRole('button', { name: 'Cambiar tipo' }).click()
    await expect(dialogo(page).getByRole('alert')).toHaveText('El titular está dado de baja: no se puede cambiar su tipo.')
    await expect(dialogo(page).getByRole('button', { name: 'Cambiar tipo' })).toBeDisabled()
    await expect(dialogo(page).getByRole('button', { name: 'Cancelar' })).toHaveCount(0)
    await sinViolacionesGraves(page)
    await dialogo(page).getByRole('button', { name: 'Cerrar' }).click()
    await expect(dialogo(page)).toHaveCount(0)
    await expect(page.getByText('Dado de baja')).toBeVisible()
  })

  test('403 y red caída: alerta con el mensaje', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { a.fallaConversion = { estado: 403, cuerpo: { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' } } })
    await intentar(page, api)
    await expect(dialogo(page).getByRole('alert')).toHaveText('No tienes permiso para esta acción.')
    api.fallaConversion = 'red'
    await dialogo(page).getByRole('button', { name: 'Cambiar tipo' }).click()
    await expect(dialogo(page).getByRole('alert')).toContainText('No se pudo conectar')
    await expect(dialogo(page).getByRole('button', { name: 'Cambiar tipo' })).toBeEnabled()
  })
})

test.describe('AC-10: indicador de adeudo anterior', () => {
  const conAdeudo = () => {
    const base = maria({ tipo: 'personal_especial', tenencia: null })
    const tags = ((base as Record<string, unknown>).tags as Record<string, unknown>[]).map((t) => ({ ...t, sinCobro: true, estadoCobranza: 'OK', mesesAtraso: 0, adeudoPrevio: t.id === 'tm2' ? { desde: '2026-11', hasta: '2027-01', meses: 3 } : null }))
    return { ...base, tags }
  }

  test('en tabla (≥1280) es la segunda línea de "Pagado hasta", 13 px, sin salto y sin color de cobranza; cruza de año', async ({ page }) => {
    const api = await entrar(page)
    await abrirFicha(page, api, conAdeudo())
    const fila = page.getByRole('table', { name: 'TAGs del titular' }).getByRole('row', { name: /10000002/ })
    const linea = fila.getByText('Adeudo anterior:').locator('..')
    await expect(linea).toHaveText('Adeudo anterior: nov 2026–ene 2027 (3 meses)')
    await expect(linea).toHaveCSS('font-size', '13px')
    await expect(linea).toHaveCSS('line-height', '18px')
    await expect(linea).toHaveCSS('white-space', 'nowrap')
    await expect(linea).toHaveCSS('color', 'rgb(22, 28, 38)')
    await expect(page.getByRole('table', { name: 'TAGs del titular' }).getByRole('row', { name: /10000001/ })).not.toContainText('Adeudo anterior')
  })

  test('en tarjetas (<1280) va como par después de "Atraso"', async ({ page }) => {
    const api = await entrar(page)
    await page.setViewportSize({ width: 768, height: 1024 })
    await abrirFicha(page, api, conAdeudo())
    const tarjeta = page.getByRole('list', { name: 'TAGs del titular' }).getByRole('listitem').filter({ hasText: '10000002' })
    const terminos = await tarjeta.locator('dt').allInnerTexts()
    expect(terminos.indexOf('Adeudo anterior')).toBe(terminos.indexOf('Atraso') + 1)
    await expect(tarjeta).toContainText('nov 2026–ene 2027 (3 meses)')
    await sinViolacionesGraves(page)
  })
})

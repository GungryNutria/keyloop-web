import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// SPEC 004, T-5 (AC-6, R-3): Configuración > Calles con editar y eliminar; el 409 CALLE_CON_UNIDADES se ve
// en un `role=alert`. API simulada.
// SPEC 009, T-3 (AC-5, R-5): columna Unidades, "Mover unidades", el atajo desde Eliminar y el 409 UNIDADES_EN_CONFLICTO.

const CALLES = [
  { id: 'c1', nombre: 'Calle Uno', claveCorta: 'UNO' },
  { id: 'c2', nombre: 'Robles', claveCorta: 'ROB' },
  { id: 'c3', nombre: 'Paseo de los Fresnos', claveCorta: 'FRE' },
]

async function abrirCalles(page: Page, ajustar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.calles = CALLES.map((c) => ({ ...c }))
  ajustar?.(api)
  await api.instalar(page)
  await page.goto('/')
  await page.getByLabel('Usuario').fill('admin.demo')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Buscar', { exact: true })).toBeVisible()
  await page.goto('/configuracion/calles')
  await expect(tabla(page)).toBeVisible()
  return api
}

const tabla = (page: Page) => page.getByRole('table', { name: 'Calles' })
const fila = (page: Page, nombre: string) => tabla(page).getByRole('row').filter({ has: page.getByRole('cell', { name: nombre, exact: true }) })
const panelEditar = (page: Page, nombre: string) => page.getByRole('region', { name: `Editar la calle ${nombre}` })
const panelEliminar = (page: Page, nombre: string) => page.getByRole('region', { name: `Eliminar la calle ${nombre}` })
const panelMover = (page: Page, nombre: string) => page.getByRole('region', { name: `Mover las unidades de la calle ${nombre}` })
const aviso = (page: Page, texto: string) => page.getByRole('status').filter({ hasText: texto })

async function sinViolacionesGraves(page: Page) {
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

test.describe('AC-6: lista de calles', () => {
  test('tabla Nombre · Clave corta · Unidades · Acciones, con Editar y Eliminar nombrados por la calle', async ({ page }) => {
    await abrirCalles(page)
    await expect(tabla(page).getByRole('columnheader')).toHaveText(['Nombre', 'Clave corta', 'Unidades', 'Acciones'])
    await expect(tabla(page).getByRole('row')).toHaveCount(4)
    await expect(fila(page, 'Robles')).toContainText('ROB')
    await expect(page.getByRole('button', { name: 'Editar la calle Robles' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Eliminar la calle Robles' })).toBeVisible()
    await expect(page.getByText('Solo se elimina una calle sin unidades; si tiene, primero muévelas a otra calle. La clave corta no cambia si la calle ya tiene unidades.')).toBeVisible()
    await sinViolacionesGraves(page)
  })
})

test.describe('AC-6: editar', () => {
  test('el PATCH lleva solo el nombre si solo cambió el nombre; aviso "Calle guardada"', async ({ page }) => {
    const api = await abrirCalles(page)
    await page.getByRole('button', { name: 'Editar la calle Robles' }).click()
    const panel = panelEditar(page, 'Robles')
    await expect(panel).toBeVisible()
    await expect(fila(page, 'Robles')).toContainText('Editando')
    await expect(page.getByRole('region', { name: 'Nueva calle' })).toHaveCount(0)
    // Sin cambios no se guarda.
    await expect(panel.getByRole('button', { name: /Guardar cambios/ })).toBeDisabled()
    await panel.getByLabel('Nombre').fill('Robles Norte')
    await panel.getByRole('button', { name: /Guardar cambios/ }).click()
    await expect(aviso(page, 'Calle guardada')).toBeVisible()
    expect(api.callesEditadas).toEqual([{ id: 'c2', cuerpo: { nombre: 'Robles Norte' } }])
    await expect(fila(page, 'Robles Norte')).toContainText('ROB')
    await expect(panel).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Editar la calle Robles Norte' })).toBeFocused()
  })

  test('la clave va en mayúsculas y sin espacios; Enter guarda', async ({ page }) => {
    const api = await abrirCalles(page)
    await page.getByRole('button', { name: 'Editar la calle Robles' }).click()
    const panel = panelEditar(page, 'Robles')
    await panel.getByLabel('Clave corta (para la clave de la unidad)').fill(' rbl ')
    await page.keyboard.press('Enter')
    await expect(aviso(page, 'Calle guardada')).toBeVisible()
    expect(api.callesEditadas).toEqual([{ id: 'c2', cuerpo: { claveCorta: 'RBL' } }])
  })

  test('409 al cambiar la clave de una calle con unidades: alerta junto a Clave corta; Esc cancela sin guardar', async ({ page }) => {
    const api = await abrirCalles(page, (a) => { a.unidadesPorCalle = { c2: 3 } })
    await page.getByRole('button', { name: 'Editar la calle Robles' }).click()
    const panel = panelEditar(page, 'Robles')
    const clave = panel.getByLabel('Clave corta (para la clave de la unidad)')
    await clave.fill('RBL')
    await panel.getByRole('button', { name: /Guardar cambios/ }).click()
    await expect(panel.getByRole('alert')).toHaveText('La calle Robles tiene 3 unidades; no se puede cambiar su clave corta. El nombre sí se puede cambiar.')
    await expect(clave).toBeFocused()
    await expect(fila(page, 'Robles')).toContainText('ROB')
    await sinViolacionesGraves(page)
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Editar la calle Robles' })).toBeFocused()
    expect(api.callesEditadas).toHaveLength(1)
  })

  test('409 con 1 unidad dice "1 unidad"', async ({ page }) => {
    await abrirCalles(page, (a) => { a.unidadesPorCalle = { c2: 1 } })
    await page.getByRole('button', { name: 'Editar la calle Robles' }).click()
    const panel = panelEditar(page, 'Robles')
    await panel.getByLabel('Clave corta (para la clave de la unidad)').fill('RBL')
    await page.keyboard.press('Enter')
    await expect(panel.getByRole('alert')).toHaveText('La calle Robles tiene 1 unidad; no se puede cambiar su clave corta. El nombre sí se puede cambiar.')
  })

  test('409 sin detalles.unidades: se muestra el mensaje de la API', async ({ page }) => {
    await abrirCalles(page, (a) => { a.unidadesPorCalle = { c2: 2 }; a.sinDetalleUnidades = true })
    await page.getByRole('button', { name: 'Editar la calle Robles' }).click()
    const panel = panelEditar(page, 'Robles')
    await panel.getByLabel('Clave corta (para la clave de la unidad)').fill('RBL')
    await page.keyboard.press('Enter')
    await expect(panel.getByRole('alert')).toHaveText('La calle tiene 2 unidades: no se puede cambiar su clave corta.')
  })
})

test.describe('AC-6: eliminar', () => {
  test('confirmación con el foco en Volver; al eliminar la calle sale de la lista y avisa "Calle eliminada"', async ({ page }) => {
    const api = await abrirCalles(page)
    await page.getByRole('button', { name: 'Eliminar la calle Robles' }).click()
    const panel = panelEliminar(page, 'Robles')
    await expect(panel).toContainText('Deja de aparecer aquí y al crear unidades. Se puede crear otra calle con el mismo nombre.')
    await expect(panel.getByRole('button', { name: 'Volver' })).toBeFocused()
    await panel.getByRole('button', { name: /^Eliminar/ }).click()
    await expect(aviso(page, 'Calle eliminada')).toBeVisible()
    expect(api.callesDeBaja).toEqual(['c2'])
    await expect(fila(page, 'Robles')).toHaveCount(0)
    await expect(tabla(page).getByRole('row')).toHaveCount(3)
    await expect(panel).toHaveCount(0)
  })

  test('Volver no elimina nada', async ({ page }) => {
    const api = await abrirCalles(page)
    await page.getByRole('button', { name: 'Eliminar la calle Robles' }).click()
    await panelEliminar(page, 'Robles').getByRole('button', { name: 'Volver' }).click()
    await expect(panelEliminar(page, 'Robles')).toHaveCount(0)
    expect(api.callesDeBaja).toEqual([])
    await expect(tabla(page).getByRole('row')).toHaveCount(4)
  })

  test('lista vieja: 409 al eliminar una calle con unidades; alerta, la calle sigue y se ofrece moverlas', async ({ page }) => {
    // La lista dice 0 unidades pero la API tiene 3 (B-1: el 409 CALLE_CON_UNIDADES sigue existiendo).
    const api = await abrirCalles(page, (a) => { a.unidadesPorCalle = { c2: 3 }; a.calles[1]!.unidades = 0 })
    await page.getByRole('button', { name: 'Eliminar la calle Robles' }).click()
    const panel = panelEliminar(page, 'Robles')
    await panel.getByRole('button', { name: /^Eliminar/ }).click()
    await expect(panel.getByRole('alert')).toHaveText('La calle Robles tiene 3 unidades; no se puede eliminar. Solo se elimina una calle sin unidades.')
    await expect(fila(page, 'Robles')).toBeVisible()
    // Se refresca la lista y el botón pasa a ser el atajo, con N del 409.
    await expect(fila(page, 'Robles').getByRole('cell').nth(2)).toHaveText('3')
    await expect(panel.getByRole('button', { name: 'Mover sus 3 unidades y eliminar' })).toBeVisible()
    await sinViolacionesGraves(page)
    await panel.getByRole('button', { name: 'Mover sus 3 unidades y eliminar' }).click()
    await expect(panelMover(page, 'Robles').getByRole('checkbox', { name: 'Eliminar la calle Robles después' })).toBeChecked()
    expect(api.callesDeBaja).toEqual(['c2'])
  })
})

// SPEC 009 (AC-5): Robles (ROB) tiene 3 unidades, Calle Uno 14 y Paseo de los Fresnos ninguna.
const CON_UNIDADES = (a: ApiFalsa) => { a.unidadesPorCalle = { c1: 14, c2: 3 } }
const CONFLICTO = (i: number) => ({ unidadId: `u${i}`, clave: `ROB-A-${101 + i}`, claveDestino: `FRE-A-${101 + i}`, existente: { id: `e${i}`, clave: `FRE-A-${101 + i}` } })

async function elegirDestino(page: Page, panel: ReturnType<typeof panelMover>, opcion: string) {
  await panel.getByRole('combobox', { name: 'Mover a' }).click()
  await page.getByRole('option', { name: opcion }).click()
  // El menú se desvanece: axe y las capturas esperan a que se vaya.
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

test.describe('AC-5: mover unidades', () => {
  test('columna Unidades y "Mover unidades" solo en las calles con unidades', async ({ page }) => {
    await abrirCalles(page, CON_UNIDADES)
    await expect(fila(page, 'Calle Uno').getByRole('cell').nth(2)).toHaveText('14')
    await expect(fila(page, 'Robles').getByRole('cell').nth(2)).toHaveText('3')
    await expect(fila(page, 'Paseo de los Fresnos').getByRole('cell').nth(2)).toHaveText('0')
    await expect(page.getByRole('button', { name: 'Mover unidades de la calle Robles' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mover unidades de la calle Calle Uno' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mover unidades de la calle Paseo de los Fresnos' })).toHaveCount(0)
    // A 1366 px el nombre más largo cabe en una línea (frame 01): un solo rectángulo de texto.
    const lineas = await fila(page, 'Paseo de los Fresnos').getByRole('cell').first().evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getClientRects().length })
    expect(lineas).toBe(1)
    await sinViolacionesGraves(page)
  })

  test('panel: foco en Mover a, vista previa, resumen; el POST lleva {calleDestinoId, darDeBaja: false}; éxito', async ({ page }) => {
    const api = await abrirCalles(page, CON_UNIDADES)
    await page.getByRole('button', { name: 'Mover unidades de la calle Robles' }).click()
    const panel = panelMover(page, 'Robles')
    await expect(panel).toContainText('Las 3 unidades de Robles pasan a otra calle. Conservan sus titulares, TAGs, pagos y tickets; solo cambia su clave.')
    await expect(fila(page, 'Robles')).toContainText('Moviendo unidades')
    await expect(page.getByRole('region', { name: 'Nueva calle' })).toHaveCount(0)
    const select = panel.getByRole('combobox', { name: 'Mover a' })
    await expect(select).toBeFocused()
    await expect(select).toHaveText('Elige la calle')
    await expect(panel).toContainText('Calles activas de esta privada, sin Robles.')
    await expect(panel.getByRole('note')).toContainText('Si vuelves a importar el Excel viejo, se deshace la mudanza.')
    await expect(panel).toContainText('Elige la calle a la que pasan las 3 unidades.')
    const mover = panel.getByRole('button', { name: /^Mover 3 unidades/ })
    await expect(mover).toBeDisabled()
    await expect(panel.getByRole('checkbox', { name: 'Eliminar la calle Robles después' })).not.toBeChecked()
    await panel.getByRole('combobox', { name: 'Mover a' }).click()
    // Las opciones son las calles activas excepto la de origen.
    await expect(page.getByRole('option')).toHaveText(['Elige la calle', 'Calle Uno (UNO)', 'Paseo de los Fresnos (FRE)'])
    await page.getByRole('option', { name: 'Paseo de los Fresnos (FRE)' }).click()
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await expect(panel).toContainText('Las claves cambian de ROB-… a FRE-…')
    await expect(panel).toContainText('Se moverán 3 unidades de Robles a Paseo de los Fresnos.')
    // El botón pasa de deshabilitado a habilitado con una transición de color: axe espera a que termine (primary #385890).
    await expect(mover).toHaveCSS('background-color', 'rgb(56, 88, 144)')
    await sinViolacionesGraves(page)
    await mover.click()
    await expect(aviso(page, '3 unidades movidas a Paseo de los Fresnos. Ahora sus claves empiezan con FRE-.')).toBeVisible()
    expect(api.transferencias).toEqual([{ id: 'c2', cuerpo: { calleDestinoId: 'c3', darDeBaja: false } }])
    await expect(panel).toHaveCount(0)
    await expect(fila(page, 'Robles').getByRole('cell').nth(2)).toHaveText('0')
    await expect(fila(page, 'Paseo de los Fresnos').getByRole('cell').nth(2)).toHaveText('3')
    await expect(page.getByRole('button', { name: 'Mover unidades de la calle Robles' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Editar la calle Robles' })).toBeFocused()
  })

  test('Esc cancela sin mover y regresa el foco a "Mover unidades"', async ({ page }) => {
    const api = await abrirCalles(page, CON_UNIDADES)
    await page.getByRole('button', { name: 'Mover unidades de la calle Robles' }).click()
    await expect(panelMover(page, 'Robles').getByRole('combobox', { name: 'Mover a' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(panelMover(page, 'Robles')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Mover unidades de la calle Robles' })).toBeFocused()
    expect(api.transferencias).toEqual([])
  })

  test('atajo desde Eliminar: "Mover sus 3 unidades y eliminar" abre el panel con la casilla marcada; darDeBaja: true', async ({ page }) => {
    const api = await abrirCalles(page, CON_UNIDADES)
    await page.getByRole('button', { name: 'Eliminar la calle Robles' }).click()
    const confirmar = panelEliminar(page, 'Robles')
    await expect(confirmar).toContainText('La calle Robles tiene 3 unidades: no se puede eliminar así. Muévelas a otra calle y se elimina después.')
    await expect(confirmar.getByRole('button', { name: 'Volver' })).toBeFocused()
    const atajo = confirmar.getByRole('button', { name: 'Mover sus 3 unidades y eliminar' })
    await expect(atajo).toHaveText('Mover sus 3 unidades y eliminar')
    await sinViolacionesGraves(page)
    await atajo.click()
    await expect(confirmar).toHaveCount(0)
    const panel = panelMover(page, 'Robles')
    await expect(panel.getByRole('combobox', { name: 'Mover a' })).toBeFocused()
    await expect(panel.getByRole('checkbox', { name: 'Eliminar la calle Robles después' })).toBeChecked()
    await elegirDestino(page, panel, 'Calle Uno (UNO)')
    await expect(panel).toContainText('Se moverán 3 unidades de Robles a Calle Uno y se eliminará la calle Robles.')
    await panel.getByRole('button', { name: /^Mover 3 unidades/ }).click()
    await expect(aviso(page, '3 unidades movidas a Calle Uno. Calle Robles eliminada.')).toBeVisible()
    expect(api.transferencias).toEqual([{ id: 'c2', cuerpo: { calleDestinoId: 'c1', darDeBaja: true } }])
    // El atajo no intenta la baja por separado: la hace el POST de transferir.
    expect(api.callesDeBaja).toEqual([])
    await expect(fila(page, 'Robles')).toHaveCount(0)
    await expect(fila(page, 'Calle Uno').getByRole('cell').nth(2)).toHaveText('17')
    await expect(page.locator('#calle-nueva-nombre')).toBeFocused()
  })

  test('409 UNIDADES_EN_CONFLICTO: role=alert con las claves que chocan, "No se movió nada" y el foco en la alerta', async ({ page }) => {
    const api = await abrirCalles(page, (a) => { CON_UNIDADES(a); a.conflictosAlTransferir = [CONFLICTO(0), CONFLICTO(3)] })
    await page.getByRole('button', { name: 'Mover unidades de la calle Robles' }).click()
    const panel = panelMover(page, 'Robles')
    await elegirDestino(page, panel, 'Paseo de los Fresnos (FRE)')
    await page.keyboard.press('Enter')
    const alerta = panel.getByRole('alert')
    await expect(alerta).toContainText('No se movió nada: 2 unidades chocan con claves que ya existen en Paseo de los Fresnos.')
    await expect(alerta.getByRole('listitem')).toHaveText(['ROB-A-101 pasaría a FRE-A-101, que ya existe.', 'ROB-A-104 pasaría a FRE-A-104, que ya existe.'])
    await expect(alerta).toContainText('Elige otra calle, o corrige esas unidades y vuelve a intentarlo.')
    await expect(alerta).toBeFocused()
    await expect(panel.getByRole('button', { name: /^Mover 3 unidades/ })).toBeEnabled()
    expect(api.transferencias).toHaveLength(1)
    await expect(fila(page, 'Robles').getByRole('cell').nth(2)).toHaveText('3')
    await sinViolacionesGraves(page)
    // Cambiar la casilla limpia el error.
    await panel.getByRole('checkbox', { name: 'Eliminar la calle Robles después' }).check()
    await expect(panel.getByRole('alert')).toHaveCount(0)
  })

  test('409 con la lista vacía (D-1): solo dice que no se movió nada', async ({ page }) => {
    await abrirCalles(page, (a) => { CON_UNIDADES(a); a.conflictosAlTransferir = [] })
    await page.getByRole('button', { name: 'Mover unidades de la calle Robles' }).click()
    const panel = panelMover(page, 'Robles')
    await elegirDestino(page, panel, 'Paseo de los Fresnos (FRE)')
    await panel.getByRole('button', { name: /^Mover 3 unidades/ }).click()
    const alerta = panel.getByRole('alert')
    await expect(alerta).toHaveText('Algunas unidades chocan con claves que ya existen: no se movió nada.')
    await expect(alerta.getByRole('listitem')).toHaveCount(0)
    await expect(alerta).toBeFocused()
  })

  test('404 del destino (ya no está activo): alerta con el mensaje de la API, el select vuelve a "Elige la calle" y se refresca la lista', async ({ page }) => {
    const api = await abrirCalles(page, CON_UNIDADES)
    await page.getByRole('button', { name: 'Mover unidades de la calle Robles' }).click()
    const panel = panelMover(page, 'Robles')
    // La región viva de la vista previa ya está montada antes de elegir, para que el lector la anuncie.
    await expect(panel.locator('[aria-live="polite"]')).toBeAttached()
    await expect(panel.locator('[aria-live="polite"]')).toHaveText('')
    await expect(panel.locator('[aria-live="polite"]')).not.toHaveCSS('display', 'contents')
    await elegirDestino(page, panel, 'Paseo de los Fresnos (FRE)')
    // Alguien elimina la calle destino mientras el panel está abierto.
    api.calles = api.calles.filter((c) => c.id !== 'c3')
    await panel.getByRole('button', { name: /^Mover 3 unidades/ }).click()
    await expect(panel.getByRole('alert')).toHaveText('No se encontró lo que buscas.')
    await expect(panel.getByRole('combobox', { name: 'Mover a' })).toHaveText('Elige la calle')
    await expect(panel.getByRole('button', { name: /^Mover 3 unidades/ })).toBeDisabled()
    await expect(fila(page, 'Paseo de los Fresnos')).toHaveCount(0)
    expect(api.transferencias).toEqual([{ id: 'c2', cuerpo: { calleDestinoId: 'c3', darDeBaja: false } }])
    await expect(fila(page, 'Robles').getByRole('cell').nth(2)).toHaveText('3')
  })
})

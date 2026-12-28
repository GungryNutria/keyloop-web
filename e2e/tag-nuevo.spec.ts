import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'
import { elegirMetodo } from './metodo'

// T-23 (spec 003, FX-4, FX-5, FX-6): TAG nuevo, reposición activa, anulación, carga y lista sin teléfono. API simulada.
// AC-15, AC-21, AC-23, AC-UX-8 y AC-UX-9 (AC-UX-2 está en ruta.spec.ts).

async function entrar(page: Page, usuario = 'caja.norte', ajustar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  ajustar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  if (usuario === 'caja.ambas') {
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
    await page.keyboard.press('Enter')
  }
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  return api
}

async function abrirCobro(page: Page, usuario = 'caja.norte', ajustar?: (api: ApiFalsa) => void) {
  const api = await entrar(page, usuario, ajustar)
  await page.goto('/titular/maria/cobrar')
  await expect(page.getByRole('group', { name: 'TAG 10000002' })).toBeVisible()
  return api
}

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
const NUMERO = 'Número del TAG nuevo (8 dígitos)'
const nuevoN = (page: Page, n: number) => page.getByRole('group', { name: `TAG nuevo ${n}`, exact: true })
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })

test.describe('AC-UX-8 y AC-21: tarjeta de TAG nuevo', () => {
  test('agrega la tarjeta con el foco en el número; el dueño sale al 8.º dígito; Enter vacío no guarda', async ({ page }) => {
    const api = await abrirCobro(page)
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    const tarjeta = nuevoN(page, 1)
    const campo = tarjeta.getByLabel(NUMERO)
    await expect(campo).toBeFocused()
    await expect(campo).toHaveAttribute('inputmode', 'numeric')
    await expect(tarjeta).toContainText('Nuevo')
    // Corto: no hay mensaje de dueño; con el 8.º dígito de un TAG existente, dice de quién es.
    await campo.fill('1000000')
    await expect(tarjeta.getByRole('alert')).toHaveCount(0)
    await campo.fill('10000001')
    await expect(tarjeta.getByRole('alert')).toHaveText('El TAG 10000001 ya existe y es de María Ejemplo.')
    await elegirMetodo(page)
    // Con uno que no se puede usar no avanza, así que se apaga y dice por qué.
    await expect(confirmar(page)).toBeDisabled()
    await expect(page.getByText('Ese TAG no se puede usar: mira el aviso junto a su número.')).toBeVisible()
    // Enter con el número vacío no confirma y deja el foco en él.
    await campo.fill('')
    // Con el número vacío Confirmar sigue activo: su trabajo es llevar el foco al campo (FX-4.4).
    await expect(confirmar(page)).toBeEnabled()
    await campo.press('Enter')
    await expect(tarjeta.getByRole('alert')).toContainText('Escriba el número del TAG nuevo')
    await expect(campo).toBeFocused()
    // Confirmar con un número inválido tampoco guarda: el foco vuelve al primer campo pendiente.
    await page.getByRole('heading', { level: 1 }).click()
    await confirmar(page).click()
    await expect(campo).toBeFocused()
    expect(api.tickets).toHaveLength(0)
  })

  test('AC-UX-8: con el número vacío o a medias el talón sigue completo, con su total, y Confirmar activo', async ({ page }) => {
    await abrirCobro(page)
    const total = () => talon(page).getByRole('status', { name: /^Total \$/ })
    await expect(total()).toBeVisible()
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    const campo = nuevoN(page, 1).getByLabel(NUMERO)
    // Vacío: el talón dice "TAG nuevo (sin número)" y suma el cargo.
    await expect(talon(page)).toContainText('TAG nuevo (sin número)')
    await expect(talon(page)).toContainText('TAG 10000001 · Mensualidad')
    await expect(total()).toBeVisible()
    await elegirMetodo(page)
    await expect(confirmar(page)).toBeEnabled()
    // A medias: igual.
    await campo.fill('1000')
    await expect(talon(page)).toContainText('TAG nuevo (sin número)')
    await expect(total()).toBeVisible()
    await expect(confirmar(page)).toBeEnabled()
    // Reposición sin número: "Reposición de 10000002 (sin número)".
    await page.getByRole('group', { name: 'TAG 10000002' }).getByRole('button', { name: 'Reponer', exact: true }).click()
    await expect(talon(page)).toContainText('Reposición de 10000002 (sin número)')
    await expect(total()).toBeVisible()
    await expect(confirmar(page)).toBeEnabled()
    // Con el número completo, el renglón vuelve a decir el número.
    await campo.fill('10000888')
    await expect(talon(page)).toContainText('TAG nuevo 10000888')
    await expect(talon(page)).not.toContainText('TAG nuevo (sin número)')
  })

  test('el porta tag va en su propio renglón, debajo del mensaje de error', async ({ page }) => {
    await abrirCobro(page)
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    const tarjeta = nuevoN(page, 1)
    await tarjeta.getByLabel(NUMERO).fill('10000001')
    const error = (await tarjeta.getByRole('alert').boundingBox())!
    const porta = (await tarjeta.getByRole('checkbox', { name: /Porta tag/ }).locator('xpath=ancestor::label').boundingBox())!
    expect(porta.y).toBeGreaterThanOrEqual(error.y + error.height)
  })

  test('el vehículo va en el encabezado de cada TAG y el TAG nuevo lo elige de los del titular', async ({ page }) => {
    await abrirCobro(page)
    await expect(page.getByRole('group', { name: 'TAG 10000001' })).toContainText('Versa gris · ABC-123')
    await expect(page.getByRole('group', { name: 'TAG 10000002' })).toContainText('Aveo rojo · XYZ-456')
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    const tarjeta = nuevoN(page, 1)
    await tarjeta.getByLabel('Vehículo (opcional)').click()
    await page.getByRole('option', { name: 'Aveo rojo · XYZ-456' }).click()
    await expect(tarjeta).toContainText('Aveo rojo · XYZ-456')
  })

  test('AC-21: sin número o con 1234567 no confirma; repetido lo rechaza; con 10000888 confirma y lo manda al API', async ({ page }) => {
    const api = await abrirCobro(page)
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    const a = nuevoN(page, 1).getByLabel(NUMERO)
    const b = nuevoN(page, 2).getByLabel(NUMERO)
    await a.fill('1234567')
    await a.press('Enter')
    await expect(nuevoN(page, 1).getByRole('alert')).toContainText('Faltan dígitos')
    await expect(a).toBeFocused()
    await a.fill('10000888')
    await b.fill('10000888')
    await expect(nuevoN(page, 2).getByRole('alert')).toHaveText('Este número ya está en este ticket.')
    await expect(nuevoN(page, 1).getByRole('alert')).toHaveText('Este número ya está en este ticket.')
    // Quitar la segunda deja el ticket cobrable.
    await nuevoN(page, 2).getByRole('button', { name: /^Quitar el TAG nuevo/ }).click()
    // El foco no cae al body: va a "Agregar TAG nuevo".
    await expect(page.getByRole('button', { name: 'Agregar TAG nuevo' })).toBeFocused()
    await expect(talon(page)).toContainText('TAG nuevo 10000888')
    await expect(talon(page)).toContainText('$200.00')
    expect(api.tickets).toHaveLength(0)
    await elegirMetodo(page)
    await confirmar(page).click()
    await expect(page).toHaveURL(/\/ticket\/t1/)
    const cuerpo = api.tickets[0] as { alta: { tags: { numero: string }[] }; extras: { nuevoTag: number }; renglones: { tagIndiceAlta?: number }[]; titularId: string }
    expect(cuerpo.titularId).toBe('maria')
    expect(cuerpo.alta.tags).toEqual([{ numero: '10000888' }])
    expect(cuerpo.extras.nuevoTag).toBe(1)
    expect(cuerpo.renglones.some((r) => r.tagIndiceAlta === 0)).toBe(true)
    const que = page.getByRole('region', { name: 'Qué pasó con cada TAG' })
    await expect(que).toContainText('10000888 · TAG nuevo · activo')
    await expect(que).toContainText('entra en la siguiente carga')
  })

  test('salir del cobro sin confirmar dice que el TAG nuevo no se registrará, y no se crea nada', async ({ page }) => {
    const api = await abrirCobro(page, 'caja.ambas')
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    await nuevoN(page, 1).getByLabel(NUMERO).fill('10000888')
    await page.keyboard.press('Alt+KeyP')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Cambiar a Demo Sur' })).toContainText('El TAG nuevo 10000888 no se registrará.')
    expect(api.tickets).toHaveLength(0)
  })
})

test.describe('AC-23 y AC-UX-9: reposición activa', () => {
  test('el talón dice el efecto antes de confirmar y la confirmación dice qué pasó con cada TAG', async ({ page }) => {
    const api = await abrirCobro(page)
    const tarjeta = page.getByRole('group', { name: 'TAG 10000002' })
    await tarjeta.getByRole('button', { name: 'Reponer', exact: true }).click()
    await expect(tarjeta).toContainText('Reposición de 10000002')
    await expect(tarjeta.getByLabel(/Número del TAG nuevo que repone/)).toBeFocused()
    // Los meses que llevaba se conservan (FX-5 paso 1).
    await expect(tarjeta.getByRole('group', { name: 'Meses de 10000002', exact: true })).toContainText('3 meses')
    await tarjeta.getByLabel(/Número del TAG nuevo que repone/).fill('10000777')
    await expect(talon(page)).toContainText('Al confirmar: 10000777 queda activo y 10000002 se cancela (sale en la siguiente carga; sácalo a mano de los paneles si no se espera a la carga).')
    // Un ticket con reposición y TAG nuevo (AC-23).
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    await nuevoN(page, 1).getByLabel(NUMERO).fill('10000889')
    await expect(titulo(page)).toHaveText('Reposición y TAG nuevo')
    await elegirMetodo(page)
    await confirmar(page).click()
    await expect(page).toHaveURL(/\/ticket\/t1/)
    expect(api.tickets).toHaveLength(1)
    const que = page.getByRole('region', { name: 'Qué pasó con cada TAG' })
    await expect(que).toContainText('10000777 · activo · Reemplaza a 10000002')
    await expect(que).toContainText('10000002')
    await expect(que).toContainText('CANCELADO')
    await expect(que).toContainText('reposición')
    await expect(que).toContainText('10000889 · TAG nuevo · activo')
    expect(await page.locator('body').innerText()).not.toMatch(/pendiente de activar/i)
    // Anulación: el recuadro dice qué pasará con cada TAG (REQ-29).
    await page.getByRole('button', { name: 'Solicitar anulación' }).click()
    const recuadro = page.getByRole('region', { name: /Solicitar anulación del ticket/ })
    await expect(recuadro).toContainText('10000777 se cancelará')
    await expect(recuadro).toContainText('10000002 vuelve a activo con pagado hasta oct 2026')
    await expect(recuadro).toContainText('10000889 se cancelará')
  })

  test('el encabezado de la reposición muestra el importe completo o "—", nunca una parte', async ({ page }) => {
    await abrirCobro(page)
    const tarjeta = page.getByRole('group', { name: 'TAG 10000002' })
    await tarjeta.getByRole('button', { name: 'Reponer', exact: true }).click()
    const importe = tarjeta.locator('span[style*="nowrap"]').first()
    await expect(importe).toHaveText('—')
    await tarjeta.getByLabel(/Número del TAG nuevo que repone/).fill('10000')
    await page.waitForTimeout(700)
    await expect(importe).toHaveText('—')
    await tarjeta.getByLabel(/Número del TAG nuevo que repone/).fill('10000777')
    // 3 meses ($270.00) más la reposición ($150.00).
    await expect(importe).toHaveText('$420.00')
  })

  test('un TAG que ya es de otro titular no puede ser el nuevo de la reposición', async ({ page }) => {
    await abrirCobro(page)
    const tarjeta = page.getByRole('group', { name: 'TAG 10000002' })
    await tarjeta.getByRole('button', { name: 'Reponer', exact: true }).click()
    await tarjeta.getByLabel(/Número del TAG nuevo que repone/).fill('10000001')
    await expect(tarjeta.getByRole('alert')).toHaveText('El TAG 10000001 ya existe y es de María Ejemplo.')
  })
})

test.describe('Anulación y carga', () => {
  test('la bandeja muestra el efecto por TAG de la anulación', async ({ page }) => {
    await entrar(page, 'super.norte', (api) => {
      api.regresos = [
        { tagId: 'n1', numero: '10000777', pagadoHasta: '2026-10', efecto: 'se_cancela', estadoAdminNuevo: 'cancelado' },
        { tagId: 'tm2', numero: '10000002', pagadoHasta: '2026-09', efecto: 'vuelve_a_estado', estadoAdminNuevo: 'activo' },
      ]
    })
    await page.goto('/solicitudes')
    const detalle = page.getByRole('region', { name: 'Detalle de la solicitud' })
    await expect(detalle).toContainText('10000777 se cancelará')
    await expect(detalle).toContainText('10000002 vuelve a activo con pagado hasta sep 2026')
  })

  test('una solicitud de activación de legado no se aprueba: se resuelve desde la ficha y solo se puede rechazar', async ({ page }) => {
    await entrar(page, 'super.norte', (api) => { api.tipoSolicitud = 'activacion_reposicion' })
    await page.goto('/solicitudes')
    const detalle = page.getByRole('region', { name: 'Detalle de la solicitud' })
    await expect(detalle).toContainText('Se resuelve desde la ficha del TAG (Activar)')
    await expect(detalle.getByRole('button', { name: /Aprobar/ })).toHaveCount(0)
    await expect(detalle.getByRole('button', { name: /Rechazar/ })).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/solicitudes/)
  })

  test('la carga agrupa aparte las salidas por reposición', async ({ page }) => {
    await entrar(page, 'super.norte', (api) => {
      api.salenCarga = [{ tagId: 'tm2', numero: '10000002', titular: 'María Ejemplo', motivo: 'REPOSICION', reemplazadoPor: { tagId: 'n1', numero: '10000777' } }]
    })
    await page.goto('/carga')
    const grupo = page.getByRole('region', { name: /Salen por reposición/ })
    await expect(grupo).toContainText('10000002')
    await expect(grupo).toContainText('reposición · Reemplazado por 10000777')
    await expect(grupo).toContainText('Sácalos a mano de los paneles si no esperan a la carga.')
    await expect(grupo.getByRole('heading')).toHaveText('Salen por reposición (1)')
  })
})

test.describe('AC-15: titulares sin teléfono', () => {
  const lista = [
    { id: 'ana', nombre: 'Ana Prueba', tipo: 'residente', unidad: { id: 'u310', clave: 'UNO-A-310' } },
    { id: 'jose', nombre: 'José Muestra', tipo: 'residente', unidad: { id: 'u204', clave: 'UNO-A-204' } },
  ]
  test('el supervisor ve la lista en Reportes y abre la ficha; el cajero no tiene acceso', async ({ page }) => {
    await entrar(page, 'super.norte', (api) => { api.sinTelefono = lista })
    await page.goto('/reportes')
    await page.getByRole('link', { name: 'Titulares sin teléfono' }).click()
    await expect(titulo(page)).toHaveText('Titulares sin teléfono')
    await expect(page.getByRole('navigation', { name: 'Ruta' })).toHaveText('Reportes / Titulares sin teléfono')
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /^Reportes/ })).toHaveAttribute('aria-current', 'page')
    const tabla = page.getByRole('table', { name: 'Titulares sin teléfono' })
    await expect(tabla).toContainText('Ana Prueba')
    await expect(tabla).toContainText('José Muestra')
    await expect(tabla).toContainText('UNO-A-204')
    await expect(page.getByText('2 titulares sin teléfono')).toBeVisible()
    await tabla.getByRole('link', { name: 'Abrir la ficha de José Muestra' }).click()
    await expect(page).toHaveURL(/\/titular\/jose$/)
  })
  test('vacía dice que todos tienen teléfono', async ({ page }) => {
    await entrar(page, 'super.norte')
    await page.goto('/reportes/sin-telefono')
    await expect(page.getByText('Todos los titulares de Demo Norte tienen teléfono')).toBeVisible()
  })
  test('caja.norte no tiene acceso', async ({ page }) => {
    const api = await entrar(page, 'caja.norte', (a) => { a.sinTelefono = lista })
    await page.goto('/reportes/sin-telefono')
    await expect(page.getByText('Sin permiso')).toBeVisible()
    expect(api.peticiones).not.toContain('GET /api/v1/titulares/sin-telefono')
  })
  test('en 390 la lista son tarjetas sin scroll horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await entrar(page, 'super.norte', (api) => { api.sinTelefono = lista })
    await page.goto('/reportes/sin-telefono')
    await expect(page.getByRole('list', { name: 'Titulares sin teléfono' }).getByRole('listitem')).toHaveCount(2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  })
})

test.describe('Legado: TAG pendiente de activar', () => {
  const conLegado = (api: ApiFalsa) => {
    const ficha = fichaDeMaria()
    ;(ficha.tags as unknown[]).push({ ...(ficha.tags as object[])[0], id: 'tm6', numero: '10000006', estadoAdmin: 'pendiente_activar' })
    api.titulares.set('maria', ficha)
  }
  test('el supervisor lo activa con motivo desde el aviso de la ficha; el cajero no ve la acción', async ({ page }) => {
    const api = await entrar(page, 'super.norte', conLegado)
    await page.goto('/titular/maria')
    await page.getByRole('button', { name: 'Activar el TAG 10000006' }).click()
    await page.getByRole('dialog').getByRole('textbox').fill('Se pagó la reposición')
    await page.getByRole('dialog').getByRole('button', { name: 'Activar TAG' }).click()
    await expect.poll(() => api.estadosDeTag).toEqual([{ id: 'tm6', cuerpo: { accion: 'activar', motivo: 'Se pagó la reposición' } }])
  })
  test('el cajero no ve Activar', async ({ page }) => {
    await entrar(page, 'caja.norte', conLegado)
    await page.goto('/titular/maria')
    await expect(page.getByRole('note')).toContainText('10000006 quedó pendiente de activar')
    await expect(page.getByRole('button', { name: /^Activar el TAG/ })).toHaveCount(0)
  })
})

test.describe('Móvil (390 x 844)', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('AC-UX-8: la barra fija no tapa el campo del TAG nuevo y las tarjetas no desbordan', async ({ page }) => {
    await abrirCobro(page)
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    const campo = nuevoN(page, 1).getByLabel(NUMERO)
    await expect(campo).toBeFocused()
    await expect(campo).toHaveAttribute('inputmode', 'numeric')
    const barra = (await page.getByRole('group', { name: 'Total y confirmar' }).boundingBox())!
    const c = (await campo.boundingBox())!
    expect(c.y + c.height).toBeLessThanOrEqual(barra.y)
    expect(c.y).toBeGreaterThanOrEqual(0)
    await campo.fill('10000888')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  })
})

// Capturas de la implementación: CAPTURAS=<carpeta> npx playwright test tag-nuevo -g capturas
test('capturas de T-23', async ({ page }) => {
  test.skip(!process.env.CAPTURAS, 'solo bajo demanda')
  test.setTimeout(120_000)
  const dir = process.env.CAPTURAS!
  const api = await entrar(page, 'super.norte', (a) => {
    a.sinTelefono = [
      { id: 'ana', nombre: 'Ana Prueba', tipo: 'residente', unidad: { id: 'u310', clave: 'UNO-A-310' } },
      { id: 'jose', nombre: 'José Muestra', tipo: 'residente', unidad: { id: 'u204', clave: 'UNO-A-204' } },
    ]
    a.regresos = [
      { tagId: 'n1', numero: '10000777', pagadoHasta: '2026-10', efecto: 'se_cancela', estadoAdminNuevo: 'cancelado' },
      { tagId: 'tm2', numero: '10000002', pagadoHasta: '2026-09', efecto: 'vuelve_a_estado', estadoAdminNuevo: 'activo' },
    ]
    a.salenCarga = [
      { tagId: 'tm2', numero: '10000002', titular: 'María Ejemplo', motivo: 'REPOSICION', reemplazadoPor: { tagId: 'n1', numero: '10000777' } },
      { tagId: 'tx', numero: '10000009', titular: 'Pedro Muestra', motivo: 'SACADO', reemplazadoPor: null },
    ]
  })
  expect(api).toBeTruthy()
  // Alto suficiente para que la captura muestre todas las tarjetas (el contenido se desplaza dentro de la página).
  for (const [ancho, alto] of [[1366, 1500], [390, 2200]] as const) {
    await page.setViewportSize({ width: ancho, height: alto })
    api.sinTelefono = [
      { id: 'ana', nombre: 'Ana Prueba', tipo: 'residente', unidad: { id: 'u310', clave: 'UNO-A-310' } },
      { id: 'jose', nombre: 'José Muestra', tipo: 'residente', unidad: { id: 'u204', clave: 'UNO-A-204' } },
    ]
    const foto = (nombre: string) => page.screenshot({ path: `${dir}/t23-${nombre}-${ancho}.png`, fullPage: true })
    await page.goto('/titular/maria/cobrar')
    await expect(page.getByRole('group', { name: 'TAG 10000002' })).toBeVisible()
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    await nuevoN(page, 1).getByLabel(NUMERO).fill('1000')
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    await nuevoN(page, 2).getByLabel(NUMERO).press('Enter')
    await elegirMetodo(page)
    await expect(confirmar(page)).toBeEnabled()
    await expect(talon(page)).toContainText('TAG nuevo (sin número)')
    // Pasado el debounce y el cálculo, no durante.
    await page.waitForTimeout(700)
    await expect(confirmar(page)).toBeEnabled()
    await foto('tag-nuevo')
    await page.goto('/titular/maria/cobrar')
    await expect(page.getByRole('group', { name: 'TAG 10000002' })).toBeVisible()
    await page.getByRole('group', { name: 'TAG 10000002' }).getByRole('button', { name: 'Reponer', exact: true }).click()
    await page.getByLabel(/Número del TAG nuevo que repone/).fill('10000777')
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    await nuevoN(page, 1).getByLabel(NUMERO).fill('10000888')
    await expect(talon(page)).toContainText('Al confirmar')
    // El cálculo ya terminó (Confirmar se desactiva mientras calcula): la captura no sale a medio debounce.
    await elegirMetodo(page)
    await expect(confirmar(page)).toBeEnabled()
    await expect(talon(page)).toContainText('$')
    await foto('reposicion')
    await confirmar(page).click()
    await expect(page.getByRole('region', { name: 'Qué pasó con cada TAG' })).toBeVisible()
    await foto('confirmacion')
    await page.getByRole('button', { name: 'Solicitar anulación' }).click()
    await expect(page.getByRole('region', { name: /Solicitar anulación del ticket/ })).toBeVisible()
    await foto('anulacion-recuadro')
    await page.goto('/solicitudes')
    await expect(page.getByRole('region', { name: 'Detalle de la solicitud' })).toContainText('10000777 se cancelará')
    await foto('anulacion-bandeja')
    await page.goto('/carga')
    await expect(page.getByRole('region', { name: /Salen por reposición/ }).or(page.getByText(/solo.*escritorio|escritorio/i)).first()).toBeVisible()
    await foto('carga')
    await page.goto('/reportes/sin-telefono')
    await expect(page.getByText('2 titulares sin teléfono')).toBeVisible()
    await foto('sin-telefono')
    api.sinTelefono = []
    await page.goto('/reportes/sin-telefono')
    await expect(page.getByText(/Todos los titulares/)).toBeVisible()
    await foto('sin-telefono-vacia')
  }
})

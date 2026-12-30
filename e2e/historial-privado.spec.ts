import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, PERSONAS } from './api-falsa'
import { elegirMetodo } from './metodo'

// El historial del navegador sobrevive a salir y a cambiar de privada: lo que una persona dejó a medias no lo ve ni lo confirma otra, ni ella
// misma en otra privada. API simulada con datos ficticios.

const NOMBRE = 'Rosa Pendiente'
const TELEFONO = '5555550102'
const NOTA = 'Paga los viernes, avisar en la caseta.'
const MOTIVO = 'Motivo escrito a mano por la caja'
const DE_LA_PERSONA = [NOMBRE, TELEFONO, NOTA, 'ABC1234', '10000881', MOTIVO]

async function identificarse(page: Page, usuario: string, privada = 'Demo Norte') {
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (PERSONAS[usuario]!.privadas.length > 1) {
    await page.getByRole('radio', { name: new RegExp(privada) }).click()
    await page.getByRole('button', { name: `Entrar a ${privada}` }).click()
  }
  await expect(page).toHaveURL('/')
}
async function entrar(page: Page, usuario = 'caja.norte', api = new ApiFalsa()) {
  await api.instalar(page)
  await page.goto('/entrar')
  await identificarse(page, usuario)
  return api
}
const salir = async (page: Page) => {
  await page.getByRole('button', { name: 'Salir', exact: true }).click()
  await expect(page).toHaveURL('/entrar')
}
const aCaja = async (page: Page) => {
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /^Caja/ }).click()
  await expect(page).toHaveURL('/')
}

async function llenarAlta(page: Page) {
  await page.getByRole('main').getByRole('button', { name: /^Dar de alta/ }).click()
  await expect(page).toHaveURL('/alta')
  await page.getByLabel('Nombre', { exact: true }).fill(NOMBRE)
  await page.getByLabel('Teléfono').fill(TELEFONO)
  await page.getByLabel('Nota (opcional)').fill(NOTA)
}
async function altaPorCobrar(page: Page) {
  await llenarAlta(page)
  await page.getByLabel('Unidad (obligatoria)').fill('uno')
  await page.getByRole('option', { name: /UNO-A-102/ }).click()
  await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
  await page.getByRole('option', { name: 'Propietario' }).click()
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: 'Agregar vehículo' }).click()
  await page.getByLabel('Placas del vehículo 1 (opcional)').fill('ABC1234')
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: 'Agregar TAG' }).click()
  await page.getByLabel(/^Número de TAG 1/).fill('10000881')
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
  await enElCobro(page)
}
const enElCobro = (page: Page) => expect(page.getByRole('heading', { name: `Alta y cobro de ${NOMBRE}` })).toBeVisible()

/** Nada de la persona en la pantalla, en los campos, en la entrada del historial ni en lo guardado; y nada que confirmar. */
async function sinRastro(page: Page, donde: string) {
  await page.waitForTimeout(300)
  const todo = await page.evaluate(() => JSON.stringify([
    document.body.innerText, Array.from(document.querySelectorAll<HTMLInputElement>('input, textarea'), (e) => e.value), history.state, { ...sessionStorage }, { ...localStorage },
  ]))
  expect(DE_LA_PERSONA.filter((x) => todo.includes(x)), donde).toEqual([])
  await expect(page.getByRole('button', { name: /^Confirmar/ }), donde).toHaveCount(0)
}
/** Recorre el historial de la pestaña hacia atrás, recarga en cada parada y luego hacia adelante. */
async function recorrer(page: Page, pasos: number) {
  for (let i = 1; i <= pasos; i++) {
    await page.goBack()
    await sinRastro(page, `Atrás ${i}: ${page.url()}`)
    await page.reload()
    await sinRastro(page, `recargar tras Atrás ${i}: ${page.url()}`)
  }
  for (let i = 1; i <= pasos; i++) {
    await page.goForward()
    await sinRastro(page, `Adelante ${i}: ${page.url()}`)
  }
}

test.describe('otro usuario', () => {
  test('sale con un alta por cobrar: ni Atrás, ni Adelante, ni recargar la enseñan', async ({ page }) => {
    const api = await entrar(page)
    await altaPorCobrar(page)
    await aCaja(page)
    await salir(page)
    await identificarse(page, 'super.norte')
    await recorrer(page, 3)
    expect(api.peticiones).not.toContain('POST /api/v1/tickets')
  })

  test('regresó al alta por la ruta antes de salir', async ({ page }) => {
    await entrar(page)
    await altaPorCobrar(page)
    await page.getByRole('navigation', { name: 'Ruta' }).getByRole('link', { name: 'Alta de titular' }).click()
    await expect(page.getByText('Paso 4 de 4 · Resumen')).toBeVisible()
    await aCaja(page)
    await salir(page)
    await identificarse(page, 'super.norte')
    await recorrer(page, 3)
  })

  test('la sesión venció con el cobro abierto', async ({ page }) => {
    const api = await entrar(page)
    await altaPorCobrar(page)
    // Se entera al pedir lo de Caja: el cobro queda atrás en el historial.
    api.vencida = true
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /^Caja/ }).click()
    await expect(page).toHaveURL('/entrar')
    await identificarse(page, 'super.norte')
    await recorrer(page, 3)
  })

  test('recarga con la sesión ya de otra persona', async ({ page }) => {
    const api = await entrar(page)
    await altaPorCobrar(page)
    // Como al restaurar la pestaña al día siguiente: la cookie ya es de quien entró después.
    api.persona = PERSONAS['super.norte']!
    await page.reload()
    await expect(page).toHaveURL('/')
    await sinRastro(page, 'recargar')
  })

  test('sale desde otra pestaña y ahí entra alguien más: esta se vacía sola', async ({ page, context }) => {
    const api = await entrar(page)
    await altaPorCobrar(page)
    const otra = await context.newPage()
    await api.instalar(otra)
    await otra.goto('/')
    await salir(otra)
    await expect(page).toHaveURL('/entrar')
    await sinRastro(page, 'al salir en la otra')
    await identificarse(otra, 'super.norte')
    await page.goto('/')
    await expect(page.getByText('super.norte').first()).toBeVisible()
    await recorrer(page, 2)
    expect(api.peticiones).not.toContain('POST /api/v1/tickets')
  })

  test('en otra pestaña cambia quién está sin que esta se entere: al volver a verse se vacía', async ({ page }) => {
    const api = await entrar(page)
    await llenarAlta(page)
    api.persona = PERSONAS['super.norte']!
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(page).toHaveURL('/')
    await expect(page.getByText('super.norte').first()).toBeVisible()
    await sinRastro(page, 'al volver a verse')
  })

  test('«Agregar TAG» tampoco pasa', async ({ page }) => {
    await entrar(page)
    await page.goto('/titular/maria/agregar-tag')
    await page.getByLabel('Número de TAG 1 (8 dígitos)').fill('10000881')
    await page.getByRole('button', { name: /^Cobrar/ }).click()
    await expect(page).toHaveURL('/titular/maria/cobrar')
    await expect(page.getByText('10000881').first()).toBeVisible()
    await aCaja(page)
    await salir(page)
    await identificarse(page, 'super.norte')
    await recorrer(page, 2)
  })

  test('el cobro que reanuda, con su motivo, tampoco pasa; a quien lo escribió se le conserva al recargar', async ({ page }) => {
    const api = new ApiFalsa()
    api.hoyPrivada = '2026-12-24'
    api.deudaDePropuesta = []
    api.api036 = true
    Object.assign((api.titulares.get('maria')!.tags as object[])[0]!, { pagadoHasta: '2026-09', estadoCobranza: 'SUSPENDER', mesesAtraso: 3, suspendido: { desde: '2026-10', vigente: true, adeudoPrevio: null } })
    await entrar(page, 'caja.norte', api)
    await page.goto('/titular/maria')
    await page.getByRole('button', { name: /^Reanudar el TAG/ }).click()
    await page.getByRole('dialog').getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill(MOTIVO)
    await page.getByRole('dialog').getByRole('button', { name: 'Ir a cobrar' }).click()
    const seReactiva = page.getByText('Se reactiva al confirmar.')
    await expect(seReactiva.first()).toBeVisible()
    await page.reload()
    await expect(seReactiva.first()).toBeVisible()
    await aCaja(page)
    await salir(page)
    await identificarse(page, 'super.norte')
    await recorrer(page, 2)
  })
})

test.describe('otra privada', () => {
  const cambiarASur = async (page: Page) => {
    await page.getByRole('button', { name: /Cambiar de privada/ }).click()
    await page.getByRole('menuitem', { name: /Demo Sur/ }).click()
    // Con algo a medias pregunta antes.
    const cambiar = page.getByRole('dialog').getByRole('button', { name: /^Cambiar/ })
    if (await cambiar.isVisible()) await cambiar.click()
    await expect(page.getByText('Ahora trabajas en Demo Sur')).toBeVisible()
  }

  test('la misma persona cambia de privada: el alta no la sigue', async ({ page }) => {
    await entrar(page, 'caja.ambas')
    await altaPorCobrar(page)
    await cambiarASur(page)
    await sinRastro(page, 'al cambiar')
    await recorrer(page, 2)
  })

  test('cambia de privada en otra pestaña: esta deja el alta', async ({ page, context }) => {
    const api = await entrar(page, 'caja.ambas')
    await altaPorCobrar(page)
    const otra = await context.newPage()
    await api.instalar(otra)
    await otra.goto('/')
    await cambiarASur(otra)
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('navigation', { name: 'Principal' })).toContainText('Demo Sur')
    await sinRastro(page, 'al cambiar en la otra')
    await recorrer(page, 2)
  })
})

test('una entrada del historial de antes, con los datos adentro, se ignora y se limpia', async ({ page }) => {
  await entrar(page)
  for (const [ruta, usr] of [
    ['/alta/cobrar', { alta: { nombre: NOMBRE, titular: { tipo: 'proveedor', nombre: NOMBRE, celular: TELEFONO }, tags: [{ numero: '10000881' }] } }],
    ['/alta', { restaurar: { tipo: 'proveedor', d: { nombre: NOMBRE, celular: TELEFONO }, unidad: null, vehiculos: [], tags: [] } }],
    ['/titular/maria/cobrar', { anula: 't98', motivo: MOTIVO }],
  ] as const) {
    await page.evaluate(([r, u]) => history.replaceState({ usr: u, key: 'vieja', idx: 0 }, '', r), [ruta, usr] as const)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await sinRastro(page, ruta)
  }
})

test.describe('la misma persona no pierde nada', () => {
  test('va a Caja y regresa con la flecha; recarga y regresa por la ruta', async ({ page }) => {
    await entrar(page)
    await altaPorCobrar(page)
    await aCaja(page)
    await page.goBack()
    await enElCobro(page)
    await page.reload()
    await enElCobro(page)
    await page.getByRole('navigation', { name: 'Ruta' }).getByRole('link', { name: 'Alta de titular' }).click()
    await expect(page.getByText('Paso 4 de 4 · Resumen')).toBeVisible()
    await expect(page.getByText(NOTA)).toBeVisible()
    await page.reload()
    await expect(page.getByText(NOTA)).toBeVisible()
    await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
    await enElCobro(page)
  })

  test('abre otra pestaña y vuelve a esta: el alta sigue', async ({ page, context }) => {
    const api = await entrar(page)
    await altaPorCobrar(page)
    const otra = await context.newPage()
    await api.instalar(otra)
    await otra.goto('/')
    await expect(otra.getByText('caja.norte').first()).toBeVisible()
    await page.waitForTimeout(500)
    await enElCobro(page)
  })

  test('sin almacenamiento: «Atrás» y la flecha funcionan, y salir también lo borra', async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => { throw new DOMException('bloqueado', 'QuotaExceededError') }
    })
    await entrar(page)
    await altaPorCobrar(page)
    await page.getByRole('button', { name: 'Atrás', exact: true }).click()
    await expect(page.getByText(NOTA)).toBeVisible()
    await page.goForward()
    await enElCobro(page)
    await aCaja(page)
    await salir(page)
    await identificarse(page, 'super.norte')
    for (let i = 0; i < 3; i++) { await page.goBack(); await sinRastro(page, `Atrás ${i + 1}`) }
  })
})

test.describe('el ticket recién cobrado se imprime solo una vez', () => {
  const pdf = (api: ApiFalsa) => api.peticiones.filter((x) => /^GET \/api\/v1\/tickets\/[^/]+\/pdf$/.test(x)).length
  const enElTicket = async (page: Page) => {
    await expect(page).toHaveURL(/\/ticket\//)
    await expect(page.getByRole('button', { name: /Reimprimir/ })).toBeVisible()
    await page.waitForTimeout(300)
  }
  async function cobrar(page: Page, usuario: string) {
    const api = await entrar(page, usuario)
    await page.goto('/titular/maria')
    await page.getByRole('button', { name: /^Cobrar/ }).first().click()
    await elegirMetodo(page)
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    await enElTicket(page)
    await expect.poll(() => pdf(api)).toBe(1)
    return api
  }

  test('regresar con la flecha o recargar no lo imprime otra vez; «Reimprimir» sí', async ({ page }) => {
    const api = await cobrar(page, 'caja.norte')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page).toHaveURL('/')
    await page.goBack()
    await enElTicket(page)
    await page.reload()
    await enElTicket(page)
    expect(pdf(api)).toBe(1)
    await page.getByRole('button', { name: /Reimprimir/ }).click()
    await expect.poll(() => pdf(api)).toBe(2)
  })

  test('ni para otra persona que entra después', async ({ page }) => {
    const api = await cobrar(page, 'caja.norte')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await salir(page)
    await identificarse(page, 'super.norte')
    for (let i = 0; i < 4 && !page.url().includes('/ticket/'); i++) { await page.goBack(); await page.waitForTimeout(300) }
    await enElTicket(page)
    expect(pdf(api)).toBe(1)
  })

  test('ni si otra persona entra en otra pestaña con el ticket abierto', async ({ page }) => {
    const api = await cobrar(page, 'caja.norte')
    api.persona = PERSONAS['super.norte']!
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(page).toHaveURL('/')
    await expect(page.getByText('super.norte').first()).toBeVisible()
    await page.waitForTimeout(300)
    expect(pdf(api)).toBe(1)
  })

  test('ni en otra privada', async ({ page }) => {
    const api = await cobrar(page, 'caja.ambas')
    await page.getByRole('button', { name: /Cambiar de privada/ }).click()
    await page.getByRole('menuitem', { name: /Demo Sur/ }).click()
    await expect(page.getByText('Ahora trabajas en Demo Sur')).toBeVisible()
    for (let i = 0; i < 4 && !page.url().includes('/ticket/'); i++) { await page.goBack(); await page.waitForTimeout(300) }
    await expect(page).toHaveURL(/\/ticket\//)
    await page.waitForTimeout(500)
    expect(pdf(api)).toBe(1)
  })
})

for (const [caso, falla] of [['un 500', 500], ['sin red', null]] as const) {
  test(`si no se pudo preguntar quién está (${caso}), el cobro no se vacía`, async ({ page }) => {
    await entrar(page)
    await altaPorCobrar(page)
    let preguntas = 0
    await page.route('**/api/v1/sesion', (r) => {
      if (r.request().method() !== 'GET') return r.fallback()
      preguntas++
      return falla ? r.fulfill({ status: falla, contentType: 'application/json', body: JSON.stringify({ codigo: 'ERROR', mensaje: 'Falla de prueba.' }) }) : r.abort('failed')
    })
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect.poll(() => preguntas).toBeGreaterThan(0)
    await page.waitForTimeout(500)
    await expect(page).toHaveURL('/alta/cobrar')
    await enElCobro(page)
    // Sigue completo: al recargar, ya con respuesta, se puede seguir cobrando.
    await page.unroute('**/api/v1/sesion')
    await page.reload()
    await enElCobro(page)
  })
}

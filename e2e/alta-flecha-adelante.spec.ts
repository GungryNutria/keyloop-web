import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { EntregaFalsa } from './entrega-falsa'
import { elegirMetodo } from './metodo'

// Regresar del cobro, corregir y volver a él con las flechas del navegador, sin tocar «Cobrar el alta»: nunca se cobra lo de antes. Con algo
// corregido se abre el alta con lo corregido; sin corregir nada, el cobro. API simulada con datos ficticios.

async function entrar(page: Page, usuario = 'caja.norte', preparar?: (api: ApiFalsa) => Promise<unknown>) {
  const api = new ApiFalsa()
  api.metodosPago = { activos: ['efectivo', 'tarjeta', 'transferencia'], porOmision: 'efectivo' }
  if (preparar) await preparar(api)
  else await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await expect(page).toHaveURL('/')
  return api
}
const siguiente = (page: Page) => page.getByRole('button', { name: /^Siguiente/ }).click()
const volver = (page: Page) => page.getByRole('button', { name: /^Volver|^Atrás/ }).click()
const enElResumen = (page: Page) => expect(page.getByText('Paso 4 de 4 · Resumen')).toBeVisible()
const migaja = (page: Page) => page.getByRole('navigation', { name: 'Ruta' }).getByRole('link', { name: 'Alta de titular' }).click()
const botonAtras = (page: Page) => page.getByRole('button', { name: 'Atrás', exact: true }).click()
const enElCobro = (page: Page, nombre = 'Rosa Pendiente') => expect(page.getByRole('heading', { name: `Alta y cobro de ${nombre}` })).toBeVisible()

async function hastaElCobro(page: Page) {
  await page.goto('/alta')
  await page.getByLabel('Nombre', { exact: true }).fill('Rosa Pendiente')
  await page.getByLabel('Teléfono').fill('5555550102')
  await page.getByLabel('Nota (opcional)').fill('Paga los viernes, avisar en la caseta.')
  await page.getByLabel('Unidad (obligatoria)').fill('uno')
  await page.getByRole('option', { name: /UNO-A-102/ }).click()
  // Obligatorio en el alta (#158).
  await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
  await page.getByRole('option', { name: 'Propietario' }).click()
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: 'Agregar vehículo' }).click()
  // «Agregar vehículo» lleva el foco a la marca un instante después: sin esperarlo, a veces las placas se escriben ahí.
  await expect(page.locator('#alta-veh-0')).toBeFocused()
  await page.getByLabel('Placas del vehículo 1 (opcional)').fill('ABC1234')
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: 'Agregar TAG' }).click()
  await page.getByLabel(/^Número de TAG 1/).fill('10000881')
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
  await expect(page.getByRole('heading', { name: 'Alta y cobro de Rosa Pendiente' })).toBeVisible()
}


interface Cobrado { alta: { titular: { nombre: string }; vehiculos: { placas: string }[]; tags: { numero: string }[] } }
/** Confirma y dice qué se mandó. */
async function cobrado(page: Page, api: ApiFalsa) {
  await elegirMetodo(page)
  await page.getByRole('button', { name: /^Confirmar/ }).click()
  await expect(page).toHaveURL(/\/ticket\//)
  expect(api.tickets).toHaveLength(1)
  const { alta } = api.tickets[0] as Cobrado
  return [alta.titular.nombre, alta.vehiculos[0]!.placas, alta.tags[0]!.numero]
}
/** Desde el Resumen: corrige y regresa a él. */
const CORRIGE = {
  TAG: async (page: Page) => { await volver(page); await page.getByLabel(/^Número de TAG 1/).fill('10000882'); await siguiente(page) },
  vehículo: async (page: Page) => { await volver(page); await volver(page); await page.getByLabel('Placas del vehículo 1 (opcional)').fill('XYZ9876'); await siguiente(page); await siguiente(page) },
  titular: async (page: Page) => {
    for (let i = 0; i < 3; i++) await volver(page)
    await page.getByLabel('Nombre', { exact: true }).fill('Rosa Corregida')
    for (let i = 0; i < 3; i++) await siguiente(page)
  },
} as const
const QUEDA = { TAG: ['Rosa Pendiente', 'ABC1234', '10000882'], vehículo: ['Rosa Pendiente', 'XYZ9876', '10000881'], titular: ['Rosa Corregida', 'ABC1234', '10000881'] } as const
const RUTAS: Record<string, { regresa: (page: Page) => Promise<unknown>; alCobro: (page: Page) => Promise<unknown> }> = {
  'el botón «Atrás» y la flecha de adelante': { regresa: botonAtras, alCobro: (p) => p.goForward() },
  'las flechas de atrás y de adelante': { regresa: (p) => p.goBack(), alCobro: (p) => p.goForward() },
  'recargar el cobro, «Atrás» y adelante': { regresa: async (p) => { await p.reload(); await botonAtras(p) }, alCobro: (p) => p.goForward() },
  'la ruta «Alta de titular» y la flecha de atrás': { regresa: migaja, alCobro: (p) => p.goBack() },
}

for (const [como, { regresa, alCobro }] of Object.entries(RUTAS)) {
  test.describe(como, () => {
    for (const que of ['TAG', 'vehículo', 'titular'] as const) {
      test(`corrige ${que}: vuelve al alta con lo corregido y eso se cobra`, async ({ page }) => {
        const api = await entrar(page)
        await hastaElCobro(page)
        await regresa(page)
        await enElResumen(page)
        await CORRIGE[que](page)
        await enElResumen(page)
        await alCobro(page)
        await enElResumen(page)
        await expect(page).toHaveURL('/alta')
        for (const x of QUEDA[que].slice(1)) await expect(page.getByText(x)).toBeVisible()
        // Recargar conserva lo corregido, y la otra entrada del historial también lo tiene.
        await page.reload()
        await enElResumen(page)
        await (como.startsWith('la ruta') ? page.goForward() : page.goBack())
        await enElResumen(page)
        for (const x of QUEDA[que].slice(1)) await expect(page.getByText(x)).toBeVisible()
        await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
        await enElCobro(page, QUEDA[que][0])
        expect(await cobrado(page, api)).toEqual(QUEDA[que])
      })
    }
    test('sin corregir nada, abre el cobro', async ({ page }) => {
      const api = await entrar(page)
      await hastaElCobro(page)
      await regresa(page)
      await enElResumen(page)
      // Ver los pasos no es corregir.
      await volver(page)
      await siguiente(page)
      await enElResumen(page)
      await alCobro(page)
      await enElCobro(page)
      expect(await cobrado(page, api)).toEqual(['Rosa Pendiente', 'ABC1234', '10000881'])
    })
  })
}

test('corregir y cobrar otra vez: el cobro de antes, en el historial, ya es el corregido', async ({ page }) => {
  const api = await entrar(page)
  await hastaElCobro(page)
  await migaja(page)
  await CORRIGE.TAG(page)
  await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
  await enElCobro(page)
  await page.goBack()
  await enElResumen(page)
  await page.goBack()
  await enElCobro(page)
  expect(await cobrado(page, api)).toEqual(QUEDA.TAG)
})

test('corregir, cobrar, regresar, corregir otra vez y recargar: queda lo último', async ({ page }) => {
  const api = await entrar(page)
  await hastaElCobro(page)
  await page.goBack()
  await enElResumen(page)
  await CORRIGE.TAG(page)
  await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
  await enElCobro(page)
  await page.goBack()
  await enElResumen(page)
  await volver(page)
  await page.getByLabel(/^Número de TAG 1/).fill('10000884')
  await siguiente(page)
  await enElResumen(page)
  await page.reload()
  await enElResumen(page)
  await expect(page.getByText('10000884')).toBeVisible()
  await page.goForward()
  await enElResumen(page)
  await expect(page.getByText('10000884')).toBeVisible()
  await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
  await enElCobro(page)
  expect(await cobrado(page, api)).toEqual(['Rosa Pendiente', 'ABC1234', '10000884'])
})

test('abrir otra alta en medio: con la flecha, la corregida sigue', async ({ page }) => {
  await entrar(page)
  await hastaElCobro(page)
  await page.goBack()
  await enElResumen(page)
  await CORRIGE.TAG(page)
  await enElResumen(page)
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /^Caja/ }).click()
  await expect(page).toHaveURL('/')
  await page.getByRole('main').getByRole('button', { name: /^Dar de alta/ }).click()
  await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('')
  await page.goBack()
  await expect(page).toHaveURL('/')
  await page.goBack()
  await enElResumen(page)
  await expect(page.getByText('10000882')).toBeVisible()
})

test('recargar a media corrección: abre en el mismo paso, y lo incompleto no se puede cobrar', async ({ page }) => {
  const api = await entrar(page)
  await hastaElCobro(page)
  await botonAtras(page)
  await enElResumen(page)
  for (let i = 0; i < 3; i++) await volver(page)
  await page.getByLabel('Nombre', { exact: true }).fill('')
  await page.reload()
  await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Teléfono')).toHaveValue('5555550102')
  await page.goForward()
  await expect(page.getByText('Paso 1 de 4 · Titular')).toBeVisible()
  await siguiente(page)
  await expect(page.getByText('Falta el nombre.')).toBeVisible()
  expect(api.tickets).toEqual([])
})

test('en el historial solo va la referencia; cancelar lo corregido lo borra', async ({ page }) => {
  await entrar(page)
  await hastaElCobro(page)
  await botonAtras(page)
  await enElResumen(page)
  await CORRIGE.titular(page)
  await enElResumen(page)
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toMatch(/Rosa|ABC1234|10000881|5555550102/)
  for (let i = 0; i < 3; i++) await volver(page)
  await page.getByRole('button', { name: /^Cancelar/ }).click()
  await expect(page).toHaveURL('/')
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('caja.altaEnCurso.')))).toEqual([])
})

test('la entrega sin cobro de un personal especial', async ({ page }) => {
  let entregas!: EntregaFalsa
  await entrar(page, 'super.norte', async (api) => { entregas = new EntregaFalsa(api); await api.instalar(page); await entregas.instalar(page, 'supervisor') })
  await page.goto('/alta')
  await page.getByRole('button', { name: 'Personal especial', exact: true }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Pedro Pendiente')
  await page.getByLabel('Teléfono').fill('5555550103')
  await page.getByLabel(/^Dependencia o motivo/).fill('Policía municipal')
  await siguiente(page)
  await siguiente(page)
  await page.getByRole('button', { name: 'Agregar TAG' }).click()
  await page.getByLabel(/^Número de TAG 1/).fill('10000881')
  await siguiente(page)
  await page.getByRole('button', { name: /^Ir a la entrega/ }).click()
  const enLaEntrega = () => expect(page.getByRole('heading', { name: 'Entrega de TAG a Pedro Pendiente' })).toBeVisible()
  await enLaEntrega()
  await botonAtras(page)
  await enElResumen(page)
  await page.goForward()
  await enLaEntrega()
  await botonAtras(page)
  await CORRIGE.TAG(page)
  await enElResumen(page)
  await page.goForward()
  await enElResumen(page)
  await expect(page.getByText('10000882')).toBeVisible()
  await page.getByRole('button', { name: /^Ir a la entrega/ }).click()
  await enLaEntrega()
  await page.getByRole('button', { name: /^Registrar entrega/ }).click()
  await expect(page).toHaveURL(/\/ticket\//)
  expect(entregas.tickets.map((t) => t.alta!.tags)).toEqual([[{ numero: '10000882' }]])
})

test.describe('«Agregar TAG»', () => {
  const numero = (page: Page) => page.getByLabel('Número de TAG 1 (8 dígitos)')
  const cobrar = (page: Page) => page.getByRole('button', { name: /^Cobrar/ }).click()
  async function hastaCobrar(page: Page) {
    const api = await entrar(page)
    await page.goto('/titular/maria/agregar-tag')
    await numero(page).fill('10000881')
    await cobrar(page)
    await expect(page).toHaveURL('/titular/maria/cobrar')
    await expect(page.getByText('10000881').first()).toBeVisible()
    await page.goBack()
    await expect(numero(page)).toBeVisible()
    return api
  }
  test('otro TAG y la flecha de adelante: vuelve a «Agregar TAG» con el nuevo, también al recargar, y ese se cobra', async ({ page }) => {
    const api = await hastaCobrar(page)
    await numero(page).fill('10000882')
    await page.goForward()
    await expect(page).toHaveURL('/titular/maria/agregar-tag')
    await expect(numero(page)).toHaveValue('10000882')
    await page.reload()
    await expect(numero(page)).toHaveValue('10000882')
    await page.goBack()
    await expect(numero(page)).toHaveValue('10000882')
    await cobrar(page)
    await expect(page).toHaveURL('/titular/maria/cobrar')
    await expect(page.getByText('10000882').first()).toBeVisible()
    await expect(page.getByText('10000881')).toHaveCount(0)
    await elegirMetodo(page)
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    await expect(page).toHaveURL(/\/ticket\//)
    expect((api.tickets[0] as Cobrado).alta.tags).toEqual([{ numero: '10000882' }])
  })
  for (const [como, cancelar] of [['Cancelar', (p: Page) => p.getByRole('button', { name: /^Cancelar/ }).click()], ['Esc', (p: Page) => numero(p).press('Escape')]] as const) {
    test(`${como} borra lo escrito al regresar del cobro`, async ({ page }) => {
      const api = await hastaCobrar(page)
      await numero(page).fill('10000882')
      const guardado = () => page.evaluate(() => Object.entries({ ...sessionStorage }).filter(([k]) => k.startsWith('caja.altaEnCurso.')).map(([, v]) => v).join())
      expect(await guardado()).toContain('10000882')
      await cancelar(page)
      await expect(page).toHaveURL('/titular/maria')
      expect(await guardado()).toBe('')
      // Hasta que se ve la ficha, la pantalla de antes sigue montada.
      await expect(numero(page)).toHaveCount(0)
      await page.goBack()
      await expect(numero(page)).toHaveValue('')
      expect(api.tickets).toEqual([])
    })
  }
  test('sin escribir nada, la flecha de adelante abre el cobro', async ({ page }) => {
    await hastaCobrar(page)
    await page.goForward()
    await expect(page).toHaveURL('/titular/maria/cobrar')
    await expect(page.getByText('10000881').first()).toBeVisible()
  })
})

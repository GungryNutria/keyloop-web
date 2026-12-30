import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { abrirAltaPorCobrar } from './alta-por-cobrar'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'
import { quieto } from './quieto'

// SCRUM-76: se pierde la respuesta de un cobro, la cajera sale (o recarga) y regresa. Solo puede reintentar ese mismo envío, con su llave y su cuerpo:
// queda un ticket. API simulada y datos ficticios.

const TICKETS = /^POST \/api\/v1\/tickets$/
const pregunta = (page: Page) => page.getByRole('dialog', { name: '¿Salir sin saber si se guardó?' })
const salirDelCobro = (page: Page) => pregunta(page).getByRole('button', { name: 'Salir del cobro' }).click()
const confirmar = (page: Page) => page.getByRole('button', { name: /^(Confirmar|Anular y)/ })
const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
const reintentar = (page: Page) => page.getByRole('main').getByRole('button', { name: 'Reintentar', exact: true })
const guardado = (page: Page) => page.evaluate(() => ({ historial: JSON.stringify(history.state), pestana: JSON.stringify({ ...sessionStorage }) }))
const atras = (page: Page) => page.evaluate(() => history.back())
const adelante = (page: Page) => page.evaluate(() => history.forward())

async function entrar(page: Page, usuario = 'caja.norte', preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  preparar?.(api)
  await api.instalar(page)
  const envios: { llave: string; cuerpo: string | null }[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/v1/tickets')) envios.push({ llave: r.headers()['idempotency-key'] ?? '', cuerpo: r.postData() }) })
  // Recargar en duda lo pregunta el navegador: se acepta.
  page.on('dialog', (d) => void d.accept())
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  if (usuario === 'caja.ambas') await page.getByRole('button', { name: /^Entrar a/ }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  return { api, envios }
}
const porLaFicha = async (page: Page) => { await page.getByRole('button', { name: /^Cobrar/ }).first().click(); await expect(page).toHaveURL('/titular/maria/cobrar') }

async function perder(page: Page, api: ApiFalsa) {
  api.pierdeRespuesta = TICKETS
  await confirmar(page).last().click()
  await expect(talon(page).getByRole('button', { name: /^Reintentar/ })).toBeEnabled()
  api.pierdeRespuesta = null
}

/** Al regresar solo se puede reintentar o cancelar: no hay nada que cambiar ni otro botón de cobrar. */
async function soloReintentar(page: Page) {
  await expect(page.getByRole('main').getByRole('alert')).toContainText('No sabemos si el ticket se guardó. Toca Reintentar')
  await expect(reintentar(page)).toBeFocused()
  await expect(confirmar(page)).toHaveCount(0)
  await expect(talon(page)).toHaveCount(0)
  await expect(page.getByRole('main').locator('input, select, textarea, [aria-pressed]')).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('button')).toHaveText(['Reintentar', /^Cancelar/])
}

async function seResuelve(page: Page, { api, envios }: Awaited<ReturnType<typeof entrar>>) {
  await reintentar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1$/)
  await expect(pregunta(page)).toHaveCount(0)
  expect(envios).toHaveLength(2)
  expect(envios[1]).toEqual(envios[0])
  expect(api.tickets).toHaveLength(1)
  expect((await guardado(page)).pestana).not.toContain('.duda.')
}

interface Caso { persona: string; /** El saldo cubre todo: no pide método. */ enCeros?: boolean; preparar?: (api: ApiFalsa) => void; abrir: (page: Page) => Promise<unknown>; /** La pantalla de antes. */ antes: (page: Page) => Promise<unknown> }
const CASOS: Record<string, Caso> = {
  'un cobro normal': {
    persona: 'María Ejemplo',
    abrir: async (page) => { await page.goto('/titular/maria'); await porLaFicha(page) },
    antes: (page) => expect(page).toHaveURL('/titular/maria'),
  },
  'un alta': {
    persona: 'Rosa Ficticia',
    abrir: async (page) => {
      const siguiente = () => page.getByRole('button', { name: /^Siguiente/ }).click()
      await page.goto('/alta')
      await page.getByLabel('Nombre', { exact: true }).fill('Rosa Ficticia')
      await page.getByLabel('Teléfono').fill('5555550102')
      await page.getByLabel('Unidad (obligatoria)').fill('uno')
      await page.getByRole('option', { name: /UNO-A-102/ }).click()
      await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
      await page.getByRole('option', { name: 'Propietario' }).click()
      await siguiente()
      await siguiente()
      await page.getByRole('button', { name: 'Agregar TAG' }).click()
      await page.getByLabel(/^Número de TAG 1/).fill('10000777')
      await siguiente()
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
      await expect(page).toHaveURL('/alta/cobrar')
    },
    antes: (page) => expect(page.getByRole('button', { name: /^Cobrar el alta/ })).toBeVisible(),
  },
  '«Agregar TAG»': {
    persona: 'María Ejemplo',
    abrir: async (page) => {
      await page.goto('/titular/maria/agregar-tag')
      await page.getByLabel(/^Número de TAG 1/).fill('10000888')
      await page.getByRole('button', { name: /^Cobrar/ }).click()
      await expect(page).toHaveURL('/titular/maria/cobrar')
    },
    antes: (page) => expect(page.getByLabel(/^Número de TAG 1/)).toBeVisible(),
  },
  '«Anular y cobrar»': {
    persona: 'María Ejemplo', enCeros: true,
    preparar: (api) => {
      api.precioMes = 10000
      api.deudaDePropuesta = [{ tagId: 'tm1', estado: 'MOROSO', desde: '2026-11', meses: 2 }]
      api.detalles = { t98: structuredClone(TICKET_98) }
    },
    abrir: async (page) => {
      await page.goto('/ticket/t98')
      await page.getByRole('button', { name: 'Anular y cobrar de nuevo' }).click()
      await page.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill('Se cobraron meses de más')
      await page.getByRole('button', { name: 'Seguir al cobro' }).click()
      await expect(page).toHaveURL('/titular/maria/cobrar')
    },
    antes: (page) => expect(page).toHaveURL('/ticket/t98'),
  },
}
const TICKET_98 = {
  id: 't98', folio: 98, estado: 'vigente', fecha: '2026-12-04T17:10:00.000Z', titular: { id: 'maria', nombre: 'María Ejemplo' }, cajero: { id: 'u1', nombre: 'caja.norte' }, autor: 'usuario',
  metodo: 'efectivo', referencia: null, observaciones: null, anuladoEn: null, anuladoMotivo: null, anuladoPor: null, anuladoAutorizoPor: null, anulacionSinAutorizacion: false,
  renglones: [{ tipo: 'mensual', tagId: 'tm1', numero: '10000001', desdeMes: '2026-11', hastaMes: '2027-03', mesesCubiertos: 5, mesesCobrados: 5, mesesRegalo: 0, cantidadRegalo: 0, vigenteHasta: null, cantidad: 5, precioUnitarioCentavos: 10000, importeCentavos: 50000 }],
  tags: [{ tagId: 'tm1', numero: '10000001', estadoActual: 'MOROSO', estadoNuevo: 'OK', suspensionActual: null, suspensionNueva: null, pagadoHastaAnterior: '2026-10', pagadoHastaNuevo: '2027-03', reanuda: null }],
  subtotalCentavos: 50000, ajusteCentavos: 0, descuentoCentavos: 0, extrasCentavos: 0, totalSinIvaCentavos: 50000, ivaBp: 0, ivaCentavos: 0, totalCentavos: 50000, descuento: null,
  saldoAFavorCentavos: 0, saldoAplicadoCentavos: 0, porCobrarCentavos: 50000, porDevolverCentavos: 0, saldoVenceEn: null,
  sustituyeA: null, sustituidoPor: null, devolucionSobrante: null, anulacionPendiente: null, tagsReutilizables: [], devolucion: null, saldoSinDevolver: null,
  plazoAnular: { hasta: '2026-12-06T17:10:00.000Z', vencido: false }, plazoCobrarDeNuevo: null,
} as unknown as ApiFalsa['detalles'][string]

for (const [nombre, caso] of Object.entries(CASOS)) {
  test(`${nombre}: atrás y adelante regresa a la duda, y «Reintentar» deja un solo ticket`, async ({ page }) => {
    const todo = await entrar(page, 'caja.norte', caso.preparar)
    await caso.abrir(page)
    if (!caso.enCeros) await elegirMetodo(page)
    await perder(page, todo.api)
    await atras(page)
    await salirDelCobro(page)
    await expect(talon(page)).toHaveCount(0)
    await caso.antes(page)
    await adelante(page)
    await soloReintentar(page)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(caso.persona)
    expect((await guardado(page)).historial).not.toMatch(/María|Rosa|10000|meses de más/)
    await seResuelve(page, todo)
  })

  test(`${nombre}: recargar regresa a la duda, y «Reintentar» deja un solo ticket`, async ({ page }) => {
    const todo = await entrar(page, 'caja.norte', caso.preparar)
    await caso.abrir(page)
    if (!caso.enCeros) await elegirMetodo(page)
    await perder(page, todo.api)
    await page.reload()
    await soloReintentar(page)
    await page.reload()
    await soloReintentar(page)
    await seResuelve(page, todo)
  })
}

async function enDuda(page: Page, usuario?: string) {
  const todo = await entrar(page, usuario)
  await CASOS['un cobro normal']!.abrir(page)
  await elegirMetodo(page)
  await perder(page, todo.api)
  return todo
}

test('salir por el menú y volver a cobrarle a la misma persona: también se resuelve primero', async ({ page }) => {
  const todo = await enDuda(page)
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /^Caja/ }).click()
  await salirDelCobro(page)
  await expect(page).toHaveURL('/')
  await page.goto('/titular/maria')
  await porLaFicha(page)
  await soloReintentar(page)
  const { violations } = await new AxeBuilder({ page }).include('main').analyze()
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  await page.setViewportSize({ width: 360, height: 740 })
  await expect(reintentar(page)).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.querySelector('main')!.scrollWidth - document.querySelector('main')!.clientWidth)).toBe(0)
  await seResuelve(page, todo)
})

for (const [ancho, alto] of [[1366, 768], [360, 740]] as const) {
  test(`a ${ancho}: el aviso dentro del cobro y al regresar`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: alto })
    const todo = await entrar(page)
    await CASOS['un cobro normal']!.abrir(page)
    await elegirMetodo(page)
    await expect(confirmar(page).last()).toBeEnabled()
    todo.api.pierdeRespuesta = TICKETS
    await confirmar(page).last().click()
    const boton = page.getByRole('main').getByRole('button', { name: /^Reintentar/ })
    await expect(boton).toBeInViewport({ ratio: 1 })
    todo.api.pierdeRespuesta = null
    const revisar = async (nombre: string) => {
      await quieto(page)
      const { violations } = await new AxeBuilder({ page }).include('main').analyze()
      expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
      expect(await page.evaluate(() => document.querySelector('main')!.scrollWidth - document.querySelector('main')!.clientWidth)).toBe(0)
      if (process.env.CAPTURAS_76) await page.screenshot({ path: `${process.env.CAPTURAS_76}/${nombre}-${ancho}.png` })
    }
    await revisar('dentro-del-cobro')
    await page.reload()
    await soloReintentar(page)
    await revisar('al-regresar')
  })
}

for (const [donde, regresar] of [['dentro del cobro', false], ['al regresar', true]] as const) {
  test(`un alta en duda y falta una firma, ${donde}: no se guardó, y «Volver a Firmas» lleva ahí`, async ({ page }) => {
    const { api, envios } = await entrar(page)
    await CASOS['un alta']!.abrir(page)
    await elegirMetodo(page)
    await perder(page, api)
    if (regresar) { await page.reload(); await soloReintentar(page) }
    await page.route('**/api/v1/tickets', (r) => r.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ codigo: 'DOCUMENTOS_REQUERIDOS', mensaje: 'Falta firmar.', detalles: { faltan: [], firmas: [{ clase: 'reglamento' }] } }) }))
    await page.getByRole('main').getByRole('button', { name: /^Reintentar/ }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'No se guardó el alta y no se cobró nada: falta firmar el reglamento. Vuelve a Firmas.' })).toBeVisible()
    await expect(page.locator('main [inert]')).toHaveCount(0)
    expect((await guardado(page)).pestana).not.toContain('.duda.')
    await page.getByRole('button', { name: 'Volver a Firmas' }).click()
    await expect(pregunta(page)).toHaveCount(0)
    await expect(page).toHaveURL('/alta')
    const alta = await page.evaluate(() => Object.entries(sessionStorage).find(([k]) => /^caja\.altaEnCurso\.[^.]+\.[^.]+$/.test(k))?.[1])
    expect(alta).toContain('Rosa Ficticia')
    expect(envios[1]).toEqual(envios[0])
  })
}

test('recargar con el ticket todavía en camino también lo recuerda', async ({ page }) => {
  const todo = await entrar(page)
  await CASOS['un cobro normal']!.abrir(page)
  await elegirMetodo(page)
  let soltar = () => {}
  const espera = new Promise<void>((ok) => { soltar = ok })
  await page.route('**/api/v1/tickets', async (r) => { await espera; await r.fallback().catch(() => undefined) }, { times: 1 })
  await confirmar(page).last().click()
  await expect.poll(() => todo.envios.length).toBe(1)
  await page.reload()
  await soloReintentar(page)
  soltar()
  await seResuelve(page, todo)
})

test('sin respuesta otra vez: sigue en duda y lo dice', async ({ page }) => {
  const todo = await enDuda(page)
  await page.reload()
  todo.api.pierdeRespuesta = TICKETS
  await reintentar(page).click()
  await expect(page.getByText('Sigue sin respuesta. Revisa la conexión y reintenta.')).toBeVisible()
  await expect(reintentar(page)).toBeEnabled()
  todo.api.pierdeRespuesta = null
  await reintentar(page).dblclick()
  await expect(page).toHaveURL(/\/ticket\/t1$/)
  expect(new Set(todo.envios.map((e) => e.llave)).size).toBe(1)
  expect(todo.api.tickets).toHaveLength(1)
})

test('un alta en duda que se corrige al regresar: «Cobrar el alta» no la cobra con otra llave', async ({ page }) => {
  const todo = await entrar(page)
  await CASOS['un alta']!.abrir(page)
  await elegirMetodo(page)
  await perder(page, todo.api)
  await atras(page)
  await salirDelCobro(page)
  await page.getByRole('button', { name: /^Volver|^Atrás/ }).click()
  await page.getByLabel(/^Número de TAG 1/).fill('10000778')
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
  await soloReintentar(page)
  await seResuelve(page, todo)
})

test('si la API contesta que no se guardó, lo dice y se puede cobrar de nuevo', async ({ page }) => {
  const todo = await enDuda(page)
  todo.api.tickets.length = 0
  await page.reload()
  await page.route('**/api/v1/tickets', (r) => r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ codigo: 'CAJA_CERRADA', mensaje: 'La caja ya se cerró.' }) }), { times: 1 })
  await reintentar(page).click()
  await expect(page.getByRole('alert').filter({ hasText: 'El ticket no se guardó. La caja ya se cerró.' })).toBeVisible()
  await expect(talon(page)).toBeVisible()
  expect((await guardado(page)).pestana).not.toContain('.duda.')
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(page).toHaveURL('/titular/maria')
  await expect(pregunta(page)).toHaveCount(0)
})

for (const [como, cancelar] of Object.entries({
  '«Cancelar»': (page: Page) => page.getByRole('main').getByRole('button', { name: /^Cancelar/ }).click(),
  Esc: (page: Page) => page.keyboard.press('Escape'),
})) {
  test(`${como} al regresar: «Seguir aquí» conserva la duda; aceptar la borra`, async ({ page }) => {
    await enDuda(page)
    await page.reload()
    await soloReintentar(page)
    await cancelar(page)
    await pregunta(page).getByRole('button', { name: 'Seguir aquí' }).click()
    await expect(pregunta(page)).toHaveCount(0)
    expect((await guardado(page)).pestana).toContain('.duda.')
    await cancelar(page)
    await salirDelCobro(page)
    await expect(page).toHaveURL('/titular/maria')
    expect((await guardado(page)).pestana).not.toContain('.duda.')
    await porLaFicha(page)
    await expect(talon(page)).toBeVisible()
  })
}

test('salir de la sesión la borra', async ({ page }) => {
  await enDuda(page)
  await page.reload()
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: 'Salir', exact: true }).click()
  await salirDelCobro(page)
  await expect(page).toHaveURL('/entrar')
  expect((await guardado(page)).pestana).not.toMatch(/\.duda\.|María/)
})

test('cambiar de privada la borra', async ({ page }) => {
  await enDuda(page, 'caja.ambas')
  await page.reload()
  await soloReintentar(page)
  await page.getByTestId('privada-activa').click()
  await page.getByRole('menuitem').filter({ hasNotText: 'Activa ahora' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cambiar y descartar' }).click()
  await expect(page).toHaveURL('/')
  expect((await guardado(page)).pestana).not.toMatch(/\.duda\.|María/)
})

test('a las 2 h caduca, como el alta en curso', async ({ page }) => {
  await enDuda(page)
  await page.evaluate(() => {
    for (const k of Object.keys(sessionStorage).filter((x) => x.includes('.duda.'))) {
      const g = JSON.parse(sessionStorage.getItem(k)!) as { guardadoEn: number; borrador: { desde: number }[] }
      g.guardadoEn -= 2 * 3600_000 + 1000
      sessionStorage.setItem(k, JSON.stringify(g))
    }
  })
  await page.reload()
  await expect(talon(page)).toBeVisible()
  expect((await guardado(page)).pestana).not.toContain('.duda.')
})

test('un alta que ya se guardó: «Ver al titular» no pregunta', async ({ page }) => {
  const { api } = await entrar(page)
  await abrirAltaPorCobrar(page, 'Rosa Ficticia', '10000777')
  await elegirMetodo(page)
  await perder(page, api)
  await page.route('**/api/v1/tickets', (r) => r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ codigo: 'ALTA_YA_REGISTRADA', mensaje: 'Esta alta ya se guardó.', detalles: { titularId: 'maria' } }) }))
  await talon(page).getByRole('button', { name: /^Reintentar/ }).click()
  await page.getByRole('button', { name: 'Ver al titular' }).first().click()
  await expect(page).toHaveURL('/titular/maria')
  await expect(pregunta(page)).toHaveCount(0)
  expect((await guardado(page)).pestana).not.toMatch(/\.duda\.|Rosa/)
})

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { EntregaFalsa } from './entrega-falsa'
import { elegirMetodo } from './metodo'

// Spec 042 (docs/diseno/042): el TAG de quien no paga mensualidad se entrega con un ticket, casi siempre en $0.00. API simulada y datos
// ficticios. Con CAPTURAS_042=<carpeta> guarda cada pantalla.

const NUEVO = '10000201'
const ROL: Record<string, string> = { 'caja.norte': 'cajero', 'super.norte': 'supervisor', 'admin.demo': 'administrador' }

async function entrar(page: Page, usuario: string, ruta: string, preparar?: (api: ApiFalsa, entregas: EntregaFalsa) => void) {
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  const entregas = new EntregaFalsa(api)
  preparar?.(api, entregas)
  await api.instalar(page)
  await entregas.instalar(page, ROL[usuario]!)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  await page.goto(ruta)
  return { api, entregas }
}

/** Sin violaciones graves de axe, sin nada fuera de la pantalla de lado y, en el celular, con botones de 44 px. */
async function revisar(page: Page, nombre: string) {
  // El pulso del botón con el foco no termina nunca.
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((x) => x.playState === 'running' && !((x.effect as KeyframeEffect).target as Element).closest('.MuiTouchRipple-root')).length)).toBe(0)
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  const graves = r.violations.filter((v) => (v.impact === 'serious' || v.impact === 'critical') && !(v.id === 'scrollable-region-focusable' && v.nodes.every((n) => n.target.join() === 'main')))
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`), nombre).toEqual([])
  expect(await page.evaluate(() => [document.documentElement, document.querySelector('main')!].map((e) => e.scrollWidth - e.clientWidth)), `${nombre}: desborde`).toEqual([0, 0])
  const { width, height } = page.viewportSize()!
  const carpeta = process.env.CAPTURAS_042
  if (!carpeta) return
  const alto = await page.evaluate(() => { const m = document.querySelector('main')!; return m.scrollHeight - m.clientHeight + window.innerHeight })
  await page.setViewportSize({ width, height: Math.max(height, Math.min(alto, 2400)) })
  await page.screenshot({ path: `${carpeta}/${nombre}-${width}.png` })
  await page.setViewportSize({ width, height })
}
const h1 = (page: Page, texto: string) => expect(page.getByRole('heading', { level: 1 })).toHaveText(texto)
const total = (page: Page, t: string) => expect(page.getByRole('status', { name: `Total ${t}`, exact: true })).toBeVisible()
const registrar = (page: Page) => page.getByRole('button', { name: /^Registrar entrega/ })
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })
const metodos = (page: Page) => page.getByRole('group', { name: /^Método/ })
const numeroNuevo = (page: Page) => page.getByLabel('Número del TAG nuevo (8 dígitos)')
const hoja = (page: Page) => page.getByRole('region', { name: 'Ticket 200' })

async function altaHastaResumen(page: Page, tipo: string) {
  await page.getByRole('button', { name: tipo, exact: true }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Oscar Ficticio')
  await page.getByLabel('Teléfono (WhatsApp)').fill('5555550141')
  await page.getByLabel(/^Dependencia o motivo/).fill('Policía municipal')
  for (const paso of ['Vehículos', 'TAGs']) {
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText(new RegExp(`^Paso \\d de 4 · ${paso}`))).toBeVisible()
  }
  await page.getByRole('button', { name: 'Agregar TAG', exact: true }).click()
  await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(NUEVO)
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await expect(page.getByText(/^Paso 4 de 4/)).toBeVisible()
}

for (const [ancho, alto] of [[1366, 768], [360, 740]] as const) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, ...(ancho === 360 ? { hasTouch: true, isMobile: true } : {}) })

    test('alta de un especial: resumen, entrega en $0.00 y ticket', async ({ page }) => {
      const { api, entregas } = await entrar(page, 'super.norte', '/alta')
      await altaHastaResumen(page, 'Personal especial')
      await expect(page.getByText('Personal especial, sin cobro. Al registrar la entrega se guarda todo y sale un ticket en $0.00.')).toBeVisible()
      await revisar(page, '01-resumen')
      await page.getByRole('button', { name: /^Ir a la entrega/ }).click()
      await h1(page, 'Entrega de TAG a Oscar Ficticio')
      await total(page, '$0.00')
      await expect(registrar(page)).toBeEnabled()
      await expect(metodos(page)).toHaveCount(0)
      await revisar(page, '02-entrega')
      await registrar(page).click()
      await expect(page).toHaveURL('/ticket/t200')
      await expect(hoja(page)).toContainText('Personal especial, sin cobro')
      await expect(hoja(page)).toContainText('Entrega sin cobro')
      await expect(hoja(page)).toContainText('Entra en la siguiente carga')
      await expect(hoja(page)).not.toContainText(/Pagado hasta|Efectivo/)
      await revisar(page, '03-ticket')
      expect(entregas.tickets).toMatchObject([{ alta: { titular: { tipo: 'personal_especial', dependenciaMotivo: 'Policía municipal' }, tags: [{ numero: NUEVO }] }, renglones: [], totalEsperadoCentavos: 0 }])
      expect(api.altas).toEqual([])
    })

    test('cobrar el TAG y un porta tag: cambia la leyenda y pide método', async ({ page }) => {
      const { entregas } = await entrar(page, 'super.norte', '/alta')
      await altaHastaResumen(page, 'Visita programada')
      await page.getByRole('button', { name: /^Ir a la entrega/ }).click()
      await total(page, '$0.00')
      await page.getByRole('checkbox', { name: 'Cobrar el TAG $200.00' }).check()
      await page.getByRole('button', { name: 'Un porta tag más' }).click()
      await total(page, '$230.00')
      await expect(page.getByText('Visita programada, sin mensualidad')).toBeVisible()
      await expect(confirmar(page)).toBeDisabled()
      await revisar(page, '04-con-cobro')
      await elegirMetodo(page)
      await confirmar(page).click()
      await expect(hoja(page)).toContainText('Efectivo · sin factura')
      await revisar(page, '05-ticket-con-cobro')
      expect(entregas.tickets).toMatchObject([{ metodo: 'efectivo', extras: { nuevoTag: 1, portaTag: 1 }, totalEsperadoCentavos: 23000 }])
    })

    test('desde la ficha: Cobrar encendido, sin mensualidades; otro TAG se entrega', async ({ page }) => {
      const { entregas } = await entrar(page, 'super.norte', '/titular/pedro')
      await expect(page.getByRole('button', { name: /^Cobrar/ })).toBeEnabled()
      await revisar(page, '06-ficha')
      await page.getByRole('button', { name: /^Cobrar/ }).click()
      await h1(page, 'Cobro a Pedro Prueba')
      await expect(page.getByText('No paga mensualidad. Agrega lo que se le vende o entrega.')).toBeVisible()
      await expect(confirmar(page)).toBeDisabled()
      await revisar(page, '07-cobro-vacio')
      await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
      await h1(page, 'Entrega de TAG a Pedro Prueba')
      await numeroNuevo(page).fill(NUEVO)
      await total(page, '$0.00')
      await expect(registrar(page)).toBeEnabled()
      await revisar(page, '08-otro-tag')
      await registrar(page).click()
      await expect(page).toHaveURL('/ticket/t200')
      expect(entregas.tickets).toMatchObject([{ titularId: 'pedro', alta: { tags: [{ numero: NUEVO }] }, renglones: [], totalEsperadoCentavos: 0 }])
    })

    test('reposición: en $0.00 y, si se quiere, cobrada', async ({ page }) => {
      const { entregas } = await entrar(page, 'super.norte', '/titular/pedro')
      await page.getByRole('button', { name: 'Reponer el TAG 10000100' }).click()
      await page.getByLabel('Número del TAG nuevo que repone al 10000100 (8 dígitos)').fill(NUEVO)
      await total(page, '$0.00')
      await expect(registrar(page)).toBeEnabled()
      await revisar(page, '09-reposicion')
      await page.getByRole('checkbox', { name: 'Cobrar la reposición $150.00' }).check()
      await total(page, '$150.00')
      await page.getByRole('checkbox', { name: 'Cobrar la reposición $150.00' }).uncheck()
      await total(page, '$0.00')
      await registrar(page).click()
      await expect(hoja(page)).toContainText('Reemplaza a 10000100')
      expect(entregas.tickets).toMatchObject([{ extras: { reposicion: [{ tagAnteriorId: 't-pedro', numeroNuevo: NUEVO }] }, totalEsperadoCentavos: 0 }])
      expect(entregas.tickets[0]!.extras!.reposicion![0]).not.toHaveProperty('cobrar')
      await revisar(page, '10-ticket-reposicion')
    })

    test('un cajero repone a un especial solo cobrándolo, y se le explica', async ({ page }) => {
      const { entregas } = await entrar(page, 'caja.norte', '/titular/pedro')
      await expect(page.getByRole('button', { name: 'Agregar TAG', exact: true })).toHaveCount(0)
      await page.getByRole('button', { name: 'Reponer el TAG 10000100' }).click()
      await page.getByLabel('Número del TAG nuevo que repone al 10000100 (8 dígitos)').fill(NUEVO)
      await total(page, '$150.00')
      const cobrar = page.getByRole('checkbox', { name: 'Cobrar la reposición $150.00' })
      await expect(cobrar).toBeChecked()
      await expect(cobrar).toBeDisabled()
      await expect(page.getByText('Sin cobro solo la hace un supervisor o un administrador.')).toBeVisible()
      await revisar(page, '11-reposicion-cajero')
      await elegirMetodo(page)
      await confirmar(page).click()
      await expect(page).toHaveURL('/ticket/t200')
      expect(entregas.tickets).toMatchObject([{ extras: { reposicion: [{ cobrar: true }] }, totalEsperadoCentavos: 15000 }])
    })

    test('anulada en $0.00 se entrega de nuevo; la reposición que se cobró abre cobrada', async ({ page }) => {
      const suTag = { origen: 'nuevo', vehiculoId: null, repone: null }
      const { entregas } = await entrar(page, 'admin.demo', '/ticket/t120', (api, e) => {
        const anulado = { folio: 120, estado: 'anulado', anuladoMotivo: 'Número equivocado', anuladoEn: '2026-12-05T17:30:00.000Z', anuladoPor: { id: 'u9', nombre: 'admin.demo' }, anuladoAutorizoPor: { id: 'u9', nombre: 'admin.demo' }, plazoAnular: null, plazoCobrarDeNuevo: { hasta: '2026-12-07T17:30:00.000Z', vencido: false } }
        api.detalles.t120 = e.detalle({ titularId: 'pedro', metodo: 'efectivo', renglones: [], alta: { tags: [{ numero: NUEVO }] } } as never, { ...anulado, id: 't120', tagsReutilizables: [{ tagId: 'n1', numero: NUEVO, ...suTag }] })
        api.detalles.t121 = e.detalle({ titularId: 'pedro', metodo: 'efectivo', renglones: [], extras: { reposicion: [{ tagAnteriorId: 't-pedro', numeroNuevo: NUEVO, cobrar: true }] } } as never, {
          ...anulado, id: 't121', folio: 121, saldoSinDevolver: { centavos: 15000, venceEn: '2026-12-07T17:30:00.000Z', estado: 'disponible' }, tagsReutilizables: [{ tagId: 'r1', numero: NUEVO, origen: 'reposicion', vehiculoId: null, repone: { tagId: 't-pedro', numero: '10000100' } }],
        })
      })
      await expect(page.getByRole('note', { name: 'ANULADO' })).toContainText('Se puede entregar de nuevo hasta el lun 7 dic, 11:30.')
      await revisar(page, '12-anulado')
      await page.getByRole('button', { name: 'Entregar de nuevo' }).click()
      await expect(page.getByText('Sustituye al ticket 120')).toBeVisible()
      await expect(numeroNuevo(page)).toHaveValue(NUEVO)
      await total(page, '$0.00')
      await expect(registrar(page)).toBeEnabled()
      await revisar(page, '13-entregar-de-nuevo')
      // La otra: cobrada. Abrirla en $0.00 propondría devolver los $150.00.
      await page.goto('/ticket/t121')
      await page.getByRole('button', { name: 'Cobrar de nuevo' }).click()
      await expect(page.getByRole('checkbox', { name: 'Cobrar la reposición $150.00' })).toBeChecked()
      await expect(page.getByRole('status', { name: 'A cobrar $0.00' })).toBeVisible()
      await expect(page.getByText(/Cómo se devuelve|A devolver/)).toHaveCount(0)
      await revisar(page, '14-cobrar-de-nuevo-reposicion')
      expect(entregas.tickets).toEqual([])
    })

    test('la lista de tickets dice «Sin cobro»', async ({ page }) => {
      await entrar(page, 'super.norte', '/reportes/tickets', (api) => {
        const fila = { estado: 'vigente', fecha: '2026-12-05T17:05:00.000Z', cajeroId: 'u3', cajeroNombre: 'super.norte', autor: 'usuario', metodo: 'efectivo', privada: { id: 'p1', nombre: 'Demo Norte' } }
        api.filasDeTickets = [{ ...fila, id: 't200', folio: 200, titular: 'Pedro Prueba', totalCentavos: 0, entroCentavos: 0 }, { ...fila, id: 't1', folio: 101, titular: 'María Ejemplo', totalCentavos: 18000, entroCentavos: 18000 }] as never
      })
      await expect(page.getByText('Sin cobro', { exact: true })).toHaveCount(1)
      await expect(page.getByText('Efectivo', { exact: true }).first()).toBeVisible()
      await revisar(page, '15-tickets')
    })
  })
}

test('respuesta perdida de una entrega: al volver a la red sigue «Reintentar» y sale un solo ticket', async ({ page }) => {
  const { entregas } = await entrar(page, 'super.norte', '/titular/pedro/cobrar')
  await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
  await numeroNuevo(page).fill(NUEVO)
  await total(page, '$0.00')
  entregas.pierde = true
  await registrar(page).click()
  await expect(page.getByRole('button', { name: /^Reintentar/ })).toBeVisible()
  await page.context().setOffline(true)
  await page.context().setOffline(false)
  await expect(page.getByText(/ya existe|Usa otro/)).toHaveCount(0)
  await page.getByRole('button', { name: /^Reintentar/ }).click()
  await expect(page).toHaveURL('/ticket/t200')
  expect(entregas.tickets).toHaveLength(1)
})

import { expect, test, type Locator, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { elegirMetodo } from './metodo'

// T-17 (spec 003, FX-3): selector de meses fijo. AC-16, AC-17, AC-UX-5, AC-UX-6, AC-UX-7 con la API simulada.

async function entrar(page: Page, ajustar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  ajustar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  return api
}

async function abrirCobro(page: Page, ajustar?: (api: ApiFalsa) => void) {
  const api = await entrar(page, ajustar)
  await page.goto('/titular/maria/cobrar')
  await expect(page.getByRole('group', { name: 'TAG 10000002' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'TAG 10000001' }).getByText('Pagado hasta')).toBeVisible()
  return api
}

const tarjeta = (page: Page, numero: string) => page.getByRole('group', { name: `TAG ${numero}`, exact: true })
const cuenta = (page: Page, numero: string) => tarjeta(page, numero).getByRole('group', { name: `Meses de ${numero}`, exact: true })
const atajos = (page: Page, numero: string) => tarjeta(page, numero).getByRole('group', { name: `Atajos de meses de ${numero}` })
const mas = (page: Page, numero: string) => tarjeta(page, numero).getByRole('button', { name: `Un mes más para ${numero}` })
const menos = (page: Page, numero: string) => tarjeta(page, numero).getByRole('button', { name: `Un mes menos para ${numero}` })

/** Posición y tamaño de [−], [+] y cada atajo de las dos tarjetas, medidos sobre el contenido (no sobre la ventana). */
async function medidas(page: Page) {
  // El talón se recalcula con cada cambio; se mide cuando ya terminó de actualizarse.
  await expect(page.getByLabel('Vista previa del cobro').locator('[aria-busy]')).toHaveAttribute('aria-busy', 'false')
  // Un solo evaluateAll por tarjeta: medir control por control (~36 viajes por llamada, 20 llamadas) dejaba la
  // prueba en 20-25 s y con workers en paralelo pasaba de los 30 s del timeout.
  const salida: Record<string, number[]> = {}
  for (const n of ['10000001', '10000002']) {
    const controles: Locator = menos(page, n).or(mas(page, n)).or(atajos(page, n).getByRole('button'))
    Object.assign(salida, Object.fromEntries(await controles.evaluateAll((es) => {
      const sc = document.querySelector('main')!
      const m = sc.getBoundingClientRect()
      return es.map((e) => {
        const r = e.getBoundingClientRect()
        const clave = `${e.closest('[role=group][aria-label^="TAG "]')?.getAttribute('aria-label')} ${e.textContent!.trim() || e.getAttribute('aria-label')}`
        return [clave, [r.left - m.left + sc.scrollLeft, r.top - m.top + sc.scrollTop, r.width, r.height].map((x) => Math.round(x * 10) / 10)] as const
      })
    })))
  }
  return salida
}

for (const [medida, viewport] of [['1366 x 768', { width: 1366, height: 768 }], ['390 x 844', { width: 390, height: 844 }]] as const) {
  test.describe(medida, () => {
    test.use({ viewport })

    test('AC-16 y AC-UX-5: [−], [+] y atajos de todas las tarjetas no se mueven de 1 a 12 meses con [+], con atajos, con ↑ ↓, en el tope ni con anualidad', async ({ page }) => {
      // 20 estados medidos, cada uno tras el recálculo del talón (150 ms de espera + vista previa): con workers en
      // paralelo pasa de los 30 s por defecto aunque nada esté mal.
      test.slow()
      await abrirCobro(page)
      const inicio = await medidas(page)
      expect(Object.keys(inicio)).toHaveLength(12)
      const igual = async (paso: string) => expect(await medidas(page), paso).toEqual(inicio)

      for (let n = 2; n <= 12; n++) {
        await mas(page, '10000001').click()
        await expect(cuenta(page, '10000001')).toContainText(`${n} meses`)
        await igual(`[+] hasta ${n}`)
      }
      await expect(mas(page, '10000001')).toBeDisabled()
      await igual('tope')
      for (const a of ['6', '3', '1']) {
        await atajos(page, '10000001').getByRole('button', { name: a, exact: true }).click()
        await igual(`atajo ${a}`)
      }
      await atajos(page, '10000002').getByRole('button', { name: 'Anualidad' }).click()
      await igual('anualidad')
      await atajos(page, '10000002').getByRole('button', { name: '6', exact: true }).click()
      await igual('de anualidad a 6')
      await menos(page, '10000002').focus()
      for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowUp')
      await igual('↑ hasta el tope')
      for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowDown')
      await igual('↓ hasta 1')
      await expect(menos(page, '10000002')).toBeDisabled()
    })

    test('el detalle cabe en su renglón: nunca cambia el alto de la tarjeta ni la posición de la siguiente', async ({ page }) => {
      await abrirCobro(page)
      const alto = async () => ({ a: (await tarjeta(page, '10000001').boundingBox())!.height, b: (await tarjeta(page, '10000002').boundingBox())!.height })
      const antes = await alto()
      await atajos(page, '10000001').getByRole('button', { name: '6', exact: true }).click()
      expect(await alto()).toEqual(antes)
      for (let i = 0; i < 6; i++) await mas(page, '10000001').click()
      // Sin vencidos, 12 meses son la anualidad (spec 040); con vencidos siguen siendo mensualidades y sale el tope.
      await expect(atajos(page, '10000001').getByRole('button', { name: 'Anualidad' })).toHaveAttribute('aria-pressed', 'true')
      expect(await alto()).toEqual(antes)
      for (let i = 0; i < 9; i++) await mas(page, '10000002').click()
      await expect(tarjeta(page, '10000002')).toContainText('Tope: 12 meses por ticket')
      expect(await alto()).toEqual(antes)
    })
  })
}

test.describe('Texto y atajos (AC-UX-6, AC-17)', () => {
  test('1 mes en singular, periodo desde el mes siguiente al pagado hasta y el nuevo pagado hasta', async ({ page }) => {
    await abrirCobro(page)
    await expect(cuenta(page, '10000001')).toContainText('1 mes')
    await expect(cuenta(page, '10000001')).not.toContainText('1 meses')
    await expect(tarjeta(page, '10000001')).toContainText('nov 2026 · Pagado hasta nov 2026') // pagado hasta oct 2026
    await expect(tarjeta(page, '10000002')).toContainText('sep 2026 a nov 2026 · Pagado hasta nov 2026') // pagado hasta ago 2026, 3 meses
    await mas(page, '10000001').click()
    await mas(page, '10000001').click()
    await mas(page, '10000001').click()
    await expect(tarjeta(page, '10000001')).toContainText('nov 2026 a feb 2027 · Pagado hasta feb 2027')
  })

  test('residente: 1 · 3 · 6 · Anualidad; un clic en 6 deja 6 meses y lo marca; con 5 ninguno está presionado', async ({ page }) => {
    await abrirCobro(page)
    const grupo = atajos(page, '10000001')
    await expect(grupo.getByRole('button')).toHaveText(['1', '3', '6', 'Anualidad'])
    await grupo.getByRole('button', { name: '6', exact: true }).click() // 1 interacción (AC-UX-7)
    await expect(cuenta(page, '10000001')).toContainText('6 meses')
    await expect(grupo.getByRole('button', { name: '6', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(grupo.getByRole('button', { name: '3', exact: true })).toHaveAttribute('aria-pressed', 'false')
    await menos(page, '10000001').click()
    await expect(cuenta(page, '10000001')).toContainText('5 meses')
    await expect(grupo.locator('[aria-pressed="true"]')).toHaveCount(0)
  })

  test('Anualidad se marca y los meses la quitan; el total la refleja', async ({ page }) => {
    await abrirCobro(page)
    const grupo = atajos(page, '10000001')
    await grupo.getByRole('button', { name: 'Anualidad' }).click()
    await expect(grupo.getByRole('button', { name: 'Anualidad' })).toHaveAttribute('aria-pressed', 'true')
    await expect(cuenta(page, '10000001')).toContainText('12 meses')
    await expect(mas(page, '10000001')).toBeDisabled()
    await grupo.getByRole('button', { name: '3', exact: true }).click()
    await expect(grupo.getByRole('button', { name: 'Anualidad' })).toHaveAttribute('aria-pressed', 'false')
    await expect(cuenta(page, '10000001')).toContainText('3 meses')
  })

  test('proveedor: 1 · 3 · 6 · 12 y sin Anualidad', async ({ page }) => {
    await abrirCobro(page, (api) => { api.titulares.get('maria')!.tipo = 'proveedor' })
    const grupo = atajos(page, '10000001')
    await expect(grupo.getByRole('button')).toHaveText(['1', '3', '6', '12'])
    await grupo.getByRole('button', { name: '12', exact: true }).click()
    await expect(cuenta(page, '10000001')).toContainText('12 meses')
    await expect(grupo.getByRole('button', { name: '12', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(mas(page, '10000001')).toBeDisabled()
  })

  test('tope con meses vencidos: 12 sigue siendo mensualidad, [+] inactivo y el motivo en el detalle, sin ser un error; en 1 mes [−] inactivo', async ({ page }) => {
    await abrirCobro(page)
    await expect(menos(page, '10000001')).toBeDisabled()
    await atajos(page, '10000002').getByRole('button', { name: '6', exact: true }).click()
    for (let i = 0; i < 6; i++) await mas(page, '10000002').click()
    await expect(mas(page, '10000002')).toBeDisabled()
    await expect(atajos(page, '10000002').getByRole('button', { name: 'Anualidad' })).toHaveAttribute('aria-pressed', 'false')
    await expect(tarjeta(page, '10000002')).toContainText('sep 2026 a ago 2027 · Pagado hasta ago 2027 · Tope: 12 meses por ticket')
    await expect(tarjeta(page, '10000002').getByRole('alert')).toHaveCount(0)
  })

  test('↑ y ↓ funcionan con el foco en cualquier control de la tarjeta y se anuncian en una región polite', async ({ page }) => {
    await abrirCobro(page)
    const region = page.locator('#anuncio-meses')
    await expect(region).toHaveAttribute('aria-live', 'polite')
    await atajos(page, '10000001').getByRole('button', { name: '3', exact: true }).click() // el foco queda en el atajo
    await page.keyboard.press('ArrowUp')
    await expect(cuenta(page, '10000001')).toContainText('4 meses')
    await expect(region).toHaveText('10000001, 4 meses, nov 2026 a feb 2027')
    await tarjeta(page, '10000001').getByRole('button', { name: 'Quitar' }).focus()
    await page.keyboard.press('ArrowDown')
    await expect(cuenta(page, '10000001')).toContainText('3 meses')
    await expect(region).toHaveText('10000001, 3 meses, nov 2026 a ene 2027')
    await menos(page, '10000002').focus()
    await page.keyboard.press('ArrowUp')
    await expect(cuenta(page, '10000002')).toContainText('4 meses')
  })
})

test.describe('Anualidad con adeudo (REQ-59)', () => {
  test('el TAG con atraso manda primero los meses vencidos; la tarjeta, el detalle y el talón dicen lo mismo', async ({ page }) => {
    await abrirCobro(page)
    const pedido = page.waitForRequest((r) => r.url().includes('/cobro/vista-previa') && (r.postData() ?? '').includes('"anual"') && (r.postData() ?? '').includes('"desde":"2026-09"'))
    await atajos(page, '10000002').getByRole('button', { name: 'Anualidad' }).click()
    const cuerpo = (await pedido).postDataJSON() as { renglones: { tagId: string; esquema: string; desde?: string; meses?: number }[] }
    expect(cuerpo.renglones.filter((r) => r.tagId === 'tm2')).toEqual([
      { tagId: 'tm2', esquema: 'mensual', desde: '2026-09', meses: 2 },
      { tagId: 'tm2', esquema: 'anual', desde: '2026-11' },
    ])
    const t2 = tarjeta(page, '10000002')
    await expect(t2).toContainText('sep 2026 a oct 2026 vencidos + anualidad nov 2026 a oct 2027 · Pagado hasta oct 2027')
    await expect(t2).toContainText('$1,170.00') // 2 vencidos + 11 meses cobrados de la anualidad, a $90
    const talon = page.getByRole('region', { name: 'Vista previa del cobro' })
    await expect(talon).toContainText('TAG 10000002 · Mensualidades sep–oct 2026 (2)')
    await expect(talon).toContainText('TAG 10000002 · Anualidad nov 2026–oct 2027')
    await expect(talon.getByText('Pagado hasta oct 2027')).toHaveCount(1) // una vez por TAG, en su último renglón
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('sin adeudo la anualidad va sola y la tarjeta suma su importe', async ({ page }) => {
    await abrirCobro(page)
    await atajos(page, '10000001').getByRole('button', { name: 'Anualidad' }).click()
    await expect(tarjeta(page, '10000001')).toContainText('nov 2026 a oct 2027 · Pagado hasta oct 2027')
    await expect(tarjeta(page, '10000001')).toContainText('$990.00')
    await expect(tarjeta(page, '10000001')).not.toContainText('vencido')
  })
})

for (const [ancho, alto] of [[1366, 768], [360, 740]] as const) {
  test.describe(`«+» hasta 12 es la anualidad, a ${ancho} (spec 040, A2)`, () => {
    test.use({ viewport: { width: ancho, height: alto } })
    const NUEVO = '10000009'
    const nuevo = (page: Page) => page.getByRole('group', { name: 'TAG nuevo 1', exact: true })
    const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
    const total = (page: Page, t: string) => expect(page.getByRole('status', { name: `Total ${t}`, exact: true })).toBeVisible()

    test('TAG nuevo: 11 clics en «+» aplican la promo y el ticket lleva esquema anual; «−» regresa a 11', async ({ page }) => {
      // Sin nada vencido: a quien debe, la API solo le vende otro TAG si lo paga en el mismo ticket.
      const api = await entrar(page, (a) => { a.deudaDePropuesta = [] })
      await page.goto('/titular/maria/cobrar')
      await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
      await nuevo(page).getByLabel('Número del TAG nuevo (8 dígitos)').fill(NUEVO)
      const boton = nuevo(page).getByRole('button', { name: /^Un mes más/ })
      for (let i = 0; i < 10; i++) await boton.click()
      await expect(nuevo(page)).toContainText('11 meses')
      await expect(nuevo(page).getByRole('button', { name: 'Anualidad' })).toHaveAttribute('aria-pressed', 'false')
      await boton.click()
      await expect(nuevo(page).getByRole('button', { name: 'Anualidad' })).toHaveAttribute('aria-pressed', 'true')
      await expect(boton).toBeFocused()
      await expect(boton).toBeDisabled()
      await expect(talon(page)).toContainText('Promo: 1 mes de regalo')
      await total(page, '$1,190.00') // 11 de $90 y el TAG de $200
      expect(api.borradores.at(-1)!.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'anual' }])

      await nuevo(page).getByRole('button', { name: /^Un mes menos/ }).click()
      await expect(nuevo(page)).toContainText('11 meses')
      await expect(talon(page)).not.toContainText('Promo')
      await boton.click()
      await expect(talon(page)).toContainText('Promo: 1 mes de regalo')
      await total(page, '$1,190.00')
      await elegirMetodo(page)
      await page.getByRole('button', { name: /^Confirmar/ }).click()
      await expect(page).toHaveURL(/\/ticket\/t1/)
      expect((api.tickets[0] as { renglones: unknown }).renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'anual' }])
    })

    test('en el cobro del alta, con ↑ y ↓', async ({ page }) => {
      const api = await entrar(page)
      await page.goto('/alta')
      await page.getByLabel('Nombre', { exact: true }).fill('Rosa Pendiente')
      await page.getByLabel(/^Teléfono/).fill('5555550102')
      await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
      await page.getByRole('option', { name: 'Propietario' }).click()
      await page.getByLabel('Unidad (obligatoria)').fill('uno')
      await page.getByRole('option', { name: /UNO-A-102/ }).click()
      const siguiente = page.getByRole('button', { name: /^Siguiente/ })
      await siguiente.click()
      await expect(page.getByRole('button', { name: 'Agregar vehículo' })).toBeVisible()
      await siguiente.click()
      await page.getByRole('button', { name: 'Agregar TAG' }).click()
      await page.getByLabel('Número de TAG 1 (8 dígitos)').fill(NUEVO)
      await siguiente.click()
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
      const t = tarjeta(page, NUEVO)
      await t.focus()
      for (let i = 0; i < 11; i++) await page.keyboard.press('ArrowUp')
      await expect(page.locator('#anuncio-meses')).toHaveText('Anualidad, dic 2026 a nov 2027')
      await expect(talon(page)).toContainText('Promo: 1 mes de regalo')
      expect(api.borradores.at(-1)!.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'anual' }])
      await page.keyboard.press('ArrowDown')
      await expect(t).toContainText('11 meses')
      await expect(page.locator('#anuncio-meses')).toHaveText('11 meses, dic 2026 a oct 2027')
      await expect.poll(() => api.borradores.at(-1)!.renglones).toEqual([{ tagIndiceAlta: 0, esquema: 'mensual', meses: 11 }])
    })
  })
}

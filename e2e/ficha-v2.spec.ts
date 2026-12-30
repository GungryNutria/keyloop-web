import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'
import { quieto } from './quieto'

// T-61, UX-D8: detalle del titular v2 (AC-UX-92 a AC-UX-98). Datos ficticios; API simulada.

const MOVIL_360 = { width: 360, height: 740 }
const MOVIL_390 = { width: 390, height: 844 }
const ESCRITORIO = { width: 1366, height: 768 }

async function entrar(page: Page, usuario = 'super.norte') {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  return api
}

const tag = (id: string, numero: string, pagadoHasta: string, estadoCobranza: string, mesesAtraso: number, estadoAdmin: string, vehiculo: string, placas: string | null) =>
  ({ id, numero, pagadoHasta, estadoCobranza, mesesAtraso, estadoAdmin, noReactivable: null, sinCobro: false,
    vehiculo: { id: `v-${id}`, descripcion: vehiculo, placas }, motivoEstado: null, bajaEn: null, reemplazaA: null, reemplazadoPor: null, adeudoPrevio: null })

/** María del diseño: tenencia sin capturar, 3 vehículos (uno sin placas) y TAGs OK, MOROSO y SUSPENDER (el sacado de antes de la D-8 ya no existe). */
function mariaV2(extra: Record<string, unknown> = {}, tags = 3) {
  const todos = [
    tag('t1', '10000001', '2026-12', 'OK', 0, 'activo', 'Nissan Versa', 'ABC-123'),
    tag('t2', '10000002', '2026-10', 'MOROSO', 1, 'activo', 'Chevrolet Aveo', 'XYZ-456'),
    tag('t3', '10000003', '2026-06', 'SUSPENDER', 6, 'activo', 'Auto Demo', null),
    tag('t4', '10000004', '2026-12', 'OK', 0, 'activo', 'Mazda 3', 'MZD-004'),
    tag('t5', '10000005', '2026-08', 'SUSPENDER', 4, 'activo', 'Honda Fit', 'HFT-005'),
  ]
  return {
    ...fichaDeMaria(), tenencia: null, celular: '5555550101', correo: 'maria.ejemplo@ejemplo.test',
    vehiculos: [
      { id: 'vm1', marcaModelo: 'Nissan Versa', placas: 'ABC-123', marbete: 'M-0012' },
      { id: 'vm2', marcaModelo: 'Chevrolet Aveo', placas: 'XYZ-456', marbete: null },
      { id: 'vm3', marcaModelo: 'Auto Demo', placas: null, marbete: null },
    ],
    tags: todos.slice(0, tags),
    ultimosTickets: [
      { id: 't0', folio: 40248, estado: 'vigente', totalCentavos: 9000, creadoEn: '2026-11-05T16:00:00.000Z' },
      { id: 't9', folio: 40117, estado: 'anulado', totalCentavos: 27000, creadoEn: '2026-10-06T16:00:00.000Z' },
    ],
    datosFiscales: [{ id: 'df1', rfc: 'XAXX010101000', razonSocial: 'María Ejemplo' }],
    ...extra,
  }
}

async function abrir(page: Page, api: ApiFalsa, ficha: ReturnType<typeof mariaV2>, medida = MOVIL_390) {
  await page.setViewportSize(medida)
  api.titulares.set('maria', ficha as never)
  await page.goto('/titular/maria')
  await expect(page.getByRole('heading', { level: 1, name: String((ficha as { nombre?: string }).nombre ?? 'María Ejemplo') })).toBeVisible()
}

const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

async function sinViolacionesGraves(page: Page) {
  await quieto(page) // un diálogo a medio aparecer es translúcido y axe mide un contraste que no se queda
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

const alto = async (loc: ReturnType<Page['locator']>) => (await loc.boundingBox())!.height

test.describe('detalle del titular v2 (UX-D8)', () => {
  for (const [nombre, medida] of [['360', MOVIL_360], ['390', MOVIL_390], ['1366', ESCRITORIO]] as const) {
    // Spec 019 (UX-3): los TAGs suben antes de Datos y Vehículos.
    // Spec 048: «Datos fiscales» va en el lugar de Facturación, debajo de Datos.
    test(`AC-UX-92: encabezado, TAGs (N), Datos y Vehículos (N) en ese orden, a ${nombre} px`, async ({ page }) => {
      const api = await entrar(page)
      await abrir(page, api, mariaV2(), medida)
      const titulos = await page.getByRole('main').getByRole('heading').allTextContents()
      expect(titulos).toEqual(['María Ejemplo · Residente', 'TAGs (3)', 'Datos', 'Datos fiscales', 'Vehículos (3)', 'Últimos tickets'])
      const datos = page.getByRole('region', { name: 'Datos' }).locator('dl')
      await expect(datos).toHaveCount(1)
      await expect(datos).not.toContainText('Auto Demo')
      const lista = page.getByRole('list', { name: 'Vehículos del titular' })
      await expect(lista.getByRole('listitem')).toHaveCount(3)
      await sinDesborde(page)
      await sinViolacionesGraves(page)
    })
  }

  test('AC-UX-93: el aviso de placas vive en el li de su vehículo y Completar abre el campo ahí mismo', async ({ page }) => {
    const api = await entrar(page)
    await abrir(page, api, mariaV2())
    const items = page.getByRole('list', { name: 'Vehículos del titular' }).getByRole('listitem')
    const demo = items.filter({ hasText: 'Auto Demo' })
    await expect(demo).toContainText('Placas:')
    await expect(demo).toContainText('Falta dato')
    await expect(demo.getByRole('button', { name: 'Completar placas del Auto Demo' })).toBeVisible()
    await expect(page.getByText('Falta dato')).toHaveCount(2) // Residente y las placas de Auto Demo
    await expect(page.getByText('Placas:')).toHaveCount(1)
    for (const t of await items.allInnerTexts()) expect(t.trim()).not.toMatch(/[·•]$/)
    const antes = await items.allInnerTexts()
    expect(antes.map((t) => t.split('\n')[0])).toEqual(['Nissan Versa', 'Chevrolet Aveo', 'Auto Demo'])

    await demo.getByRole('button', { name: 'Completar placas del Auto Demo' }).click()
    await expect(demo.getByRole('textbox')).toBeVisible()
    await demo.getByRole('textbox').fill('QWE-111-A')
    await page.keyboard.press('Enter')
    await expect(demo).toContainText('QWE-111-A')
    await expect(demo).not.toContainText('Falta dato')
    await expect(page.getByText('Placas:')).toHaveCount(0)
    expect((await items.allInnerTexts()).map((t) => t.split('\n')[0])).toEqual(['Nissan Versa', 'Chevrolet Aveo', 'Auto Demo'])
  })

  for (const [nombre, medida, esperado] of [['390', MOVIL_390, { datos: 48, vehiculos: 64, h2: 44, entre: 16 }], ['1366', ESCRITORIO, { datos: 44, vehiculos: 44, h2: 36, entre: 12 }]] as const) {
    test(`AC-UX-94: renglones parejos y el mismo aire entre secciones, a ${nombre} px`, async ({ page }) => {
      const api = await entrar(page)
      await abrir(page, api, mariaV2(), medida)
      // Datos: celular y tenencia caben en una línea; el correo largo puede envolver y no cuenta.
      const filas = page.getByRole('region', { name: 'Datos' }).locator('dl > div')
      // La fila 1 es «Avisos por WhatsApp» (spec 021, D-4: interruptor y una línea de detalle); la tenencia pasó a la 2.
      const altos = [await alto(filas.nth(0)), await alto(filas.nth(2))]
      expect(altos).toEqual([esperado.datos, esperado.datos])
      const lis = page.getByRole('list', { name: 'Vehículos del titular' }).getByRole('listitem')
      for (let i = 0; i < 3; i++) expect(await alto(lis.nth(i))).toBe(esperado.vehiculos)
      for (const id of ['sec-datos', 'sec-vehiculos', 'sec-tags', 'sec-tickets']) expect(await alto(page.locator(`#${id}`))).toBe(esperado.h2)
      // Espacio entre el final de una sección y el h2 de la siguiente.
      const caja = async (sel: string) => (await page.locator(sel).boundingBox())!
      const seccion = async (id: string) => caja(`section[aria-labelledby="${id}"]`)
      const h2 = (id: string) => caja(`#${id}`)
      const huecos: number[] = []
      if (medida === MOVIL_390) {
        const orden = ['sec-tags', 'sec-datos', 'sec-fiscales', 'sec-vehiculos', 'sec-tickets']
        for (let i = 0; i < orden.length - 1; i++) {
          const a = await seccion(orden[i]!)
          const b = await h2(orden[i + 1]!)
          huecos.push(Math.round(b.y - (a.y + a.height)))
        }
        // El h2 queda dentro del filete de 1 px de su sección.
        for (const h of huecos) expect(h - 1).toBe(esperado.entre)
        // Completar en una misma columna a la derecha.
        const botones = page.getByRole('button', { name: /^Completar/ })
        const derechas = await Promise.all([0, 1].map(async (i) => { const b = (await botones.nth(i).boundingBox())!; return Math.round(b.x + b.width) }))
        expect(derechas[0]).toBe(derechas[1])
      } else {
        const a = await seccion('sec-tags')
        const t = await h2('sec-datos')
        expect(Math.round(t.y - (a.y + a.height)) - 1).toBe(esperado.entre)
      }
    })
  }

  test('AC-UX-94: con etiqueta larga y dato faltante, el renglón mide lo mismo, y el campo se llama como la etiqueta', async ({ page }) => {
    const api = await entrar(page)
    await abrir(page, api, mariaV2({ tipo: 'personal_especial', celular: null, dependenciaMotivo: null }), ESCRITORIO)
    const datos = page.getByRole('region', { name: 'Datos' })
    for (const etiqueta of ['Teléfono (WhatsApp)', 'Dependencia o motivo']) {
      const fila = datos.locator('dl > div').filter({ hasText: etiqueta })
      await expect(fila).toContainText('Falta dato')
      expect(await alto(fila)).toBe(44)
    }
    await datos.getByRole('button', { name: 'Completar teléfono' }).click()
    await expect(datos.getByRole('textbox', { name: 'Teléfono (WhatsApp)', exact: true })).toBeFocused()
  })

  test('AC-UX-95: en 360 px los botones caben en una fila, Dar de baja solo está en el menú y Agregar TAG en TAGs', async ({ page }) => {
    const api = await entrar(page)
    await abrir(page, api, mariaV2(), MOVIL_360)
    await expect(page.getByRole('button', { name: 'Ver unidad' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Dar de baja' })).toHaveCount(0)
    const fila = page.getByRole('button', { name: /^(Editar|Más acciones del titular)$/ })
    await expect(fila).toHaveCount(2)
    const tops = await fila.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
    expect(new Set(tops).size).toBe(1)
    const mas = page.getByRole('button', { name: 'Más acciones del titular' })
    const caja = (await mas.boundingBox())!
    expect([caja.width, caja.height]).toEqual([44, 44])
    const enlace = page.getByRole('link', { name: /UNO-A-101/ })
    expect(await alto(enlace)).toBeGreaterThanOrEqual(44)
    await enlace.click()
    await expect(page).toHaveURL(/\/unidad\/u101$/)
    await page.goBack()
    await expect(page.getByRole('heading', { level: 1, name: 'María Ejemplo' })).toBeVisible()

    await expect(page.locator('section[aria-labelledby="sec-tags"]').getByRole('button', { name: 'Agregar TAG' })).toBeVisible()
    await mas.click()
    const opciones = page.getByRole('menuitem')
    await expect(opciones.last()).toHaveText('Dar de baja')
    await expect(opciones.last()).toHaveCSS('color', 'rgb(179, 38, 30)')
    await opciones.last().click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toBeVisible()
    await expect(dialogo.getByRole('button', { name: 'Dar de baja' })).not.toBeFocused()
    await sinViolacionesGraves(page)
  })

  test('AC-UX-95: el cajero no ve Editar ni Más acciones', async ({ page }) => {
    const api = await entrar(page, 'caja.norte')
    await abrir(page, api, mariaV2(), MOVIL_360)
    await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Más acciones del titular' })).toHaveCount(0)
    await sinDesborde(page)
  })

  test('AC-UX-96: la clave de 28 caracteres solo corta tras un guion y no hay scroll horizontal en 360 px', async ({ page }) => {
    const api = await entrar(page)
    await abrir(page, api, mariaV2({ nombre: 'María Guadalupe Hernández-Ejemplo', unidad: { id: 'u101', clave: 'ARBOLEDA-PONIENTE-NORTE-1204' } }), MOVIL_360)
    await sinDesborde(page)
    const cortes = await page.getByRole('link', { name: /ARBOLEDA/ }).evaluate((a) => {
      const nodo = Array.from(a.childNodes).find((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.includes('ARBOLEDA'))!
      const r = document.createRange()
      const tops = [...nodo.textContent!].map((_, i) => { r.setStart(nodo, i); r.setEnd(nodo, i + 1); return Math.round(r.getBoundingClientRect().top) })
      // Un salto de línea entre dos letras (no justo después de un guion) sería un corte a media palabra.
      return tops.flatMap((t, i) => (i > 0 && t !== tops[i - 1] && nodo.textContent![i - 1] !== '-' ? [i] : []))
    })
    expect(cortes).toEqual([])
    // El nombre no se parte dentro de una palabra: cada palabra ocupa una sola línea.
    const partidas = await page.getByRole('heading', { level: 1 }).evaluate((h) => {
      const nodo = h.firstChild!
      const texto = nodo.textContent!
      const r = document.createRange()
      return [...texto.matchAll(/[^\s-]+-?/g)].filter((m) => {
        r.setStart(nodo, m.index!); r.setEnd(nodo, m.index! + m[0].length)
        return r.getClientRects().length > 1
      }).map((m) => m[0])
    })
    expect(partidas).toEqual([])
  })

  test('AC-UX-97: sin vehículos dice "Sin vehículos registrados" sin Falta dato', async ({ page }) => {
    const api = await entrar(page)
    await abrir(page, api, mariaV2({ vehiculos: [], tenencia: 'propietario' }))
    await expect(page.getByRole('heading', { name: 'Vehículos (0)' })).toBeVisible()
    await expect(page.getByText('Sin vehículos registrados')).toBeVisible()
    await expect(page.getByText('Sin vehículos registrados')).toHaveCSS('color', 'rgb(74, 83, 97)')
    await expect(page.getByText('Falta dato')).toHaveCount(0)
    await sinViolacionesGraves(page)
  })

  test('AC-UX-97 y UX-Q28: dado de baja es de solo consulta, con la banda arriba y solo Ver ticket', async ({ page }) => {
    const api = await entrar(page)
    await abrir(page, api, mariaV2({ estado: 'baja', motivoBaja: 'Cambio de domicilio' }, 3))
    await expect(page.getByText('Dado de baja · Cambio de domicilio')).toBeVisible()
    for (const n of [/^Cobrar/, 'Editar', /^Completar/, 'Agregar TAG', /^Reponer/, /^Cancelar/, /^Reactivar/, 'Más acciones del titular']) {
      await expect(page.getByRole('button', { name: n })).toHaveCount(0)
    }
    await expect(page.getByRole('button', { name: 'Ver ticket 40248' })).toBeVisible()
    await sinViolacionesGraves(page)
  })

  test('AC-UX-98 y AC-UX-15: en 1366 × 768 Datos y Vehículos van lado a lado (3 columnas, spec 019) y TAGs y Cobrar se ven sin desplazarse', async ({ page }) => {
    const api = await entrar(page)
    // Un TAG CANCELADO: "TAGs dados de baja (1)" aparece, así se mide la ficha con su sección de bajas presente.
    const ficha = mariaV2({}, 5)
    ficha.tags.push({ ...tag('t6', '10000006', '2026-09', 'SUSPENDER', 3, 'cancelado', 'Tsuru', null),
      motivoEstado: 'reposición', bajaEn: '2026-12-06T16:00:00.000Z', reemplazadoPor: { id: 't7', numero: '10000007' } } as never)
    await abrir(page, api, ficha, ESCRITORIO)
    await expect(page.getByRole('button', { name: 'Dados de baja (1)' })).toBeVisible()
    const d = (await page.locator('#sec-datos').boundingBox())!
    const v = (await page.locator('#sec-vehiculos').boundingBox())!
    expect(Math.abs(d.y - v.y)).toBeLessThan(1)
    expect(v.x).toBeGreaterThan(d.x + d.width - 1)
    const tabla = page.getByRole('table', { name: 'TAGs del titular' })
    await expect(tabla.getByRole('row')).toHaveCount(6)
    const ultima = (await tabla.getByRole('row').last().boundingBox())!
    expect(ultima.y + ultima.height).toBeLessThanOrEqual(768)
    const cobrar = page.getByRole('button', { name: /^Cobrar/ })
    await expect(cobrar).toBeInViewport()
    await expect(tabla.getByRole('row').last().getByText('Pagado hasta').or(tabla.getByRole('cell', { name: /ago 2026/ }))).toBeVisible()
    await sinDesborde(page)
    await sinViolacionesGraves(page)
  })

  test('en 390 px los TAGs son tarjetas con su vehículo; ninguna ofrece Sacar ni Reintegrar (spec 017, D-8)', async ({ page }) => {
    const api = await entrar(page)
    await abrir(page, api, mariaV2())
    const tarjetas = page.getByRole('list', { name: 'TAGs del titular' }).getByRole('listitem')
    await expect(tarjetas).toHaveCount(3)
    await expect(tarjetas.nth(0)).toContainText('Nissan Versa')
    await expect(tarjetas.nth(2).getByRole('button', { name: 'Reponer el TAG 10000003' })).toBeVisible()
    await expect(tarjetas.nth(2).getByRole('button', { name: 'Más acciones del TAG 10000003' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^(Sacar|Reintegrar)/ })).toHaveCount(0)
    await sinViolacionesGraves(page)
  })

  // Capturas de la implementación (datos ficticios): CAPTURAS=<carpeta> npx playwright test ficha-v2 -g capturas
  test('capturas de la ficha v2', async ({ page }) => {
    test.skip(!process.env.CAPTURAS, 'solo bajo demanda')
    const api = await entrar(page)
    await abrir(page, api, mariaV2({}, 5), ESCRITORIO)
    await page.screenshot({ path: `${process.env.CAPTURAS}/ficha-titular-v2-escritorio-1366.png` })
    // La ficha se desplaza dentro de `main`: una ventana alta la deja completa.
    await abrir(page, api, mariaV2(), { width: 390, height: 2300 })
    await page.screenshot({ path: `${process.env.CAPTURAS}/ficha-titular-v2-movil-390.png` })
  })
})

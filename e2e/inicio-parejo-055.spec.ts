import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { quieto } from './quieto'
import { ADEUDO, CELULARES, CONTRASENA_R, ResidenteFalso, TAGS } from './residente-falsa'

// Spec 055: en pantallas anchas, lo que debes y la primera fila de TAGs van parejos; en el celular, como siempre. Con la API simulada y datos inventados.
// Con CAPTURAS_PAREJO=<carpeta> guarda las capturas.

type Tag = components['schemas']['TagResidenteDto']
type Adeudo = components['schemas']['AdeudoResidenteDto']

const NADA: Adeudo = { conceptos: [], subtotalCentavos: 0, ivaCentavos: 0, totalCentavos: 0 }
const OK = TAGS[2]!
const alCorriente = (n: number): Tag[] => Array.from({ length: n }, (_, i) => ({ ...OK, id: `a9999999-0000-4000-8000-00000000000${i}`, numero: `0005129${i}`, vehiculo: i === 1 ? null : OK.vehiculo }))
const LARGO = { id: 'v9', marcaModelo: 'Camioneta de reparto con caja refrigerada y rampa trasera, color blanco con franjas azules', placas: 'ABC-123-DEF' }
const conLargo = alCorriente(3).map((t, i) => (i === 0 ? { ...t, vehiculo: LARGO } : t))
const DE_LA_CASA: Adeudo = { conceptos: [{ ...ADEUDO.conceptos[0]!, tipo: 'cuota_unidad', tagId: null, numero: null, unidad: 'CN-031', importeCentavos: 90000 }], subtotalCentavos: 90000, ivaCentavos: 0, totalCentavos: 90000 }

async function abrir(page: Page, tags: Tag[], adeudo: Adeudo, pagosEnLinea = false) {
  const api = new ResidenteFalso()
  api.pagosEnLinea = pagosEnLinea
  await api.instalar(page)
  await page.route(/\/api\/v1\/residente\/inicio$/, async (r) => r.fulfill({ json: { nombre: 'Ana López Ruiz', privada: { nombre: 'Demo Norte', tieneLogo: false, pagosEnLinea }, faltantes: [], tags } }))
  await page.route(/\/api\/v1\/residente\/adeudo$/, (r) => r.fulfill({ json: adeudo }))
  await page.goto('/residente/entrar')
  await page.getByLabel('Celular').fill(CELULARES.ana)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Contraseña', { exact: true }).fill(CONTRASENA_R)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(debes(page)).toContainText(adeudo.totalCentavos > 0 ? 'Total' : 'Estás al corriente.')
  await expect(page.getByText(tags.length > 0 ? 'ver detalle' : 'Aún no tienes TAGs').first()).toBeAttached()
}
const debes = (page: Page) => page.getByRole('region', { name: 'Lo que debes' })
const monto = (page: Page) => debes(page).getByText(/^\$[\d,]+\.\d\d$/).first()

async function revisar(page: Page, nombre: string) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  await quieto(page)
  if (process.env.CAPTURAS_PAREJO) await page.screenshot({ path: `${process.env.CAPTURAS_PAREJO}/${nombre}.png`, fullPage: true, animations: 'disabled' })
  expect((await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
}

/** El recuadro que se ve: la primera caja con fondo blanco y borde, hacia arriba. */
const recuadro = (l: Locator) => l.evaluate((n) => {
  let e: Element | null = n
  while (e && !(getComputedStyle(e).borderTopWidth === '1px' && getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)')) e = e.parentElement
  const r = e!.getBoundingClientRect()
  return { arriba: r.top, abajo: r.bottom }
})
const primeraFila = async (page: Page, tags: Tag[]) => {
  if (tags.length === 0) return recuadro(page.getByText('Aún no tienes TAGs'))
  const filas = await Promise.all((await page.getByRole('list', { name: 'Tus TAGs' }).getByRole('link').all()).slice(0, 2).map((x) => recuadro(x.locator('> *').first())))
  return { arriba: filas[0]!.arriba, abajo: Math.max(...filas.map((f) => f.abajo)) }
}

for (const [px, viewport] of [['1366', { width: 1366, height: 768 }], ['1920', { width: 1920, height: 1080 }]] as const) {
  test.describe(`a ${px} px`, () => {
    test.use({ viewport })

    for (const [nombre, tags] of [['0', []], ['1', alCorriente(1)], ['2', alCorriente(2)], ['5', alCorriente(5)], ['texto-largo', conLargo]] as [string, Tag[]][]) {
      test(`sin adeudo, TAGs: ${nombre} · empiezan y terminan parejos`, async ({ page }) => {
        await abrir(page, tags, NADA)
        await expect.poll(async () => {
          const [a, f] = [await recuadro(monto(page)), await primeraFila(page, tags)]
          return Math.max(Math.abs(a.arriba - f.arriba), Math.abs(a.abajo - f.abajo))
        }).toBeLessThanOrEqual(1)
        await revisar(page, `sin-adeudo-${nombre}-${px}`)
      })
    }

    for (const [nombre, tags, adeudo, enLinea] of [['caja', TAGS, ADEUDO, false], ['en-linea', TAGS, ADEUDO, true], ['2-tags', TAGS.slice(0, 2), ADEUDO, false], ['casa', TAGS.slice(0, 2).map((t) => ({ ...t, sinCobro: true })), DE_LA_CASA, false]] as [string, Tag[], Adeudo, boolean][]) {
      test(`con adeudo (${nombre}): empiezan parejos, y ni el desglose estira los TAGs ni los TAGs el adeudo`, async ({ page }) => {
        await abrir(page, tags, adeudo, enLinea)
        if (enLinea) await expect(debes(page).getByRole('link', { name: 'Pagar en línea' })).toBeVisible()
        else await expect(debes(page)).toContainText('Para pagar, acércate a la caja.')
        await expect.poll(async () => Math.abs((await recuadro(monto(page))).arriba - (await primeraFila(page, tags)).arriba)).toBeLessThanOrEqual(1)
        const [a, f] = [await recuadro(monto(page)), await primeraFila(page, tags)]
        expect(a.abajo).toBeGreaterThanOrEqual(f.abajo - 1)
        expect(f.abajo - f.arriba).toBeLessThan(210)
        // Termina donde termina su contenido: 16 px de relleno y el borde.
        const fin = await debes(page).getByRole('listitem').last().evaluate((e) => e.getBoundingClientRect().bottom)
        expect(a.abajo - fin).toBeLessThanOrEqual(18)
        if (nombre === 'casa') await expect(page.getByRole('heading', { name: 'Tu casa CN-031' })).toBeVisible()
        await revisar(page, `con-adeudo-${nombre}-${px}`)
      })
    }

    test('los títulos siguen en orden y dentro de su región', async ({ page }) => {
      await abrir(page, alCorriente(2), NADA)
      expect(await page.getByRole('heading').allInnerTexts()).toEqual(['Hola, Ana', 'Lo que debes hoy', 'Tus TAGs'])
      await expect(debes(page).getByRole('heading', { level: 2, name: 'Lo que debes hoy' })).toBeVisible()
    })
  })
}

test.describe('a 360 px', () => {
  test.use({ viewport: { width: 360, height: 740 } })
  for (const [nombre, tags, adeudo] of [['sin-adeudo', alCorriente(2), NADA], ['con-adeudo', TAGS, ADEUDO], ['casa', TAGS.slice(0, 2), DE_LA_CASA]] as [string, Tag[], Adeudo][]) {
    test(`${nombre}: una columna, el título dentro de la tarjeta y los TAGs debajo`, async ({ page }) => {
      await abrir(page, tags, adeudo)
      const tarjeta = await recuadro(monto(page))
      const titulo = await debes(page).getByRole('heading', { name: 'Lo que debes hoy' }).evaluate((e) => e.getBoundingClientRect().top)
      expect(titulo).toBeGreaterThan(tarjeta.arriba)
      expect((await primeraFila(page, tags)).arriba).toBeGreaterThan(tarjeta.abajo)
      await revisar(page, `${nombre}-360`)
    })
  }

  test('en todos los estados, el ícono no toca el texto', async ({ page }) => {
    const casos: [string, Partial<Tag>][] = [
      ['Al corriente', {}], ['Moroso', { estadoCobranza: 'SUSPENDER', suspension: 'SUSPENDIDO' }], ['Sin pagos', { estadoCobranza: 'SIN_PAGO', pagadoHasta: null }],
      ['Suspendido desde oct 2026', { estadoCobranza: 'SUSPENDER', suspendido: TAGS[3]!.suspendido }],
      ['SIN ACTIVAR', { estadoAdmin: 'pendiente_activar' }], ['Cubierto por la casa', { sinCobro: true }],
    ]
    const tags = alCorriente(casos.length).map((t, i) => ({ ...t, ...casos[i]![1] }))
    await abrir(page, tags, NADA)
    for (const [i, [texto]] of casos.entries()) {
      const espacio = await page.getByRole('list', { name: 'Tus TAGs' }).getByRole('listitem').nth(i).getByText(texto, { exact: true }).evaluate((e) => {
        const chip = e.querySelector('svg') ? e : e.parentElement!
        const r = document.createRange()
        r.selectNodeContents(Array.from(e.childNodes).findLast((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())!)
        return r.getBoundingClientRect().left - chip.querySelector('svg')!.getBoundingClientRect().right
      })
      expect(espacio, texto).toBeGreaterThanOrEqual(3.5)
    }
    await revisar(page, 'estados-360')
  })
})

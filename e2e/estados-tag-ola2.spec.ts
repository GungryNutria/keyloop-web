import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'

// Spec 017, ola 2 (W-2): etiquetas de estado. Contrato: keyloop-api PR #65 (develop e02c632). Diseño: docs/diseno/017b/spec/02-ola2-3.md
// (frames 01 a 06). Decisión del Chief (2026-12-18): solo Moroso; todo SUSPENDER se ve "Moroso" y el filtro es Todos / Moroso
// (keyloop-api #69). Datos ficticios, API simulada. Con CAPTURAS_017=<carpeta> guarda las capturas con los nombres de los frames.

type Resultado = components['schemas']['ResultadoBusquedaDto']

const ESCRITORIO = { width: 1366, height: 768 }
const MOVIL = { width: 360, height: 740 }
const MOROSO_BG = 'rgb(140, 29, 24)'

async function entrar(page: Page, usuario = 'super.norte', preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Principal' }).or(page.getByRole('button', { name: /menú/i })).first()).toBeVisible()
  return api
}

async function sinViolacionesGraves(page: Page) {
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_017
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}.png` })
}

const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

const fondo = (l: ReturnType<Page['getByText']>) => l.evaluate((e) => getComputedStyle(e.closest('.MuiChip-root')!).backgroundColor)

const tag = (id: string, numero: string, pagadoHasta: string | null, estadoCobranza: string, suspension: string | null, mesesAtraso: number, vehiculo: string) =>
  ({ id, numero, pagadoHasta, estadoCobranza, suspension, mesesAtraso, estadoAdmin: 'activo', sinCobro: false, vehiculo: { id: `v-${id}`, descripcion: vehiculo, placas: null },
    motivoEstado: null, bajaEn: null, reemplazaA: null, reemplazadoPor: null, adeudoPrevio: null })

/** Frame 02: 4 TAGs; los dos en SUSPENDER (1er corte y 2 o más) se ven "Moroso". */
const mariaConEtiquetas = () => ({
  ...fichaDeMaria(),
  tags: [
    tag('t1', '00051290', '2027-01', 'OK', null, 0, 'Nissan Versa'),
    tag('t2', '00042210', '2026-11', 'MOROSO', null, 1, 'Chevrolet Aveo'),
    tag('t3', '00031102', '2026-10', 'SUSPENDER', 'SUSPENDIDO', 2, 'Mazda 3'),
    tag('t4', '00027781', '2026-09', 'SUSPENDER', 'MOROSO', 3, 'Honda Fit'),
  ],
})

test.describe('W-2 · Ficha (frame 02)', () => {
  test('una etiqueta por estado, todo SUSPENDER es Moroso oscura, la tira pinta el atraso con su color y la tabla cabe a 1366 × 768', async ({ page }) => {
    await page.setViewportSize(ESCRITORIO)
    const api = await entrar(page)
    api.titulares.set('maria', mariaConEtiquetas() as never)
    await page.goto('/titular/maria')
    const tabla = page.getByRole('table', { name: 'TAGs del titular' })
    await expect(tabla.getByRole('row')).toHaveCount(5)
    const fila = (n: number) => tabla.getByRole('row').nth(n)
    await expect(fila(1)).toContainText('Al corriente')
    await expect(fila(1)).toContainText('Sin atraso')
    // Spec 019: el MOROSO del enum (dentro de la gracia) se dice "Al corriente".
    await expect(fila(2)).toContainText('Al corriente')
    await expect(fila(2)).toContainText('1 mes')
    await expect(fila(3)).toContainText('Moroso')
    await expect(fila(4)).toContainText('Moroso')
    await expect(tabla).not.toContainText(/\b(OK|AVISAR|MOROSO|SUSPENDER|SIN PAGO)\b|Suspendido|Fuera del panel/)
    expect(await fondo(fila(4).getByText('Moroso', { exact: true }))).toBe(MOROSO_BG)
    expect(await fondo(fila(3).getByText('Moroso', { exact: true }))).toBe(MOROSO_BG)
    // UX-W2-2: con Moroso, las celdas en atraso de la tira van en #8C1D18.
    const celdas = await fila(4).getByRole('img').locator(':scope > div').evaluateAll((es) => es.map((e) => getComputedStyle(e).backgroundColor))
    expect(celdas.filter((c) => c === MOROSO_BG).length).toBeGreaterThan(0)
    const ultima = (await tabla.getByRole('row').last().boundingBox())!
    expect(ultima.y + ultima.height).toBeLessThanOrEqual(768)
    await expect(page.getByRole('button', { name: /^Cobrar/ })).toBeInViewport()
    await sinDesborde(page)
    await sinViolacionesGraves(page)
    await captura(page, '02-ficha-etiquetas-1366')
  })

  test('en tarjetas el atraso en 0 dice "Sin atraso" y AVISAR se dice "Al corriente" (UX-W2-3, spec 019)', async ({ page }) => {
    await page.setViewportSize(MOVIL)
    const api = await entrar(page)
    api.titulares.set('maria', { ...mariaConEtiquetas(), tags: [tag('t1', '00051290', '2026-12', 'AVISAR', null, 0, 'Nissan Versa')] } as never)
    await page.goto('/titular/maria')
    const tarjeta = page.getByRole('list', { name: 'TAGs del titular' }).getByRole('listitem').first()
    await expect(tarjeta).toContainText('Al corriente')
    await expect(tarjeta).toContainText('Sin atraso')
    await expect(tarjeta).not.toContainText('Por vencer')
    await sinDesborde(page)
  })
})

test.describe('W-2 · Búsqueda (frames 03 y 04)', () => {
  const resultado = (id: string, titulo: string, tipo: Resultado['tipo'], tagsEnSuspender: number, tagsMorosos: number, extra: Partial<Resultado> = {}): Resultado => ({
    tipo, id, titulo, coincide: 'nombre', exacta: false, titularId: id, titularNombre: titulo, tipoTitular: 'residente', domicilio: 'CR-114',
    numeroDeTags: 4, tagsEnSuspender, tagsMorosos, tagsSuspendidos: 0, accesoPadresSuspendido: false, ...extra,
  })
  const RESULTADOS = [
    resultado('mariana', 'Mariana Robles Ibarra', 'titular', 3, 1),
    resultado('jorge', 'Jorge Robles Salinas', 'titular', 1, 0),
    resultado('patricia', 'Patricia Robledo Leal', 'titular', 0, 0),
    resultado('ramon', 'Toyota Corolla · RBL-332', 'vehiculo', 1, 1, { coincide: 'placas', titularNombre: 'Ramón Ortiz Robles' }),
  ]
  const preparar = (api: ApiFalsa) => { api.resultadosBusqueda = RESULTADOS }

  test('una sola píldora Moroso con cualquier TAG en SUSPENDER, filtro Todos / Moroso en el servidor, conteo con el filtro y Esc vuelve a "Todos"', async ({ page }) => {
    await page.setViewportSize(ESCRITORIO)
    const api = await entrar(page, 'super.norte', preparar)
    const campo = page.getByRole('combobox', { name: 'Buscar' })
    await campo.fill('robles')
    const lista = page.getByRole('listbox', { name: 'Resultados' })
    await expect(lista.getByRole('option')).toHaveCount(4)
    const opcion = (n: number) => lista.getByRole('option').nth(n)
    await expect(opcion(0).locator('.MuiChip-label')).toHaveText(['Moroso'])
    await expect(opcion(1).locator('.MuiChip-label')).toHaveText(['Moroso'])
    await expect(opcion(2).locator('.MuiChip-label')).toHaveCount(0)
    await expect(opcion(3).locator('.MuiChip-label')).toHaveText(['Moroso'])
    await expect(lista).not.toContainText(/SUSPENDER|Suspendido/)

    const filtro = page.getByRole('group', { name: 'Filtrar por estado' })
    await expect(filtro.getByRole('button')).toHaveText(['Todos', 'Moroso', 'Suspendido'])
    await expect(filtro.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true')
    const alto = (await filtro.getByRole('button', { name: 'Todos' }).boundingBox())!.height
    expect(alto).toBe(28)
    await sinViolacionesGraves(page)
    await captura(page, '03-busqueda-filtro-1366')

    await filtro.getByRole('button', { name: 'Moroso' }).click()
    await expect(filtro.getByRole('button', { name: 'Moroso' })).toHaveAttribute('aria-pressed', 'true')
    await expect(filtro.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'false')
    await expect(lista.getByRole('option')).toHaveCount(3)
    await expect(page.getByRole('status').filter({ hasText: 'resultados' })).toHaveText('3 resultados con TAGs morosos · la coincidencia exacta va primero')
    expect(api.estadosBuscados).toContain('moroso')
    expect(api.estadosBuscados).not.toContain('suspendido')
    // Con el ratón el foco sigue en el campo: ↓ y Enter abren el segundo resultado.
    await expect(campo).toBeFocused()

    await campo.press('Escape')
    await campo.fill('robles')
    await expect(lista.getByRole('option')).toHaveCount(4)
    await expect(filtro.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true')
    expect(api.estadosBuscados.at(-1)).toBeNull()
  })

  test('sin resultados con filtro: lo dice y ofrece "Incluir bajas"; los chips se alcanzan con Tab, no con las flechas', async ({ page }) => {
    await page.setViewportSize(ESCRITORIO)
    await entrar(page, 'super.norte', (api) => { api.resultadosBusqueda = [resultado('patricia', 'Patricia Robledo Leal', 'titular', 0, 0)] })
    const campo = page.getByRole('combobox', { name: 'Buscar' })
    await campo.fill('robles')
    await expect(page.getByRole('option')).toHaveCount(1)
    await campo.press('ArrowDown')
    await expect(campo).toBeFocused()
    await campo.press('Tab')
    await expect(page.getByRole('group', { name: 'Filtrar por estado' }).getByRole('button', { name: 'Todos' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Moroso' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('status').filter({ hasText: 'Sin resultados' })).toHaveText('Sin resultados con TAGs morosos para robles')
    await expect(page.getByRole('checkbox', { name: 'Incluir bajas' })).toBeVisible()
  })

  test('360: chips de 44 px sin envolver y las píldoras en una tercera línea', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await entrar(page, 'super.norte', preparar)
    // En Caja el campo ya está a la vista (UX-D7); en otras pantallas se abre con "Buscar".
    const buscar = page.getByRole('button', { name: 'Buscar', exact: true })
    if (await buscar.isVisible()) await buscar.click()
    const campo = page.getByRole('combobox', { name: 'Buscar' })
    await campo.fill('robles')
    const filtro = page.getByRole('group', { name: 'Filtrar por estado' })
    await filtro.getByRole('button', { name: 'Moroso' }).click()
    const lista = page.getByRole('listbox', { name: 'Resultados' })
    await expect(lista.getByRole('option')).toHaveCount(3)
    const chips = await filtro.getByRole('button').evaluateAll((es) => es.map((e) => e.getBoundingClientRect()).map((r) => ({ y: r.y, h: r.height })))
    expect(chips.every((c) => c.h === 44 && c.y === chips[0]!.y)).toBe(true)
    const primera = lista.getByRole('option').first()
    const texto = (await primera.getByText('Mariana Robles Ibarra').boundingBox())!
    const pildora = (await primera.getByText('Moroso', { exact: true }).boundingBox())!
    expect(pildora.y).toBeGreaterThan(texto.y + texto.height)
    expect((await primera.boundingBox())!.height).toBeGreaterThanOrEqual(56)
    await sinDesborde(page)
    await captura(page, '04-busqueda-filtro-360')
  })
})

test.describe('W-2 · Carga al panel (frame 05)', () => {
  const cambio = (tagId: string, numero: string, titular: string, motivo: string, suspension: string | null) => ({ tagId, numero, titular, motivo, suspension, reemplazadoPor: null })

  test('"Salen por falta de pago" con Moroso en todo SUSPENDER (nula = Sin pagos) y "Salen por cancelación" con los SACADO de antes', async ({ page }) => {
    await page.setViewportSize(ESCRITORIO)
    await entrar(page, 'super.norte', (api) => {
      api.entranCarga = [{ tagId: 'e1', numero: '00051290', titular: 'Mariana Robles Ibarra', motivo: 'pagó', suspension: null, reemplazadoPor: null }]
      api.salenCarga = [
        cambio('s1', '00031102', 'Mariana Robles Ibarra', 'SUSPENDER', 'SUSPENDIDO'),
        cambio('s2', '00042210', 'Jorge Robles Salinas', 'SUSPENDER', 'SUSPENDIDO'),
        cambio('s3', '00064410', 'Sofía Treviño Garza', 'SUSPENDER', null),
        cambio('s4', '00027781', 'Mariana Robles Ibarra', 'SUSPENDER', 'MOROSO'),
        cambio('s5', '00037745', 'Mariana Robles Ibarra', 'CANCELADO', null),
        cambio('s6', '00038801', 'Pedro Muestra', 'SACADO', null),
      ]
    })
    await page.goto('/carga')
    const lista = page.getByRole('region', { name: 'Cambios de la carga, desplazable' })
    await expect(lista.getByRole('heading', { level: 3 })).toHaveText(['Entran (1)', 'Salen por cancelación (2)', 'Salen por falta de pago (4)'])
    const pago = page.getByRole('region', { name: 'Salen por falta de pago' })
    await expect(pago.locator('.MuiChip-label')).toHaveText(['Moroso', 'Moroso', 'Sin pagos', 'Moroso'])
    for (const m of await pago.getByText('Moroso', { exact: true }).all()) expect(await fondo(m)).toBe(MOROSO_BG)
    const cancelacion = page.getByRole('region', { name: 'Salen por cancelación' })
    await expect(cancelacion).toContainText('00037745 · Mariana Robles Ibarra · cancelado')
    await expect(cancelacion).toContainText('00038801 · Pedro Muestra · sacado')
    await expect(lista).not.toContainText(/SUSPENDER|SACADO|CANCELADO|Suspendido/)
    await sinViolacionesGraves(page)
    await captura(page, '05-carga-salen-1366')
  })
})

test.describe('W-2 · Cobro (frame 06)', () => {
  test('antes › después con las etiquetas nuevas: Moroso › Al corriente, y sin flecha si la etiqueta no cambia (spec 019)', async ({ page }) => {
    await page.setViewportSize(ESCRITORIO)
    await entrar(page, 'caja.norte')
    await page.goto('/titular/maria/cobrar')
    const tarjeta = (n: string) => page.getByRole('group', { name: `TAG ${n}` })
    await expect(tarjeta('10000002').locator('.MuiChip-label')).toHaveText(['Moroso', 'Al corriente'])
    await expect(tarjeta('10000001').locator('.MuiChip-label')).toHaveText(['Al corriente'])
    expect(await fondo(tarjeta('10000002').getByText('Moroso', { exact: true }))).toBe(MOROSO_BG)
    // El talón dice el estado nuevo con su etiqueta, no con el código de la API.
    const talon = page.getByRole('region', { name: 'Vista previa del cobro' })
    await expect(talon).toContainText('Pagado hasta nov 2026 · Al corriente')
    await expect(talon).not.toContainText(/\b(OK|AVISAR|MOROSO|SUSPENDER)\b/)
    await sinDesborde(page)
    await captura(page, '06-cobro-1366')
  })
})

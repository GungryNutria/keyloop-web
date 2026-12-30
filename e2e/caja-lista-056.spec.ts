import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { quieto } from './quieto'
import { titularesFalsos, titularFalso } from './titulares-056'

// Spec 056 (E1): la lista de titulares en Caja. Diseño: docs/diseno/056, pantallas 05 a 07, 17 y 21. Con CAPTURAS_056=<carpeta> guarda las pantallas.

async function entrar(page: Page, usuario = 'caja.norte', preparar?: (a: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.titularesDeLista = titularesFalsos()
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (['admin.demo', 'caja.ambas'].includes(usuario)) await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  return api
}
const lista = (page: Page) => page.getByRole('region', { name: 'Titulares' })
const pie = (page: Page) => lista(page).getByRole('status')
const estado = (page: Page, name: string | RegExp) => lista(page).getByRole('group', { name: 'Estado de pago' }).getByRole('button', { name })
const nombres = (page: Page) => lista(page).getByRole('table').getByRole('link')
const campo = (page: Page) => page.getByLabel('Buscar', { exact: true })
const enLaLista = (page: Page) => page.getByRole('button', { name: /^Ver en la lista todos los titulares con/ })
const tipo = async (page: Page, cual: string) => { await lista(page).getByRole('combobox').click(); await page.getByRole('option', { name: cual }).click() }
const buscar = async (page: Page, q: string) => { await campo(page).fill(q); await enLaLista(page).click() }
/** Lo buscado no queda en ningún lugar que sobreviva a la pantalla. */
const sinRastro = async (page: Page, q: string) => {
  const donde = await page.evaluate(() => JSON.stringify([location.href, history.state, { ...sessionStorage }, { ...localStorage }, document.title]))
  expect(donde.toLowerCase()).not.toContain(q)
}

test('la lista: columnas, conteos, estado con «1 de 2», TAGs de más y sin TAG; la búsqueda nace enfocada', async ({ page }) => {
  await entrar(page)
  await expect(campo(page)).toBeFocused()
  await expect(lista(page).getByRole('columnheader')).toHaveText(['Titular', 'Unidad', 'Estado de pago', 'TAGs'])
  await expect(nombres(page)).toHaveCount(25)
  await expect(pie(page)).toHaveText('1 a 25 de 248')
  await expect(estado(page, /./)).toHaveText(['Todos', 'Morosos (31)', 'Suspendidos (4)'])
  const fila = (n: string) => lista(page).getByRole('row').filter({ has: page.getByRole('link', { name: n, exact: true }) }).getByRole('cell')
  await expect(fila('Ana Ficticio')).toHaveText(['Ana Ficticio', 'UNO-B-108', 'Moroso1 de 2', '1000004110000042'])
  await expect(fila('Beto Prueba').last()).toHaveText('1000011510000116y 1 más')
  await expect(fila('Darío Prueba').first()).toHaveText('Darío PruebaEscolar')
  await expect(fila('Fabián Ejemplo').nth(2)).toHaveText('Suspendido')
  await expect(fila('Hugo Muestra')).toHaveText(['Hugo Muestra', 'UNO-A-110', 'Sin TAG', '—'])
  await expect(fila('Karla Ficticio').nth(2)).toHaveText('Sin pagos')
})

test('filtros, orden y página van en la dirección; un filtro regresa a la página 1 y los conteos siguen al tipo, no al estado', async ({ page }) => {
  const api = await entrar(page)
  await lista(page).getByRole('button', { name: 'Siguiente' }).click()
  await expect(page).toHaveURL('/?pagina=2')
  await expect(pie(page)).toHaveText('26 a 50 de 248')
  await estado(page, /^Morosos/).click()
  await expect(page).toHaveURL('/?estado=moroso')
  await expect(pie(page)).toHaveText('1 a 25 de 31')
  await expect(estado(page, /^Morosos/)).toHaveAttribute('aria-pressed', 'true')
  await expect(estado(page, 'Suspendidos (4)')).toBeVisible()
  await tipo(page, 'Escolar')
  await expect(page).toHaveURL('/?estado=moroso&tipo=escolar')
  const escolares = api.titularesDeLista.filter((t) => t.tipo === 'escolar')
  const suyos = escolares.filter((t) => t.tagsMorosos).length
  await expect(estado(page, /^Morosos/)).toHaveText(`Morosos (${suyos})`)
  await expect(estado(page, /^Suspendidos/)).toHaveText(`Suspendidos (${escolares.filter((t) => t.tagsSuspendidos).length})`)
  await expect(pie(page)).toHaveText(`${suyos} titulares`)
  await tipo(page, 'Todos los tipos')
  await estado(page, 'Todos').click()
  await expect(page).toHaveURL('/')
  const unidad = lista(page).getByRole('columnheader', { name: 'Unidad' })
  await unidad.getByRole('button').click()
  await expect(page).toHaveURL('/?orden=unidad')
  await expect(unidad).toHaveAttribute('aria-sort', 'ascending')
  await unidad.getByRole('button').click()
  await expect(page).toHaveURL('/?orden=unidad&direccion=desc')
  await expect(unidad).toHaveAttribute('aria-sort', 'descending')
  await page.reload()
  await expect(unidad).toHaveAttribute('aria-sort', 'descending')
})

test('dos clics seguidos en Siguiente son dos páginas; al final no avanza ni pierde el foco, y una página que no existe lleva a la última', async ({ page }) => {
  await entrar(page)
  const siguiente = lista(page).getByRole('button', { name: 'Siguiente' })
  await expect(pie(page)).toHaveText('1 a 25 de 248')
  await siguiente.dblclick()
  await expect(pie(page)).toHaveText('51 a 75 de 248')
  await page.goto('/?pagina=99')
  await expect(page).toHaveURL('/?pagina=10')
  await expect(pie(page)).toHaveText('226 a 248 de 248')
  await expect(siguiente).toHaveAttribute('aria-disabled', 'true')
  await siguiente.focus()
  await page.keyboard.press('Enter')
  await expect(siguiente).toBeFocused()
  await expect(pie(page)).toHaveText('226 a 248 de 248')
})

test('la búsqueda de siempre no cambia, y al pie ofrece verlo en la lista sin dejar rastro', async ({ page }) => {
  const api = await entrar(page)
  await campo(page).fill('ejemplo')
  await expect(page.getByRole('option')).toHaveCount(2)
  await expect(enLaLista(page)).toHaveText('Ver en la lista todos los titulares con «ejemplo»')
  await campo(page).press('Enter')
  await expect(page).toHaveURL('/titular/maria')
  // Desde otra pantalla.
  await buscar(page, 'prueba')
  await expect(page).toHaveURL('/')
  await expect(lista(page)).toContainText('Búsqueda: prueba')
  await expect(campo(page)).toHaveValue('')
  await expect(campo(page)).toBeFocused()
  await expect(nombres(page).first()).toHaveText(/Prueba/)
  expect(api.listados.at(-1)).toContain('q=prueba')
  await sinRastro(page, 'prueba')
  // Los filtros se suman, y al volver de la ficha todo sigue.
  await estado(page, /^Morosos/).click()
  await expect(page).toHaveURL('/?estado=moroso')
  const primero = (await nombres(page).first().textContent())!
  await nombres(page).first().click()
  await expect(page).toHaveURL(/\/titular\//)
  await page.goBack()
  await expect(page).toHaveURL('/?estado=moroso')
  await expect(lista(page)).toContainText('Búsqueda: prueba')
  await expect(nombres(page).first()).toHaveText(primero)
  await sinRastro(page, 'prueba')
  // Buscar otra vez es ver todos: sin el filtro que había.
  await buscar(page, 'demo')
  await expect(page).toHaveURL('/')
  await lista(page).getByRole('button', { name: 'Quitar la búsqueda' }).click()
  await expect(pie(page)).toHaveText('1 a 25 de 248')
  await expect(estado(page, 'Todos')).toBeFocused()
})

test('lo buscado se borra al recargar, al cambiar de privada y al salir', async ({ page }) => {
  await entrar(page, 'caja.ambas')
  await buscar(page, 'prueba')
  await expect(lista(page)).toContainText('Búsqueda: prueba')
  await page.reload()
  await expect(pie(page)).toHaveText('1 a 25 de 248')
  await expect(lista(page)).not.toContainText('Búsqueda')
  const cambiar = async (a: RegExp) => { await page.getByRole('button', { name: /Cambiar de privada/ }).click(); await page.getByRole('menuitem', { name: a }).click(); await expect(page.getByRole('menu')).toHaveCount(0) }
  await buscar(page, 'prueba')
  await cambiar(/Demo Sur/)
  await expect(page.getByText('Ahora trabajas en Demo Sur')).toBeVisible()
  await expect(pie(page)).toHaveText('1 a 25 de 248')
  await cambiar(/Demo Norte/)
  await expect(page.getByText('Ahora trabajas en Demo Norte')).toBeVisible()
  await expect(lista(page)).not.toContainText('Búsqueda')
  await buscar(page, 'prueba')
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page).toHaveURL('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await expect(pie(page)).toHaveText('1 a 25 de 248')
  await expect(lista(page)).not.toContainText('Búsqueda')
})

test('al cambiar de privada no se ve nadie de la anterior mientras llega la nueva', async ({ page }) => {
  const api = await entrar(page, 'caja.ambas')
  await expect(nombres(page)).toHaveCount(25)
  let soltar = () => {}
  const espera = new Promise<void>((r) => { soltar = r })
  await page.route(/\/api\/v1\/titulares\?/, async (r) => { await espera; await r.fallback() })
  await page.getByRole('button', { name: /Cambiar de privada/ }).click()
  await page.getByRole('menuitem', { name: /Demo Sur/ }).click()
  await expect(page.getByText('Ahora trabajas en Demo Sur')).toBeVisible()
  await expect(lista(page)).not.toContainText(/Ana|\(31\)/)
  api.titularesDeLista = [titularFalso({ id: 'sur', nombre: 'Sara Sureña' })]
  soltar()
  await expect(nombres(page)).toHaveText(['Sara Sureña'])
  await expect(pie(page)).toHaveText('1 titular')
})

test('mientras llega otra página, la anterior se atenúa y no se puede abrir; con otra búsqueda no se queda', async ({ page }) => {
  await entrar(page)
  await expect(nombres(page)).toHaveCount(25)
  let soltar = () => {}
  let espera = new Promise<void>((r) => { soltar = r })
  await page.route(/\/api\/v1\/titulares\?/, async (r) => { await espera; await r.fallback() })
  await lista(page).getByRole('button', { name: 'Siguiente' }).click()
  await expect(lista(page).locator('tbody')).toHaveAttribute('inert')
  await lista(page).locator('tbody tr').first().click({ force: true })
  await expect(page).toHaveURL('/?pagina=2')
  soltar()
  await expect(pie(page)).toHaveText('26 a 50 de 248')
  await expect(lista(page).locator('tbody')).not.toHaveAttribute('inert')
  espera = new Promise<void>((r) => { soltar = r })
  await buscar(page, 'prueba')
  await expect(lista(page)).toContainText('Búsqueda: prueba')
  await expect(nombres(page)).toHaveCount(0)
  soltar()
  await expect(nombres(page).first()).toHaveText(/Prueba/)
})

test('todo el renglón abre la ficha; si la lista falla, se dice ahí y la búsqueda sigue', async ({ page }) => {
  let caida = true
  await entrar(page, 'caja.norte', (a) => { a.titularesDeLista = [titularFalso({ id: 'maria', nombre: 'María Ejemplo' })] })
  await page.route(/\/api\/v1\/titulares\?/, (r) => (caida ? r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' }) }) : r.fallback()))
  await page.reload()
  await expect(lista(page).getByRole('alert')).toHaveText('Algo salió mal.')
  await expect(page.getByRole('button', { name: /^Dar de alta/ })).toBeVisible()
  await campo(page).fill('ejemplo')
  await expect(page.getByRole('option')).toHaveCount(2)
  await campo(page).press('Escape')
  caida = false
  await lista(page).getByRole('button', { name: 'Reintentar' }).click()
  await lista(page).getByRole('cell').nth(1).click()
  await expect(page).toHaveURL('/titular/maria')
})

test('sin resultados se quitan los filtros; sin titulares, el texto es por rol', async ({ page }) => {
  await entrar(page)
  await buscar(page, 'zzz')
  await expect(pie(page)).toHaveText('Ningún titular con estos filtros.')
  await lista(page).getByRole('button', { name: 'Quitar filtros' }).click()
  await expect(pie(page)).toHaveText('1 a 25 de 248')
  await expect(estado(page, 'Todos')).toBeFocused()
})

test('de una lista vacía a otro filtro dice que está cargando, no «Ningún titular»', async ({ page }) => {
  await entrar(page, 'caja.norte', (a) => { a.titularesDeLista = a.titularesDeLista.filter((t) => !t.tagsSuspendidos) })
  await estado(page, /^Suspendidos/).click()
  await expect(pie(page)).toHaveText('Ningún titular con estos filtros.')
  let soltar = () => {}
  const espera = new Promise<void>((r) => { soltar = r })
  await page.route(/\/api\/v1\/titulares\?/, async (r) => { await espera; await r.fallback() })
  await estado(page, /^Morosos/).click()
  await expect(lista(page).getByText('Ningún titular')).toHaveCount(0)
  await expect(lista(page)).toHaveAttribute('aria-busy', 'true')
  soltar()
  await expect(nombres(page).first()).toBeVisible()
})

for (const [width, height] of [[1366, 768], [1180, 820]] as const) {
  test(`con Tab, el pie fijo no tapa a ninguno de los 25 (${width}×${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await entrar(page)
    await expect(nombres(page)).toHaveCount(25)
    await lista(page).getByRole('columnheader', { name: 'Estado de pago' }).getByRole('button').focus()
    const tapados: string[] = []
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab')
      await expect(nombres(page).nth(i)).toBeFocused()
      const [abajo, techo] = await page.evaluate(() => [
        document.activeElement!.getBoundingClientRect().bottom,
        document.querySelector('[aria-label="Páginas de titulares"]')!.parentElement!.getBoundingClientRect().top,
      ])
      if (abajo! > techo!) tapados.push(`${i + 1}: ${abajo} > ${techo}`)
    }
    expect(tapados).toEqual([])
  })
}
for (const [usuario, extra] of [['caja.norte', false], ['admin.demo', true]] as const) {
  test(`privada sin titulares (${usuario})`, async ({ page }) => {
    await entrar(page, usuario, (a) => { a.titularesDeLista = [] })
    await expect(page.getByText('Todavía no hay titulares en Demo Norte')).toBeVisible()
    await expect(page.getByText('Si ya los tienes en un archivo, súbelo en Configuración, Importación.')).toHaveCount(extra ? 1 : 0)
    await expect(lista(page)).toHaveCount(0)
  })
}

for (const [width, height] of [[1366, 768], [1180, 820], [390, 844], [360, 740]] as const) {
  test.describe(`a ${width}`, () => {
    test.use({ viewport: { width, height }, ...(width < 600 ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) })
    const CASOS: [string, (page: Page) => Promise<unknown>, ((a: ApiFalsa) => void)?][] = [
      ['05-caja-lista', async () => {}],
      ['06-caja-buscar', async (page) => { await campo(page).fill('ejemplo'); await expect(enLaLista(page)).toBeVisible() }],
      ['07-caja-lista-filtrada', async (page) => { await buscar(page, 'prueba'); await expect(lista(page)).toContainText('Búsqueda: prueba') }],
      ['17-caja-sin-titulares', async () => {}, (a) => { a.titularesDeLista = [] }],
      ['21-caja-acceso-padres', async () => {}, (a) => { a.titularesDeLista = a.titularesDeLista.slice(0, 25).map((t) => ({ ...t, accesoPadresSuspendido: t.tipo === 'escolar' })) }],
    ]
    for (const [nombre, hacer, preparar] of CASOS) {
      test(`${nombre}: sin desborde, controles de 44 px y axe sin hallazgos graves`, async ({ page }) => {
        await entrar(page, 'caja.norte', preparar)
        await hacer(page)
        await page.waitForLoadState('networkidle')
        const m = await page.evaluate(() => {
          const principal = document.querySelector('main')!
          return {
            desborde: [document.documentElement, principal].filter((e) => e.scrollWidth > e.clientWidth).length,
            chicos: innerWidth >= 1024 ? [] : Array.from(principal.querySelectorAll('a, button, [role=button], [role=combobox]')).filter((e) => { const c = (e.closest('.MuiInputBase-root') ?? e).getBoundingClientRect(); return c.width < 43.5 || c.height < 43.5 }).map((e) => e.textContent),
          }
        })
        expect(m).toEqual({ desborde: 0, chicos: [] })
        if (width < 1024 && nombre.startsWith('05')) await expect(lista(page).getByRole('listitem').nth(1)).toHaveText('Ana FicticioUNO-B-108 · 2 TAGsMoroso1 de 2')
        await quieto(page)
        const axe = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
        expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
        const carpeta = process.env.CAPTURAS_056
        if (carpeta && width !== 360) await page.screenshot({ path: `${carpeta}/${nombre}-${width}.png` })
      })
    }
  })
}

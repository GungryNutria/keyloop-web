import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeRosa } from './api-falsa'
import { elegirMetodo } from './metodo'

// E2E del responsivo (T-59, DT-1, UX-D7): AC-UX-80 a AC-UX-91 contra la API simulada.
// Proyectos: `movil` (360 x 740), `tableta` (768 x 1024) y `chromium` (1366 x 768). Cada prueba dice dónde corre.

const proyecto = () => test.info().project.name
const soloEn = (...nombres: string[]) => test.skip(!nombres.includes(proyecto()), `Corre solo en ${nombres.join(' y ')}`)

async function arrancar(page: Page) {
  const api = new ApiFalsa()
  await api.instalar(page)
  api.titulares.set('rosa', fichaDeRosa())
  return api
}

async function entrarComo(page: Page, usuario: string, enElegirPrivada?: () => Promise<void>) {
  await page.goto('/')
  await expect(page).toHaveURL(/\/entrar$/)
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (['caja.ambas', 'admin.demo'].includes(usuario)) {
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
    await enElegirPrivada?.()
    await page.getByRole('button', { name: /^Entrar a/ }).click()
  }
  await expect(page).toHaveURL('/')
}

// Con el cajón abierto el resto de la página es aria-hidden: el botón se busca por su relación con el cajón.
const menu = (page: Page) => page.locator('button[aria-controls="cajon-principal"]')
const cajon = (page: Page) => page.getByRole('navigation', { name: 'Principal' })
const barraDeAccion = (page: Page, nombre: string) => page.getByRole('group', { name: nombre })

/** Lo que mide el área táctil de un control: los campos miden su caja completa, no el `input` de adentro. */
async function medidas(loc: Locator) {
  return loc.evaluateAll((els) =>
    els.map((e) => {
      const caja = (e.closest('[role=search] > div') ?? e.closest('.MuiInputBase-root') ?? e).getBoundingClientRect()
      const estilo = getComputedStyle(e)
      return { nombre: (e.getAttribute('aria-label') ?? e.textContent ?? e.tagName).trim().slice(0, 40), ancho: caja.width, alto: caja.height, fuente: parseFloat(estilo.fontSize), campo: e.matches('input:not([type=checkbox]):not([type=radio]), textarea') }
    }),
  )
}

const CONTROLES = 'button, a[href], input:not([type=hidden]):not([aria-hidden=true]), textarea, select, [role=tab], [role=menuitem], [role=option], [role=radio], [role=checkbox]'

async function controlesTactiles(page: Page, donde: string) {
  const todos = page.locator(CONTROLES).locator('visible=true')
  // Un enlace dentro de un párrafo es la única excepción (WCAG 2.5.8).
  const sinParrafo = todos.filter({ hasNot: page.locator('xpath=self::a[ancestor::p]') })
  const lista = await medidas(sinParrafo)
  const chicos = lista.filter((m) => m.ancho < 43.5 || m.alto < 43.5).map((m) => `${m.nombre} ${Math.round(m.ancho)}x${Math.round(m.alto)}`)
  expect(chicos, `${donde}: controles de menos de 44 px`).toEqual([])
  const letra = lista.filter((m) => m.campo && m.fuente < 16).map((m) => `${m.nombre} ${m.fuente}px`)
  expect(letra, `${donde}: campos con texto de menos de 16 px`).toEqual([])
}

async function sinDesborde(page: Page, donde: string) {
  const r = await page.evaluate(() => {
    const ancho = window.innerWidth
    const fuera = Array.from(document.querySelectorAll('body *'))
      .filter((e) => {
        const c = e.getBoundingClientRect()
        if (!c.width || !c.height || getComputedStyle(e).visibility === 'hidden') return false
        if (e.closest('[role=tablist], .MuiTabs-scroller, [aria-hidden=true]')) return false
        return c.right > ancho + 1
      })
      .slice(0, 5)
      .map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 50)}`)
    return { scroll: document.documentElement.scrollWidth, ancho, fuera }
  })
  expect(r.scroll, `${donde}: scroll horizontal de página`).toBeLessThanOrEqual(r.ancho)
  expect(r.fuera, `${donde}: elementos fuera del borde derecho`).toEqual([])
}

async function sinViolacionesGraves(page: Page, donde: string) {
  // Sin transiciones a medias (un botón que pasa de inactivo a activo cambia de color en 250 ms).
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(450)
  const r = await new AxeBuilder({ page }).analyze()
  const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(graves, `${donde}: ${JSON.stringify(graves.map((v) => ({ id: v.id, nodos: v.nodes.map((n) => n.target) })))}`).toEqual([])
}

// ---------------------------------------------------------------------------------------------

test.describe('Shell (AC-UX-80, 81, 82)', () => {
  test('AC-UX-80: barra superior en móvil y tableta; riel de 232 px y sin botón de menú en escritorio', async ({ page }) => {
    await arrancar(page)
    await entrarComo(page, 'caja.norte')
    const barra = page.getByRole('banner')
    if (proyecto() === 'chromium') {
      expect(await cajon(page).evaluate((e) => e.getBoundingClientRect().width)).toBe(232)
      await expect(menu(page)).toHaveCount(0)
      await expect(cajon(page)).toContainText('Demo Norte')
      return
    }
    await expect(cajon(page)).toHaveCount(0)
    expect(await barra.evaluate((e) => e.getBoundingClientRect().height)).toBe(56)
    await expect(menu(page)).toBeVisible()
    await expect(barra).toContainText('Demo Norte')
    // Móvil: botón "Buscar" en la barra (en Caja el campo ya viene abierto en una fila debajo); tableta: campo abierto en la barra.
    if (proyecto() === 'movil') await expect(barra.getByRole('button', { name: /búsqueda|Buscar/ })).toBeVisible()
    else await expect(barra.getByRole('combobox', { name: 'Buscar' })).toBeVisible()
  })

  test('AC-UX-81: el cajón abre con el foco en la sección actual, atrapa el foco, Esc lo cierra y la insignia dice cuántas solicitudes', async ({ page }) => {
    soloEn('movil', 'tableta')
    await arrancar(page)
    await entrarComo(page, 'super.norte')
    await expect(menu(page)).toHaveAccessibleName(/1 solicitud por autorizar/)
    await menu(page).click()
    await expect(menu(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(cajon(page)).toBeVisible()
    await expect(cajon(page).getByRole('link', { name: 'Caja', exact: true })).toBeFocused()
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => !!document.activeElement?.closest('nav[aria-label="Principal"]'))).toBe(true)
    }
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Shift+Tab')
      expect(await page.evaluate(() => !!document.activeElement?.closest('nav[aria-label="Principal"]'))).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(cajon(page)).toHaveCount(0)
    await expect(menu(page)).toBeFocused()
    await menu(page).click()
    await cajon(page).getByRole('link', { name: /^Solicitudes/ }).click()
    await expect(page).toHaveURL(/\/solicitudes$/)
    await expect(cajon(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  })

  test('AC-UX-82: la búsqueda móvil viene abierta en Caja, se abre con un toque, da resultados de 56 px y Esc devuelve el foco', async ({ page }) => {
    soloEn('movil')
    await arrancar(page)
    await entrarComo(page, 'caja.norte')
    await expect(page.getByRole('combobox', { name: 'Buscar' })).toBeFocused()
    await page.getByRole('combobox', { name: 'Buscar' }).fill('ejemplo')
    const opcion = page.getByRole('option', { name: /María Ejemplo/ }).first()
    await expect(opcion).toBeVisible()
    await opcion.click()
    await expect(page).toHaveURL(/\/titular\/maria$/)
    // Fuera de Caja la búsqueda está cerrada: "Buscar" la abre con el foco en un toque.
    await expect(page.getByRole('combobox', { name: 'Buscar' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    const campo = page.getByRole('combobox', { name: 'Buscar' })
    await expect(campo).toBeFocused()
    await campo.fill('ejemplo')
    const opciones = page.getByRole('option')
    await expect(opciones.first()).toBeVisible()
    for (const o of await opciones.all()) expect((await o.boundingBox())!.height).toBeGreaterThanOrEqual(56)
    await page.keyboard.press('Escape')
    await expect(campo).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toBeFocused()
  })
})

// ---------------------------------------------------------------------------------------------

const MEDIDAS = [
  { width: 320, height: 640 },
  { width: 360, height: 740 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1366, height: 768 },
]

test.describe('Sin scroll horizontal (AC-UX-83)', () => {
  test('ninguna pantalla desborda en 320, 360, 768, 1024 y 1366 de ancho', async ({ page }) => {
    soloEn('chromium')
    test.setTimeout(180_000)
    const api = await arrancar(page)
    for (const m of MEDIDAS) {
      const medida = `${m.width}x${m.height}`
      await page.setViewportSize(m)
      await page.goto('/entrar')
      await sinDesborde(page, `Entrar ${medida}`)
      await entrarComo(page, 'admin.demo', () => sinDesborde(page, `Elegir privada ${medida}`))
      await page.getByRole('combobox', { name: 'Buscar' }).fill('ejemplo')
      await expect(page.getByRole('option').first()).toBeVisible()
      await sinDesborde(page, `Caja con resultados ${medida}`)
      for (const [ruta, nombre] of [
        ['/titular/maria', 'ficha de María'],
        ['/titular/rosa', 'ficha de Rosa'],
        ['/unidad/u101', 'ficha de la unidad'],
        ['/titular/maria/cobrar', 'cobro de María'],
        ['/ticket/t1', 'confirmación'],
        ['/solicitudes', 'Solicitudes'],
        ['/reportes/tickets', 'Reportes'],
        ['/configuracion/precios', 'Configuración (aviso o pantalla)'],
        ['/carga', 'Carga al panel'],
        ['/inventario', 'Inventario'],
        ['/inventario/agregar', 'Agregar TAGs'],
      ] as const) {
        await page.goto(ruta)
        await expect(page.getByRole('main')).toBeVisible()
        await expect(page.getByRole('heading').first()).toBeVisible()
        await sinDesborde(page, `${nombre} ${medida}`)
      }
      await page.goto('/alta')
      await page.getByRole('button', { name: 'Proveedor' }).click()
      await page.getByLabel('Nombre', { exact: true }).fill('Proveedor Demo')
      for (let paso = 1; paso <= 4; paso++) {
        await sinDesborde(page, `Alta paso ${paso} ${medida}`)
        if (paso < 4) await page.getByRole('button', { name: /^Siguiente/ }).click()
      }
      await page.goto('/')
      await page.evaluate(() => fetch('/api/v1/sesion', { method: 'DELETE' }))
      api.persona = null
      api.activa = null
    }
  })
})

test.describe('Tarjetas en lugar de tablas (AC-UX-84)', () => {
  test('los TAGs son tarjetas en móvil y tableta; tickets, tarjetas en móvil y tabla en tableta', async ({ page }) => {
    soloEn('movil', 'tableta')
    await arrancar(page)
    await entrarComo(page, 'caja.norte')
    await page.goto('/titular/maria')
    const tags = page.getByRole('list', { name: 'TAGs del titular' })
    await expect(tags.getByRole('listitem')).toHaveCount(2)
    await expect(page.getByRole('table', { name: 'TAGs del titular' })).toHaveCount(0)
    await expect(tags.getByRole('listitem').first()).toContainText('10000001')
    // Spec 019: el MOROSO del enum (dentro de la gracia) se dice "Al corriente".
    await expect(tags.getByRole('listitem').first()).toContainText('Al corriente')
    await expect(tags.getByRole('listitem').first()).toContainText('Pagado hasta oct 2026')
    await expect(tags.getByRole('listitem').first()).toContainText('Próxima carga')
    await page.goto('/reportes')
    if (proyecto() === 'movil') {
      await expect(page.getByRole('list', { name: 'Tickets' }).getByRole('listitem')).toHaveCount(2)
      await expect(page.getByRole('table', { name: 'Tickets' })).toHaveCount(0)
      await expect(page.getByRole('status').filter({ hasText: '2 tickets' })).toBeVisible()
    } else {
      await expect(page.getByRole('table', { name: 'Tickets' })).toBeVisible()
      await page.goto('/titular/maria')
      // Spec 019 (UX-3): desde sm, "Últimos tickets" es una lista compacta (folio · fecha | total | Ver) que cabe en un tercio.
      await expect(page.getByRole('list', { name: 'Últimos tickets' })).toBeVisible()
    }
    await sinDesborde(page, 'tarjetas')
  })
})

test.describe('Diálogos (AC-UX-85)', () => {
  test('Editar titular y Cambiar contraseña van a pantalla completa; las confirmaciones dejan 16 px por lado', async ({ page }) => {
    soloEn('movil')
    await arrancar(page)
    await entrarComo(page, 'super.norte')
    await page.goto('/titular/maria')
    const editar = page.getByRole('button', { name: 'Editar', exact: true })
    await editar.click()
    const dialogo = page.getByRole('dialog', { name: /Editar a María/ })
    await expect(dialogo).toBeVisible()
    const caja = (await dialogo.boundingBox())!
    const vista = page.viewportSize()!
    expect(caja.width).toBe(vista.width)
    expect(caja.height).toBe(vista.height)
    const cerrar = dialogo.getByRole('button', { name: 'Cerrar' })
    expect((await cerrar.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    const guardar = dialogo.getByRole('button', { name: 'Guardar' })
    expect((await guardar.boundingBox())!.y + (await guardar.boundingBox())!.height).toBeLessThanOrEqual(vista.height)
    await page.keyboard.press('Escape')
    await expect(dialogo).toHaveCount(0)
    await expect(editar).toBeFocused()

    await menu(page).click()
    await cajon(page).getByRole('button', { name: 'Cambiar contraseña' }).click()
    const clave = page.getByRole('dialog', { name: 'Cambiar contraseña' })
    const cajaClave = (await clave.boundingBox())!
    expect([cajaClave.width, cajaClave.height]).toEqual([vista.width, vista.height])
    await page.keyboard.press('Escape')
    await expect(clave).toHaveCount(0)

    // Confirmación con motivo (Cancelar un TAG; Sacar ya no existe, spec 017 D-8): centrada, 16 px por lado, foco en el motivo, botones de 44 px.
    // Spec 019 (UX-2): en la tarjeta, Cancelar va en el menú ⋮ del TAG.
    await page.getByRole('button', { name: 'Más acciones del TAG 10000001' }).click()
    await page.getByRole('menuitem', { name: 'Cancelar TAG' }).click()
    const conf = page.getByRole('dialog', { name: /Cancelar el TAG 10000001/ })
    const papel = (await conf.boundingBox())!
    expect(papel.x).toBe(16)
    expect(papel.width).toBe(vista.width - 32)
    expect(papel.height).toBeLessThan(vista.height)
    await expect(conf.getByRole('textbox', { name: /Motivo/ })).toBeFocused()
    for (const b of await conf.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  })
})

test.describe('Cobro (AC-UX-86)', () => {
  test('barra fija con total y Confirmar, un solo aria-live, motivo sin tapar, 5 toques y error de red dentro de la barra', async ({ page }) => {
    soloEn('movil', 'tableta')
    const api = await arrancar(page)
    await entrarComo(page, 'super.norte')
    // (5) el cobro típico: resultado, Cobrar, método (spec 034), Confirmar y Siguiente.
    await page.getByRole('combobox', { name: 'Buscar' }).fill('ejemplo')
    await page.getByRole('option', { name: /Titular María Ejemplo/ }).click() // toque 1
    await page.getByRole('button', { name: 'Cobrar' }).click() // toque 2
    const barra = barraDeAccion(page, 'Total y confirmar')
    await expect(barra).toBeVisible()
    await expect(barra).toContainText('$')
    await expect(barra.getByRole('button', { name: 'Confirmar' })).toBeDisabled()
    await expect(barra).toContainText('Elige el método de pago para confirmar')
    await elegirMetodo(page) // toque 3
    await expect(barra.getByRole('button', { name: 'Confirmar' })).toBeEnabled()
    // (1) la barra se ve al cargar y después de desplazarse hasta el final.
    const dentro = async () => {
      const b = (await barra.boundingBox())!
      const alto = page.viewportSize()!.height
      expect(b.y).toBeGreaterThanOrEqual(0)
      expect(b.y + b.height).toBeLessThanOrEqual(alto + 1)
    }
    await dentro()
    await page.getByRole('main').evaluate((m) => (m.scrollTop = m.scrollHeight))
    await dentro()
    // La barra llega al borde inferior de la ventana, sin contenido debajo.
    const pie = (await barra.boundingBox())!
    expect(Math.abs(pie.y + pie.height - page.viewportSize()!.height)).toBeLessThanOrEqual(1)
    // (2) el único Confirmar visible.
    await expect(page.getByRole('button', { name: 'Confirmar' })).toHaveCount(1)
    // (3) el total cambia con "+" y se anuncia una sola vez.
    await expect(page.locator('main [aria-live]:not(#anuncio-meses)')).toHaveCount(1) // el total; los meses tienen su propia región (T-17)
    const antes = await barra.getByRole('status').textContent()
    await page.getByRole('button', { name: 'Un mes más para 10000001' }).click()
    await expect(barra.getByRole('status')).not.toHaveText(antes!)
    // (4) con el foco en el motivo, el campo queda completo arriba de la barra.
    const motivo = page.getByLabel('Motivo del ajuste')
    await motivo.focus()
    await motivo.scrollIntoViewIfNeeded()
    const m = (await motivo.boundingBox())!
    const b = (await barra.boundingBox())!
    expect(m.y + m.height).toBeLessThanOrEqual(b.y + 1)
    // (6) con la red caída, el error se ve dentro de la barra y el botón dice Reintentar.
    api.redCaida = true
    await elegirMetodo(page)
    await barra.getByRole('button', { name: 'Confirmar' }).click()
    await expect(barra.getByRole('alert')).toContainText('No sabemos si el ticket se guardó')
    await expect(barra.getByRole('button', { name: 'Reintentar' })).toBeVisible()
    // el reintento con red funciona: toque 4 y 5.
    api.redCaida = false
    await barra.getByRole('button', { name: 'Reintentar' }).click()
    await expect(page).toHaveURL(/\/ticket\/t1$/)
    await expect(page.getByRole('heading', { name: /Folio 101/ })).toBeVisible()
    await page.getByRole('button', { name: 'Siguiente' }).click() // toque 5
    await expect(page).toHaveURL('/')
    expect(api.tickets).toHaveLength(1)
  })

  test('cobro en móvil: sin atajos a la vista, Extras apilados y renglones que dicen qué se cobra', async ({ page }) => {
    soloEn('movil')
    const api = await arrancar(page)
    await entrarComo(page, 'caja.norte')
    await page.goto('/titular/maria/cobrar')
    // Con un nombre largo el enlace de la ruta envuelve y "Cancelar" nunca se parte.
    api.nombreDeCobro = 'María de los Ángeles Fernández-Villarreal de la Garza'
    await page.goto('/titular/maria/cobrar')
    const cancelar = page.getByRole('button', { name: 'Cancelar', exact: true })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cobro')
    const ruta = page.getByRole('navigation', { name: 'Ruta' })
    await expect(ruta).toContainText('Fernández-Villarreal')
    const lineas = await cancelar.evaluate((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)))
    expect(lineas).toBeLessThanOrEqual(2) // alto de una línea más el relleno del botón
    expect((await cancelar.boundingBox())!.width).toBeGreaterThanOrEqual(60)
    expect(await cancelar.evaluate((e) => getComputedStyle(e).whiteSpace)).toBe('nowrap')
    expect(await ruta.evaluate((e) => e.getBoundingClientRect().height)).toBeGreaterThan(44) // la ruta envolvió
    expect(await ruta.evaluate((e) => e.getBoundingClientRect().right)).toBeLessThanOrEqual(360)
    api.nombreDeCobro = null
    await page.goto('/titular/maria/cobrar')
    const barra = barraDeAccion(page, 'Total y confirmar')
    await expect(barra).toContainText('$')
    // (1) ningún atajo visible.
    // innerText no incluye lo que está oculto: ningún atajo ("Alt S", "Alt M", "Alt A") a la vista.
    expect(await page.evaluate(() => /\bAlt\b/.test(document.body.innerText))).toBe(false)
    // Spec 006 (mockup 07): el descuento es un botón a todo el ancho, de 44 px y sin pista de tecla.
    const agregarDescuento = page.getByRole('group', { name: 'Descuento' }).getByRole('button', { name: 'Agregar descuento', exact: true })
    await expect(agregarDescuento).toBeVisible()
    expect((await agregarDescuento.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    // (2) "Extras" arriba y las casillas apiladas en filas de 44 px.
    const extras = page.getByRole('group', { name: 'Extras' })
    const titulo = (await extras.getByText('Extras', { exact: true }).boundingBox())!
    const nuevo = (await extras.getByRole('button', { name: 'Agregar TAG nuevo' }).boundingBox())!
    const sueltos = extras.getByRole('group', { name: 'Porta tag suelto', exact: true })
    const porta = (await sueltos.boundingBox())!
    expect(nuevo.y).toBeGreaterThanOrEqual(titulo.y + titulo.height)
    expect(porta.y).toBeGreaterThanOrEqual(nuevo.y + nuevo.height - 1)
    expect(porta.y - (nuevo.y + nuevo.height)).toBeLessThan(12)
    expect(nuevo.height).toBeGreaterThanOrEqual(44)
    for (const nombre of ['Un porta tag menos', 'Un porta tag más']) {
      const b = (await sueltos.getByRole('button', { name: nombre }).boundingBox())!
      expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44)
    }
    // (3) renglones de la vista previa y (4) la mensualidad en la tarjeta del TAG.
    await extras.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    await page.getByLabel('Número del TAG nuevo (8 dígitos)').fill('10000888')
    await sueltos.getByRole('button', { name: 'Un porta tag más' }).click()
    const talon = page.getByRole('region', { name: 'Vista previa del cobro' })
    await expect(talon).toContainText('TAG 10000001 · Mensualidad nov 2026')
    await expect(talon).toContainText('TAG 10000002 · Mensualidades sep–nov 2026 (3)')
    await expect(talon).toContainText('TAG nuevo 10000888')
    await expect(talon).toContainText('Porta tag')
    await expect(page.getByRole('group', { name: 'TAG 10000001' })).toContainText('Mensualidad $90.00')
  })

  test('reponer en móvil: los meses se conservan, no hay total sin el número nuevo y el resumen dice a qué TAG va cada cosa', async ({ page }) => {
    soloEn('movil')
    await arrancar(page)
    await entrarComo(page, 'caja.norte')
    await page.goto('/titular/maria/cobrar')
    const tarjeta = page.getByRole('group', { name: 'TAG 10000001' })
    const barra = barraDeAccion(page, 'Total y confirmar')
    await expect(barra).toContainText('$')
    await tarjeta.getByRole('button', { name: 'Reponer', exact: true }).click()
    // Los meses que llevaba la tarjeta se conservan (FX-5).
    await expect(tarjeta).toContainText('nov 2026 · Pagado hasta nov 2026')
    // Sin el número nuevo: el total se ve igual (AC-UX-8) y la ayuda dice qué falta. Confirmar sigue activo, pero no guarda: lleva el foco al campo.
    await expect(barra).toContainText('Escribe el número del TAG nuevo para confirmar')
    await expect(barra.getByRole('status')).toHaveText(/^[$]/)
    await elegirMetodo(page)
    await barra.getByRole('button', { name: 'Confirmar' }).click()
    await expect(tarjeta.getByLabel(/Número del TAG nuevo/)).toBeFocused()
    await tarjeta.getByLabel(/Número del TAG nuevo/).fill('24060085')
    const talon = page.getByRole('region', { name: 'Vista previa del cobro' })
    await expect(talon).toContainText('Reposición de TAG 10000001 → 24060085')
    await expect(talon).toContainText('TAG 10000001 · Mensualidad nov 2026')
    await expect(talon).toContainText('Al confirmar: 24060085 queda activo y 10000001 se cancela')
    await expect(barra.getByRole('button', { name: 'Confirmar' })).toBeEnabled()
    await expect(barra).not.toContainText('Escribe el número')
    // Quitar la reposición conserva los meses.
    await tarjeta.getByRole('button', { name: 'No reponer' }).click()
    await expect(tarjeta).toContainText('nov 2026 · Pagado hasta nov 2026')
  })

  test('UX-Q27: por debajo de 1024 la confirmación no imprime sola y ofrece Imprimir y Descargar PDF', async ({ page }) => {
    soloEn('movil', 'tableta')
    const api = await arrancar(page)
    await entrarComo(page, 'caja.norte')
    await page.goto('/titular/maria/cobrar')
    await elegirMetodo(page)
    await barraDeAccion(page, 'Total y confirmar').getByRole('button', { name: 'Confirmar' }).click()
    await expect(page).toHaveURL(/\/ticket\/t1$/)
    const bar = barraDeAccion(page, 'Acciones del ticket')
    await expect(bar.getByRole('button', { name: 'Siguiente' })).toBeFocused()
    await expect(bar.getByRole('button', { name: 'Imprimir' })).toBeVisible()
    await expect(page.getByText('Preparando la impresión')).toHaveCount(0)
    expect(api.peticiones.filter((p) => p.endsWith('/pdf'))).toEqual([])
    const descarga = page.waitForEvent('download')
    await bar.getByRole('button', { name: 'Descargar PDF', exact: true }).click()
    expect((await descarga).suggestedFilename()).toMatch(/^ticket-101\.pdf$/)
    // AC-33: el PDF carta se pide con ?formato=carta y se guarda como ticket-<folio>-carta.pdf.
    const carta = page.waitForEvent('download')
    const pedida = page.waitForRequest((r) => r.url().endsWith('/api/v1/tickets/t1/pdf?formato=carta'))
    await bar.getByRole('button', { name: 'Descargar PDF carta' }).click()
    expect((await carta).suggestedFilename()).toBe('ticket-101-carta.pdf')
    await pedida
  })

  test('AC-33: en 1366 la confirmación ofrece Descargar PDF carta debajo de Reimprimir', async ({ page }) => {
    soloEn('chromium')
    await arrancar(page)
    await entrarComo(page, 'caja.norte')
    await page.goto('/titular/maria/cobrar')
    await elegirMetodo(page)
    await page.getByRole('button', { name: 'Confirmar' }).click()
    await expect(page).toHaveURL(/\/ticket\/t1$/)
    const reimprimir = page.getByRole('button', { name: /Reimprimir/ })
    const botonCarta = page.getByRole('button', { name: 'Descargar PDF carta' })
    const [r, c] = [await reimprimir.boundingBox(), await botonCarta.boundingBox()]
    expect(c!.y).toBeGreaterThan(r!.y + r!.height - 1)
    const carta = page.waitForEvent('download')
    const pedida = page.waitForRequest((q) => q.url().endsWith('/api/v1/tickets/t1/pdf?formato=carta'))
    await botonCarta.click()
    expect((await carta).suggestedFilename()).toBe('ticket-101-carta.pdf')
    await pedida
  })
})

test.describe('Táctil (AC-UX-87)', () => {
  test('todo control mide 44 x 44 y los campos 16 px, en móvil y tableta', async ({ page }) => {
    soloEn('movil', 'tableta')
    await arrancar(page)
    await entrarComo(page, 'super.norte')
    await controlesTactiles(page, 'Caja')
    await page.getByRole('combobox', { name: 'Buscar' }).fill('ejemplo')
    await expect(page.getByRole('option').first()).toBeVisible()
    await controlesTactiles(page, 'Caja con resultados')
    for (const [ruta, nombre] of [['/titular/maria', 'Ficha'], ['/titular/maria/cobrar', 'Cobro'], ['/reportes/tickets', 'Reportes'], ['/solicitudes', 'Solicitudes'], ['/alta', 'Alta']] as const) {
      await page.goto(ruta)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await controlesTactiles(page, nombre)
    }
    await menu(page).click()
    await expect(cajon(page)).toBeVisible()
    await controlesTactiles(page, 'Cajón abierto')
  })

  test('AC-UX-87 y 91: en 1366 x 768 los controles siguen en 36 px y las etiquetas de tecla se ven', async ({ page }) => {
    soloEn('chromium')
    await arrancar(page)
    await entrarComo(page, 'super.norte')
    const atajos = page.getByRole('button', { name: /Atajos/ })
    expect((await atajos.boundingBox())!.height).toBe(36)
    await expect(atajos).toContainText('?')
    await expect(page.getByRole('search').getByText('Ctrl K')).toBeVisible()
    await page.goto('/titular/maria')
    // Cobrar es la excepción a los 36 px: va a la altura de Editar y del menú de la cabecera (44, PR #57; la
    // igualdad la cubre e2e/ficha-encabezado.spec.ts). Aquí se fija que a 1366 no toma los 48 de la barra táctil.
    expect((await page.getByRole('button', { name: /^Cobrar/ }).boundingBox())!.height).toBe(44)
    await expect(page.getByRole('button', { name: /^Cobrar/ })).toContainText('F2')
  })
})

test.describe('Viewport, zoom y altura (AC-UX-88)', () => {
  test('sin maximum-scale ni user-scalable=no; 200 % es tableta, 400 % es móvil, y el teléfono acostado no fija la barra', async ({ page }) => {
    soloEn('chromium')
    const api = await arrancar(page)
    await page.goto('/entrar')
    const meta = await page.locator('meta[name=viewport]').getAttribute('content')
    expect(meta).not.toMatch(/maximum-scale|user-scalable/)
    expect(meta).toMatch(/viewport-fit=cover/)
    await entrarComo(page, 'super.norte')

    await page.setViewportSize({ width: 683, height: 384 }) // 1366 al 200 %
    await page.goto('/titular/maria/cobrar')
    await expect(page.getByRole('combobox', { name: 'Buscar' })).toBeVisible() // forma de tableta: búsqueda abierta
    await sinDesborde(page, '200 %')
    await expect(barraDeAccion(page, 'Total y confirmar')).toBeInViewport()

    await page.setViewportSize({ width: 341, height: 600 }) // al 400 %
    await page.goto('/titular/maria/cobrar')
    await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toBeVisible() // forma de móvil
    await sinDesborde(page, '400 %')
    await expect(barraDeAccion(page, 'Total y confirmar')).toBeInViewport()

    await page.setViewportSize({ width: 740, height: 360 }) // teléfono acostado
    await page.goto('/titular/maria/cobrar')
    const barra = page.getByRole('banner')
    await expect(barra).toBeVisible()
    expect(await barra.evaluate((e) => getComputedStyle(e).position)).not.toBe('fixed')
    await page.evaluate(() => document.querySelectorAll('*').forEach((e) => { if (e.scrollHeight > e.clientHeight + 50 && getComputedStyle(e).overflowY === 'auto') e.scrollTop = 200 }))
    expect((await barra.boundingBox())!.y).toBeLessThan(0) // se fue con el contenido
    await page.evaluate(() => document.querySelectorAll('*').forEach((e) => { if (e.scrollHeight > e.clientHeight && getComputedStyle(e).overflowY === 'auto') e.scrollTop = e.scrollHeight }))
    await expect(barraDeAccion(page, 'Total y confirmar')).toBeInViewport()
    expect(api.persona).not.toBeNull()
  })
})

// SCRUM-72: con el celular acostado se desplaza lo que envuelve a `main` y la barra quedaba 24 px bajo el borde.
test('SCRUM-72: a 740 x 360 el total, Confirmar y Cobrar se ven completos sin desplazarse, y siguen al borde al bajar', async ({ page }) => {
  soloEn('chromium')
  await arrancar(page)
  await entrarComo(page, 'super.norte')
  await page.setViewportSize({ width: 740, height: 360 })
  const alBorde = async (barra: Locator, controles: Locator[]) => {
    for (const bajar of [false, true]) {
      if (bajar) await page.getByRole('main').evaluate((m) => m.parentElement!.scrollTo(0, 1e6))
      const caja = (await barra.boundingBox())!
      expect(Math.abs(caja.y + caja.height - 360)).toBeLessThanOrEqual(1)
      for (const c of controles) await expect(c).toBeInViewport({ ratio: 1 })
    }
  }
  await page.goto('/titular/maria/cobrar')
  const cobro = barraDeAccion(page, 'Total y confirmar')
  await expect(cobro.getByRole('status')).toContainText('$')
  if (process.env.CAPTURAS_72) await page.screenshot({ path: `${process.env.CAPTURAS_72}/cobro-740.png` })
  await alBorde(cobro, [cobro.getByRole('status'), cobro.getByRole('button', { name: 'Confirmar' })])
  await page.goto('/titular/maria')
  const cobrar = page.getByRole('button', { name: 'Cobrar' })
  await expect(cobrar).toBeVisible()
  if (process.env.CAPTURAS_72) await page.screenshot({ path: `${process.env.CAPTURAS_72}/ficha-740.png` })
  await alBorde(page.getByRole('group').filter({ has: cobrar }).last(), [cobrar])
})

test.describe('Solo escritorio (AC-UX-89)', () => {
  test('móvil: aviso sin peticiones y "Solo escritorio" en el cajón; tableta: Configuración sí e Importación con aviso', async ({ page }) => {
    soloEn('movil', 'tableta')
    const api = await arrancar(page)
    await entrarComo(page, 'admin.demo')
    // Lo que Caja pidió al entrar puede llegar tarde: no cuenta como de estas pantallas.
    await page.waitForLoadState('networkidle')
    api.peticiones.length = 0
    await page.goto('/configuracion/precios')
    if (proyecto() === 'movil') {
      await expect(page.getByRole('heading', { name: 'Esta pantalla es para escritorio' })).toBeVisible()
      await expect(page.getByRole('link', { name: 'Ir a la caja' })).toBeVisible()
      for (const ruta of ['/carga', '/configuracion/importar']) {
        await page.goto(ruta)
        await expect(page.getByRole('heading', { name: 'Esta pantalla es para escritorio' })).toBeVisible()
      }
      const pedidas = api.peticiones.filter((p) => /\/api\/v1\/(configuracion$|tarifas|ciclos|usuarios|calles|importaciones|cargas|plataforma)/.test(p))
      expect(pedidas).toEqual([])
      await menu(page).click()
      for (const seccion of ['Carga al panel', 'Configuración']) {
        await expect(cajon(page).getByRole('link', { name: seccion })).toContainText('Solo escritorio')
      }
    } else {
      await expect(page.getByRole('heading', { name: /Configuración · Precios/ })).toBeVisible()
      await page.goto('/configuracion/importar')
      await expect(page.getByRole('heading', { name: 'Esta pantalla es para escritorio' })).toBeVisible()
      await expect(page.getByRole('tab', { name: 'Precios' })).toBeVisible()
      await page.goto('/carga')
      await expect(page.getByRole('heading', { name: 'Esta pantalla es para escritorio' })).toHaveCount(0)
    }
  })

  test('escritorio: todo funciona y, si la ventana se angosta, no se pierde nada y aparece la banda', async ({ page }) => {
    soloEn('chromium')
    await arrancar(page)
    await entrarComo(page, 'admin.demo')
    await page.goto('/configuracion/importar')
    await expect(page.getByRole('heading', { name: /Configuración · Importar/ })).toBeVisible()
    await page.getByRole('heading', { name: /Configuración · Importar/ }).waitFor()
    await page.setViewportSize({ width: 360, height: 740 })
    await expect(page.getByText('Esta pantalla es para escritorio: amplía la ventana para verla completa.')).toBeVisible()
    await expect(page.getByRole('heading', { name: /Configuración · Importar/ })).toBeVisible()
    await page.setViewportSize({ width: 1366, height: 768 })
    await expect(page.getByText('Esta pantalla es para escritorio: amplía la ventana')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /Configuración · Importar/ })).toBeVisible()
  })
})

test.describe('axe (AC-UX-90)', () => {
  test('sin violaciones graves: pantallas, cajón abierto y diálogo a pantalla completa', async ({ page }) => {
    soloEn('movil', 'tableta')
    test.setTimeout(120_000)
    await arrancar(page)
    await page.goto('/entrar')
    await sinViolacionesGraves(page, 'Entrar')
    await entrarComo(page, 'super.norte')
    await sinViolacionesGraves(page, 'Caja')
    await page.getByRole('combobox', { name: 'Buscar' }).fill('ejemplo')
    await expect(page.getByRole('option').first()).toBeVisible()
    await sinViolacionesGraves(page, 'Caja con resultados')
    for (const [ruta, nombre] of [
      ['/titular/maria', 'Ficha de María'], ['/titular/rosa', 'Ficha de Rosa'], ['/unidad/u101', 'Unidad'], ['/titular/maria/cobrar', 'Cobro'],
      ['/ticket/t1', 'Confirmación'], ['/alta', 'Alta'], ['/solicitudes', 'Solicitudes'], ['/reportes/tickets', 'Reportes'],
    ] as const) {
      await page.goto(ruta)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await sinViolacionesGraves(page, nombre)
    }
    await menu(page).click()
    await expect(cajon(page)).toBeVisible()
    await sinViolacionesGraves(page, 'Cajón abierto')
    await page.keyboard.press('Escape')
    await page.goto('/titular/maria')
    await page.getByRole('button', { name: 'Editar', exact: true }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await sinViolacionesGraves(page, 'Diálogo')
  })
})

// SCRUM-33: sin solicitudes, el contador del botón llevaba un «0» invisible que no estaba en su nombre accesible.
for (const [pendientes, nombre, contador] of [[0, 'Abrir menú', ''], [1, 'Abrir menú, 1 solicitud por autorizar', '1'], [120, 'Abrir menú, 120 solicitudes por autorizar', '120']] as const) {
  test(`SCRUM-33: supervisor con ${pendientes} por autorizar: el botón del menú dice «${nombre}» y axe no lo marca`, async ({ page }) => {
    soloEn('movil')
    const api = await arrancar(page)
    api.solicitudesPendientes = pendientes
    await entrarComo(page, 'super.norte')
    await expect(menu(page)).toHaveAccessibleName(nombre)
    await expect(menu(page)).toHaveText(contador)
    await sinViolacionesGraves(page, 'Caja')
    await page.goto('/corte')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await sinViolacionesGraves(page, 'Corte')
  })
}

test.describe('Escritorio sin regresión (AC-UX-91)', () => {
  test('1024 x 768: riel fijo y cobro de dos columnas sin scroll horizontal', async ({ page }) => {
    soloEn('chromium')
    await arrancar(page)
    await page.setViewportSize({ width: 1024, height: 768 })
    await entrarComo(page, 'super.norte')
    expect(await cajon(page).evaluate((e) => e.getBoundingClientRect().width)).toBe(232)
    await expect(menu(page)).toHaveCount(0)
    await page.goto('/titular/maria/cobrar')
    const talon = page.getByRole('region', { name: 'Vista previa del cobro' })
    await expect(talon).toBeVisible()
    const t = (await talon.boundingBox())!
    expect(t.width).toBe(360)
    const primera = (await page.getByRole('group', { name: 'TAG 10000001' }).boundingBox())!
    expect(t.x).toBeGreaterThan(primera.x + primera.width - 1) // el talón queda a la derecha: dos columnas
    await expect(page.getByRole('button', { name: /^Confirmar/ })).toContainText('Enter')
    await sinDesborde(page, 'cobro 1024')
    await page.goto('/ticket/t1')
    await sinDesborde(page, 'confirmación 1024')
  })
})

// Spec 008 (review del tester a 360 px): en cobro por casa el importe de la cuota no se parte en la Confirmación y, en la ficha,
// la clave de la casa y "Ver la casa" no se cortan ni se enciman con el título.
test.describe('Cobro por casa a 360 px (spec 008)', () => {
  /** Un texto en una sola línea: un `inline` partido en dos renglones da dos rectángulos. */
  const unaLinea = (loc: Locator) => loc.evaluate((e) => e.getClientRects().length === 1)
  async function captura(page: Page, nombre: string) {
    const carpeta = process.env.CAPTURAS_008
    if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: true })
  }

  test('Confirmación: el importe de la cuota va en una línea; Ficha: la clave y "Ver la casa" completas, sin encimarse', async ({ page }) => {
    soloEn('movil')
    const api = await arrancar(page)
    api.modalidad = 'por_unidad'
    await entrarComo(page, 'caja.norte')

    await page.goto('/titular/maria/cobrar')
    const confirmar = page.getByRole('button', { name: /^Confirmar/ })
    await elegirMetodo(page)
    await expect(confirmar).toBeEnabled()
    await confirmar.click()
    await expect(page).toHaveURL(/\/ticket\//)
    // La URL cambia antes de que se desmonte el cobro, cuya tarjeta de la casa también dice
    // $600.00: buscado en toda la página, `first()` podía ser ese importe ya desmontado (0 rectángulos). Se busca en el ticket.
    // El primero es el importe del renglón de la cuota; el segundo, el total.
    const importe = page.getByRole('region', { name: /^Ticket / }).getByText('$600.00', { exact: true }).first()
    await expect(importe).toBeVisible()
    expect(await unaLinea(importe)).toBe(true)
    expect(await importe.evaluate((e) => getComputedStyle(e).whiteSpace)).toBe('nowrap')
    await captura(page, 'conf-casa-360')

    await page.goto('/titular/maria')
    const seccion = page.getByRole('region', { name: 'Cuota de la casa UNO-A-101' })
    const titulo = seccion.getByRole('heading', { name: 'Cuota de la casa UNO-A-101' })
    const enlace = seccion.getByRole('link', { name: 'Ver la casa UNO-A-101' })
    await expect(enlace).toBeVisible()
    expect(await unaLinea(titulo.getByText('UNO-A-101', { exact: true }))).toBe(true)
    expect(await enlace.evaluate((e) => e.getBoundingClientRect().height)).toBeLessThanOrEqual(48)
    const [t, l, s] = await Promise.all([titulo.boundingBox(), enlace.boundingBox(), seccion.boundingBox()])
    // El enlace baja bajo el título o queda a su lado sin tocarlo, y no se sale de la tarjeta.
    expect(l!.y >= t!.y + t!.height - 1 || l!.x >= t!.x + t!.width).toBe(true)
    expect(l!.x + l!.width).toBeLessThanOrEqual(s!.x + s!.width)
    await seccion.scrollIntoViewIfNeeded()
    await captura(page, 'ficha-casa-360')
  })
})

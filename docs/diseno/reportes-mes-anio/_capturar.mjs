// Capturas de SCRUM-45 T1 (Mes y Año), con `_servir.mjs` corriendo:
//   npx rolldown docs/diseno/reportes-mes-anio/_capturar.mjs --platform node --external @playwright/test --external @axe-core/playwright --file <archivo>.mjs && node <archivo>.mjs [filtro]
// `-completa` es la pantalla entera: crece la ventana al alto de `main`. Axe sin label-content-name-mismatch, como en reportes-secciones.
import AxeBuilder from '@axe-core/playwright'
import { chromium } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from '../../../e2e/api-falsa.ts'
import { comprobar, PERIODOS } from './_datos.ts'

const AQUI = 'docs/diseno/reportes-mes-anio'
// Los tres de la entrega, los bordes (1179; 1024 y 1023), iPad vertical y el celular más angosto.
const TAMANOS = [[1366, 768], [1180, 820], [390, 844], [1179, 820], [1024, 768], [1023, 768], [820, 1180], [360, 740]]
const HOY = { A: '2026-12-14', B: '2028-01-12', C: '2026-10-03' }
// caso: [escenario, dirección, qué hacer antes de capturar, ¿pantalla entera?]
const CASOS = {
  '01-mes-en-curso': ['A', '/reportes/mes', null, true],
  '02-mes-terminado': ['B', '/reportes/mes?mes=2027-10', null, true],
  '03-anio-en-curso': ['A', '/reportes/anio', null, true],
  '04-anio-terminado': ['B', '/reportes/anio?anio=2027', null, true],
  '05-elegir-mes': ['A', '/reportes/mes', (p) => p.getByRole('button', { name: /elegir mes/ }).click()],
  '06-elegir-anio': ['B', '/reportes/anio?anio=2027', (p) => p.getByRole('button', { name: /elegir año/ }).click()],
  '07-mes-sin-dias-cerrados': ['C', '/reportes/mes', null, true],
  '08-sin-datos': ['A', '/reportes/mes?mes=2026-09'],
  '09-cargando': ['A', '/reportes/mes?mes=2026-11', 'cargando'],
  '10-error': ['A', '/reportes/mes?mes=2026-11', 'error'],
  '11-mes-futuro': ['A', '/reportes/mes?mes=2027-01'],
}
const filtro = new RegExp(process.argv[2] ?? '')
const falla = (...x) => { console.log('FALLO', ...x); process.exitCode = 1 }
console.log('Cuadres:', JSON.stringify(comprobar(), null, 1))
const navegador = await chromium.launch()

async function abrir(esc, width, height, accion, usuario = 'super.norte') {
  const movil = width < 600
  const ctx = await navegador.newContext({ baseURL: 'http://localhost:5254', viewport: { width, height }, deviceScaleFactor: movil ? 2 : 1, isMobile: movil, hasTouch: width !== 1366, locale: 'es-MX', timezoneId: 'America/Monterrey', reducedMotion: 'reduce' })
  await ctx.addInitScript((m) => { window.MAQUETA = m }, { conMesYAnio: true, datosDesde: '2026-10-01' })
  const page = await ctx.newPage()
  page.setDefaultTimeout(120_000)
  page.setDefaultNavigationTimeout(120_000)
  const api = new ApiFalsa()
  api.hoyPrivada = HOY[esc]
  api.solicitudesPendientes = 0
  await api.instalar(page)
  const pedidas = []
  await page.route(/\/api\/v1\/reportes\/(mes|anio)(\?|$)/, async (ruta) => {
    const u = new URL(ruta.request().url())
    const tipo = u.pathname.split('/').at(-1)
    const p = u.searchParams.get(tipo)
    pedidas.push(`${tipo}/${p}`)
    const json = (status, cuerpo) => ruta.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) })
    if (accion === 'cargando') return
    if (accion === 'error') return json(500, { codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' })
    if (p > HOY[esc]) return json(422, { codigo: 'FECHA_FUTURA', mensaje: 'No se puede consultar un periodo futuro.' })
    const d = PERIODOS[`${esc}/${tipo}/${p}`]
    return d ? json(200, d) : json(500, { codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' })
  })
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await page.waitForURL('/')
  return { ctx, page, pedidas }
}

for (const [caso, [esc, va, accion, entera]] of Object.entries(CASOS)) {
  for (const [width, height] of TAMANOS) {
    const nombre = `${caso}-${width}`
    if (!filtro.test(nombre)) continue
    const { ctx, page } = await abrir(esc, width, height, accion)
    page.on('pageerror', (e) => falla(nombre, String(e).slice(0, 300)))
    try {
      await page.goto(va)
      await page.locator('main').getByRole('heading', { level: 1 }).waitFor()
      if (accion === 'cargando') await page.getByRole('status', { name: 'Cargando' }).waitFor()
      else await page.waitForLoadState('networkidle')
      if (typeof accion === 'function') await accion(page)
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(400)
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'))
      const r = await page.evaluate(() => {
        const q = (s) => [...document.querySelectorAll(s)]
        const main = document.querySelector('main')
        const controles = q('main button, main a, [role=dialog] button, [role=menuitem]').filter((x) => x.getBoundingClientRect().width > 1 && !x.closest('[role=tablist]'))
        return {
          filas: q('main table[aria-labelledby=filas] tbody tr, main ul[aria-labelledby=filas] li').length,
          desborde: [document.documentElement, main].map((e) => e.scrollWidth - e.clientWidth),
          // Paneles cuyo contenido se sale de su margen interior.
          sobran: q('main section').filter((s) => [...s.querySelectorAll('table, ul, svg, dl, a > span')].some((x) => x.getBoundingClientRect().right > s.getBoundingClientRect().right - 12)).map((s) => s.getAttribute('aria-label')),
          chicos: controles.filter((x) => x.getBoundingClientRect().height < 43.5).map((x) => x.textContent),
          banco: /banco/i.test(main.textContent),
          resumenHasta: Math.round(document.querySelector('main section')?.getBoundingClientRect().bottom ?? 0),
        }
      })
      console.log(nombre, JSON.stringify(r))
      if (r.desborde.some((d) => d > 0) || r.sobran.length || r.chicos.length || r.banco) falla(nombre, 'no es lo esperado')
      const graves = (await new AxeBuilder({ page }).disableRules(['label-content-name-mismatch']).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)
      if (graves.length) falla(nombre, 'axe', graves.join(' | '))
      if (![1366, 1180, 390].includes(width)) { await ctx.close(); continue }
      await page.screenshot({ path: `${AQUI}/${nombre}.png` })
      if (entera) {
        const alto = await page.evaluate(() => { const m = document.querySelector('main'); return innerHeight - m.clientHeight + m.scrollHeight })
        await page.setViewportSize({ width, height: Math.ceil(alto) })
        await page.waitForTimeout(200)
        await page.screenshot({ path: `${AQUI}/${nombre}-completa.png` })
      }
    } catch (e) { falla(nombre, String(e).slice(0, 500)) }
    await ctx.close()
  }
}

if (filtro.test('x-recorrido')) {
  const espera = (si, que) => (si ? console.log('bien:', que) : falla(que))
  for (const width of [1366, 390]) {
    const { ctx, page, pedidas } = await abrir('A', width, 844, null)
    await page.goto('/reportes/anio')
    if (width === 1366) await page.getByRole('row', { name: /Diciembre/ }).getByRole('cell').nth(2).click() // en cualquier celda
    else await page.getByRole('link', { name: /^dic/ }).click()
    await page.waitForURL('**/reportes/mes?mes=2026-12')
    espera(true, `${width}: tocar un mes abre Mes`)
    const siguiente = page.getByRole('button', { name: /^Mes siguiente/ })
    await siguiente.click({ force: true })
    espera(new URL(page.url()).search === '?mes=2026-12' && (await siguiente.getAttribute('aria-disabled')) === 'true', `${width}: no hay mes futuro`)
    const anterior = page.getByRole('button', { name: /^Mes anterior/ })
    await anterior.click()
    await anterior.click()
    await anterior.click({ force: true })
    espera(new URL(page.url()).search === '?mes=2026-10', `${width}: dos toques seguidos llegan a oct y no pasan de datosDesde`)
    await page.goto('/reportes/mes?mes=2026-12')
    await page.getByRole('link', { name: /^lun 14/ }).click()
    await page.waitForURL('**/reportes/dia?fecha=2026-12-14')
    await page.goBack()
    await page.waitForURL('**/reportes/mes?mes=2026-12')
    espera(true, `${width}: tocar un día abre Día y Atrás regresa al mes`)
    {
      await page.locator('[aria-labelledby=filas]').waitFor()
      await page.setViewportSize({ width, height: 500 })
      const y = await page.evaluate(() => { const m = document.querySelector('main'); m.scrollTop = m.scrollHeight - m.clientHeight - 100; return (document.querySelector('table[aria-labelledby=filas] thead') ?? document.querySelector('ul[aria-labelledby=filas]').previousElementSibling).getBoundingClientRect().top - m.getBoundingClientRect().top })
      espera(Math.abs(y) < 1, `${width}: encabezado de los renglones fijo al desplazarse (${Math.round(y)} px del borde)`)
    }
    console.log(pedidas.join(' '))
    await ctx.close()
  }
  const { ctx, page, pedidas } = await abrir('A', 1366, 768, null, 'caja.norte')
  await page.goto('/reportes/mes')
  await page.getByText('Reporte del mes es del supervisor y el administrador').waitFor()
  espera(pedidas.length === 0 && (await page.getByRole('tab').count()) === 0, 'cajero: sin permiso, sin pestañas y sin llamar a la API')
  await ctx.close()
}
await navegador.close()

// Capturas de la SPEC 049, con `_servir.mjs` corriendo:
//   npx rolldown docs/diseno/049/_capturar.mjs --platform node --external @playwright/test --file <archivo>.mjs && node <archivo>.mjs [filtro]
// Personas inventadas; los números y conteos son de ejemplo.
import { chromium } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from '../../../e2e/api-falsa.ts'

const HOY = '2026-12-28T18:00:00.000Z'
const totales = (enUso, libres) => ({ todos: enUso + libres, libres, enUso, noDevueltos: 0, bloqueados: 0 })
const usado = (numero, nombre) => ({ numero, estado: 'en_uso', motivoBloqueo: null, persona: { titularId: 'x', nombre }, desde: '2026-12-22T18:00:00.000Z' })
const libre = (numero) => ({ numero, estado: 'libre', motivoBloqueo: null, persona: null, desde: HOY, generado: true })
const ANTES = [usado('10000158', 'María Ejemplo'), usado('10000160', 'José Muestra'), usado('10000163', 'Laura Prueba'), usado('10000164', 'Pedro Ficticio'), usado('10000170', 'Ana Demo')]
const DESPUES = [ANTES[0], libre('10000159'), ANTES[1], libre('10000161'), libre('10000162'), ANTES[2], ANTES[3], libre('10000165')]
const BASE = { privada: 'Demo Norte', hay: 6364, faltan: 4705, siguiente: '18000965' }
const LLENO = { totales: totales(6364, 0), items: ANTES }
const HECHO = { totales: totales(6364, 6705), items: DESPUES }
const bloque = { id: 'base', base: true, primero: '10000159', ultimo: '18002964', agregados: 6705, en: HOY, por: { id: 'u9', nombre: 'admin.demo' }, quitados: 0, deshechoEn: null, porQuitar: 6693, seQuedan: 12 }
const abrir = (page) => page.getByRole('button', { name: 'Crear inventario base' }).click()
const CASOS = {
  '01-boton': [BASE, LLENO],
  '02-vista-previa': [BASE, LLENO, abrir],
  '03-sin-tags': [{ ...BASE, hay: 0, faltan: 0, siguiente: '' }, { totales: totales(0, 0), items: [] }, abrir],
  '04-sin-huecos': [{ ...BASE, faltan: 0 }, LLENO, abrir],
  '05-ya-creado': [{ ...BASE, hay: 13069, faltan: 0, yaEstan: 2000 }, HECHO, abrir],
  '06-resultado': [{ ...BASE, resultado: { rellenados: 4705, generados: 2000, desde: '18000965', hasta: '18002964' } }, HECHO],
  '07-deshacer': [BASE, HECHO, (page) => page.getByRole('button', { name: /^Deshacer/ }).click(), '/inventario/agregar'],
  '08-tag-generado': [BASE, HECHO, null, '/inventario/10000159'],
}
const filtro = new RegExp(process.argv[2] ?? '')
const navegador = await chromium.launch()
for (const [caso, [maqueta, lista, hacer, ruta = '/inventario']] of Object.entries(CASOS)) {
  for (const [width, height] of [[1366, 768], [360, 740]]) {
    const nombre = `${caso}-${width}`
    if (!filtro.test(nombre)) continue
    const movil = width === 360
    const ctx = await navegador.newContext({ baseURL: 'http://localhost:5196', viewport: { width, height }, deviceScaleFactor: movil ? 2 : 1, isMobile: movil, hasTouch: movil, locale: 'es-MX', timezoneId: 'America/Monterrey', reducedMotion: 'reduce' })
    await ctx.addInitScript((m) => { window.MAQUETA = m }, maqueta)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => { console.log('ERROR', nombre, String(e).slice(0, 300)); process.exitCode = 1 })
    try {
      const api = new ApiFalsa()
      api.solicitudesPendientes = 0
      await api.instalar(page)
      const json = (r, x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) })
      await page.route(/\/api\/v1\/inventario\/tags(\?|$)/, (r) => json(r, { ...lista, cantidad: lista.totales.todos, pagina: 1, tamano: 50 }))
      await page.route(/\/api\/v1\/inventario\/tags\/\d+$/, (r) => json(r, { ...libre('10000159'), cambio: null, acciones: ['bloquear'], asignaciones: [] }))
      await page.route(/\/api\/v1\/inventario\/bloques$/, (r) => json(r, { items: [bloque], siguienteNumero: null }))
      await page.goto('/entrar')
      await page.getByLabel('Usuario').fill('admin.demo')
      await page.getByLabel('Contraseña').fill(CONTRASENA)
      await page.getByRole('button', { name: /^Entrar/ }).click()
      await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
      await page.waitForURL('/')
      await page.goto(ruta)
      await page.locator('main h1').waitFor()
      await page.waitForTimeout(600)
      if (hacer) { await hacer(page); await page.getByRole('dialog').waitFor(); await page.evaluate(() => document.activeElement?.blur()); await page.waitForTimeout(600) }
      const r = await page.evaluate(() => {
        const d = document.querySelector('[role=dialog]')
        return {
          desborde: [document.documentElement, document.querySelector('main')].map((e) => e.scrollWidth - e.clientWidth), alto: document.documentElement.scrollHeight,
          dialogo: d && [d.scrollWidth - d.clientWidth, d.querySelector('.MuiDialogContent-root').scrollHeight - d.querySelector('.MuiDialogContent-root').clientHeight],
          chicos: innerWidth > 600 ? [] : [...document.querySelectorAll(d ? '[role=dialog] button' : 'main button, main a')].filter((b) => b.getBoundingClientRect().height < 43.5).map((b) => b.textContent),
        }
      })
      console.log(nombre, JSON.stringify(r))
      // En el celular, el diálogo que no cabe se toma completo.
      const crece = r.dialogo ? r.dialogo[1] : Math.max(0, await page.evaluate(() => Math.max(document.documentElement.scrollHeight - innerHeight, document.querySelector('main').scrollHeight - document.querySelector('main').clientHeight)))
      if (crece > 0) { await page.setViewportSize({ width, height: height + crece + (r.dialogo ? 40 : 0) }); await page.waitForTimeout(200) }
      await page.screenshot({ path: `docs/diseno/049/${nombre}.png` })
    } catch (e) { console.log('FALLO', nombre, String(e).slice(0, 500)); process.exitCode = 1 }
    await ctx.close()
  }
}
await navegador.close()

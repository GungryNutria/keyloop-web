// Capturas de SCRUM-46 T1 (secciones de Reportes), con `_servir.mjs` corriendo:
//   npx rolldown docs/diseno/reportes-secciones/_capturar.mjs --platform node --external @playwright/test --external @axe-core/playwright --file <archivo>.mjs && node <archivo>.mjs [filtro]
// Axe sin label-content-name-mismatch: hoy ya falla en «Abrir menú» (celular) y en «Abrir ficha ›», ajenos a este cambio.
// Personas y cifras inventadas (Demo Norte, escenario F1 de e2e). Hoy ficticio: lun 14 dic 2026.
import AxeBuilder from '@axe-core/playwright'
import { chromium } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from '../../../e2e/api-falsa.ts'

const HOY = '2026-12-14'
const TAMANOS = [[1366, 768], [1180, 820], [390, 844]]
const SA = 'Día|Proyección|Tickets|Titulares sin teléfono'
const CIERRE = {
  id: 'cie-14', fecha: HOY, saldoInicial: { centavos: 421530, origen: 'arrastre', desdeCierre: '2026-12-13', diasSinCerrar: [] },
  efectivoCobradoCentavos: 685000, gastosEfectivoCentavos: 232550, ticketsEfectivo: 9, gastosRegistrados: 3, gastosCancelados: 0,
  contadoCentavos: 873980, retiroBancoCentavos: 600000, ajusteSaldoCentavos: 0, observaciones: null,
  cerradoPor: { id: 'u2', nombre: 'super.norte' }, cerradoEn: '2026-12-15T03:03:00.000Z', ajuste: null,
}
const gasto = (folio, montoCentavos, concepto, hora, usuario) => ({ id: `g${folio}`, folio, montoCentavos, concepto, autorizo: null, estado: 'registrado', registradoPor: { id: usuario === 'caja.norte' ? 'u1' : 'u2', nombre: usuario }, creadoEn: `${HOY}T${hora}:00.000Z`, cancelacion: null, dia: HOY })
const GASTOS = [gasto(14, 18000, 'Garrafones de agua', '15:12', 'caja.norte'), gasto(15, 64550, 'Material de limpieza', '18:05', 'caja.norte'), gasto(16, 150000, 'Pago de jardinería (quincena)', '23:40', 'super.norte')]
// caso: [usuario, a dónde va, dirección en la que termina, pestañas, elegida, MAQUETA]
const CASOS = {
  '01-dia-supervisor': ['super.norte', '/reportes', '/reportes/dia', SA, 'Día'],
  '02-dia-con-mes-y-anio': ['super.norte', '/reportes', '/reportes/dia', 'Día|Mes|Año|Proyección|Tickets|Titulares sin teléfono', 'Día', { conMesYAnio: true }],
  '03-proyeccion-supervisor': ['super.norte', '/reportes/proyeccion', '/reportes/proyeccion', SA, 'Proyección'],
  '04-tickets-administrador': ['admin.demo', '/reportes/tickets', '/reportes/tickets', SA, 'Tickets'],
  '05-sin-telefono-supervisor': ['super.norte', '/reportes/sin-telefono', '/reportes/sin-telefono', SA, 'Titulares sin teléfono'],
  '06-tickets-cajero': ['caja.norte', '/reportes', '/reportes/tickets', '', ''],
  '07-enlace-viejo-cajero': ['caja.norte', '/corte/reporte?fecha=2026-12-13', '/reportes/dia?fecha=2026-12-13', '', ''],
  '08-corte-cerrado-supervisor': ['super.norte', '/corte', '/corte', '', ''],
  // Solo comprobación, sin captura.
  'x-enlace-viejo-supervisor': ['super.norte', '/corte/reporte?fecha=2026-12-13', '/reportes/dia?fecha=2026-12-13', SA, 'Día'],
  'x-inicio-administrador': ['admin.demo', '/reportes', '/reportes/dia', SA, 'Día'],
}
const filtro = new RegExp(process.argv[2] ?? '')
const navegador = await chromium.launch()
const falla = (...x) => { console.log('FALLO', ...x); process.exitCode = 1 }
for (const [caso, [usuario, va, termina, pestanas, elegida, maqueta]] of Object.entries(CASOS)) {
  for (const [width, height] of TAMANOS) {
    const nombre = `${caso}-${width}`
    if (!filtro.test(nombre) || (caso.startsWith('x-') && width !== 1366)) continue
    const movil = width === 390
    const ctx = await navegador.newContext({ baseURL: 'http://localhost:5197', viewport: { width, height }, deviceScaleFactor: movil ? 2 : 1, isMobile: movil, hasTouch: width !== 1366, locale: 'es-MX', timezoneId: 'America/Monterrey', reducedMotion: 'reduce' })
    await ctx.addInitScript((m) => { window.MAQUETA = m }, maqueta ?? {})
    const page = await ctx.newPage()
    page.on('pageerror', (e) => falla(nombre, String(e).slice(0, 300)))
    try {
      const api = new ApiFalsa()
      api.hoyPrivada = HOY
      api.solicitudesPendientes = 0
      api.sinTelefono = [
        { id: 'ana', nombre: 'Ana Prueba', tipo: 'residente', unidad: { id: 'u101', clave: 'UNO-A-101' } },
        { id: 'jose', nombre: 'José Muestra', tipo: 'residente', unidad: { id: 'u204', clave: 'UNO-A-204' } },
      ]
      if (caso.startsWith('08')) { api.cierres = [structuredClone(CIERRE)]; api.gastos = structuredClone(GASTOS) }
      await api.instalar(page)
      await page.goto('/entrar')
      await page.getByLabel('Usuario').fill(usuario)
      await page.getByLabel('Contraseña').fill(CONTRASENA)
      await page.getByRole('button', { name: /^Entrar/ }).click()
      if (usuario === 'admin.demo') await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
      await page.waitForURL('/')
      await page.goto(va)
      await page.locator('main').getByRole('heading').first().waitFor()
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(700)
      const r = await page.evaluate(() => {
        const t = [...document.querySelectorAll('main [role=tab]')]
        return {
          url: location.pathname + location.search,
          pestanas: t.map((x) => x.textContent).join('|'),
          elegida: t.find((x) => x.getAttribute('aria-selected') === 'true')?.textContent ?? '',
          enteras: t.filter((x) => x.getBoundingClientRect().left >= 0 && x.getBoundingClientRect().right <= innerWidth).length,
          alto: t[0]?.getBoundingClientRect().height, barra: t[0]?.closest('.MuiTabs-root').getBoundingClientRect().height,
          h1: document.querySelector('main h1, main h2')?.textContent,
          verReporte: [...document.querySelectorAll('main a')].filter((x) => /reporte/i.test(x.textContent)).length,
          desborde: [document.documentElement, document.querySelector('main')].map((e) => e.scrollWidth - e.clientWidth),
        }
      })
      console.log(nombre, JSON.stringify(r))
      if (r.url !== termina || r.pestanas !== pestanas || r.elegida !== elegida || r.verReporte || r.desborde.some((d) => d > 0)) falla(nombre, 'no es lo esperado')
      if (r.barra < r.alto) falla(nombre, 'la barra recorta las pestañas')
      const graves = (await new AxeBuilder({ page }).disableRules(['label-content-name-mismatch']).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)
      if (graves.length) falla(nombre, 'axe', graves.join(' | '))
      if (!caso.startsWith('x-')) await page.screenshot({ path: `docs/diseno/reportes-secciones/${nombre}.png` })
    } catch (e) { falla(nombre, String(e).slice(0, 500)) }
    await ctx.close()
  }
}
await navegador.close()

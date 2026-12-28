// Capturas de la SPEC 048. Con `_servir.mjs` corriendo:
//   npx rolldown docs/diseno/048/_capturar.mjs --platform node --external @playwright/test --external @axe-core/playwright --file <archivo>.mjs && node <archivo>.mjs [filtro]
// Personas, TAGs, placas y tickets inventados.
import { chromium } from '@playwright/test'
import { fichaDeMaria, fichaDeSofia } from '../../../e2e/api-falsa.ts'
import { doc, entrar } from '../../../e2e/documentos-falsos.ts'

const AUTOS = ['Versa gris', 'Aveo rojo', 'Jetta blanco', 'March azul', 'Rio negro', 'Vento plata', 'Mazda 3 rojo', 'Tsuru blanco']
const autos = (n) => AUTOS.slice(0, n).map((marcaModelo, i) => ({ id: `vm${i + 1}`, marcaModelo, placas: `ABC-${120 + i}`, marbete: null }))
const tickets = (n) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, folio: 140 - i * 7, estado: i === 2 ? 'anulado' : 'vigente', totalCentavos: 30000 + i * 2500, creadoEn: `2026-${String(12 - i).padStart(2, '0')}-05T16:00:00.000Z` }))
const CATALOGO = { regimenes: [{ clave: '612', nombre: 'Personas físicas con actividad empresarial', fisica: true, moral: false }], usos: [{ clave: 'G03', nombre: 'Gastos en general', regimenes: ['612'] }] }
const maria = (api, nTags, nAutos, nTickets) => {
  const f = fichaDeMaria()
  const v = autos(nAutos)
  const tags = Array.from({ length: nTags }, (_, i) => ({ ...f.tags[i === 1 ? 1 : 0], ...(i > 1 ? { estadoCobranza: 'OK', suspension: null, mesesAtraso: 0, pagadoHasta: '2026-12' } : {}), id: `tm${i + 1}`, numero: String(10000001 + i), vehiculo: { id: v[i].id, descripcion: v[i].marcaModelo, placas: v[i].placas } }))
  api.titulares.set('maria', { ...f, celular: '5555550100', tags, vehiculos: v, ultimosTickets: tickets(nTickets) })
}
const firma = (clase, x) => ({ id: `f-${clase}`, documentoId: `df-${clase}`, clase, titulo: clase === 'reglamento' ? 'Reglamento de residentes' : 'Aviso de privacidad', tipoPersona: 'residente', version: '2026-12-27', firmadoEn: '2026-12-05T17:30:00.000Z', medio: 'pantalla', alCorriente: true, atendio: { id: 'u1', nombre: 'caja.norte' }, ...x })
const CASOS = {
  '01-ficha': ['maria', (d, api) => { maria(api, 2, 2, 3); api.catalogoFiscal = CATALOGO; d.conFirmas = true; d.documentos = [doc('ine')] }],
  '02-muchos-tags-vehiculos-y-tickets': ['maria', (d, api) => { maria(api, 5, 8, 5); api.catalogoFiscal = CATALOGO; d.conFirmas = true; d.documentos = [doc('ine')] }],
  '03-cobro-por-casa': ['maria', (d, api) => { maria(api, 2, 2, 3); api.modalidad = 'por_unidad'; api.catalogoFiscal = CATALOGO; d.conFirmas = true; d.documentos = [doc('ine')] }],
  '04-tipo-sin-documentos': ['sofia', (d, api) => { api.titulares.set('sofia', { ...fichaDeSofia(), ultimosTickets: tickets(3) }) }],
  '06-documentos-completos': ['maria', (d, api) => { maria(api, 2, 2, 3); api.titulares.get('maria').tenencia = 'inquilino'; api.catalogoFiscal = CATALOGO; d.conFirmas = true; d.documentos = ['ine', 'comprobante_domicilio', 'contrato_arrendamiento'].map((c) => doc(c)); d.firmas = [firma('aviso_privacidad'), firma('reglamento', { medio: 'papel' })] }, 'admin.demo'],
  '05-funciones-apagadas': ['maria', (d, api) => { maria(api, 2, 2, 3); d.habilitado = false }],
}
const MEDIDAS = [[1920, 950], [1366, 768], [1180, 820, true], [360, 740, true]]
const filtro = new RegExp(process.argv[2] ?? '')
const navegador = await chromium.launch()
for (const [caso, [id, preparar, usuario = 'super.norte']] of Object.entries(CASOS)) {
  for (const [width, height, dedo] of MEDIDAS) {
    const nombre = `${caso}-${width}`
    if (!filtro.test(nombre)) continue
    const ctx = await navegador.newContext({ baseURL: 'http://localhost:5196', viewport: { width, height }, deviceScaleFactor: width === 360 ? 2 : 1, isMobile: !!dedo, hasTouch: !!dedo, locale: 'es-MX', timezoneId: 'America/Monterrey', reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    page.on('pageerror', (e) => console.log('ERROR', nombre, String(e).slice(0, 200)))
    try {
      await entrar(page, usuario, `/titular/${id}`, preparar)
      await page.locator('#sec-tickets').waitFor()
      await page.waitForTimeout(700)
      const r = await page.evaluate(() => {
        const m = document.querySelector('main')
        const caja = (x) => { const b = x.getBoundingClientRect(); return `${Math.round(b.left)},${Math.round(b.top)}-${Math.round(b.right)},${Math.round(b.bottom)}` }
        const cortos = [...m.querySelectorAll('section td, section dd, section li span')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').length
        return { desborde: [document.documentElement, m].map((e) => e.scrollWidth - e.clientWidth), alto: m.scrollHeight - m.clientHeight, cortos, cajas: [...m.querySelectorAll('section[aria-labelledby]')].map((s) => `${s.querySelector('h2')?.textContent} ${caja(s)}`) }
      })
      console.log(nombre, JSON.stringify(r))
      if (width !== 1920) await page.setViewportSize({ width, height: Math.min(4000, Math.max(height, height + await page.evaluate(() => Math.max(document.querySelector('main').scrollHeight - document.querySelector('main').clientHeight, document.documentElement.scrollHeight - innerHeight)))) })
      await page.waitForTimeout(200)
      await page.screenshot({ path: `docs/diseno/048/${nombre}.png` })
    } catch (e) { console.log('FALLO', nombre, String(e).slice(0, 500)); process.exitCode = 1 }
    await ctx.close()
  }
}
await navegador.close()

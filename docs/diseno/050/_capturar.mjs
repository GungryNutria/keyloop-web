// Capturas de la SPEC 050 (F1, paso 4 «Documentos»), con `_servir.mjs` corriendo:
//   npx rolldown docs/diseno/050/_capturar.mjs --platform node --external @playwright/test --file <archivo>.mjs && node <archivo>.mjs [filtro]
// Personas inventadas (Demo Norte). Hoy ficticio: 29 dic 2026.
import { chromium } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from '../../../e2e/api-falsa.ts'
import { doc, DocumentosFalsos } from '../../../e2e/documentos-falsos.ts'

const D = (x = {}) => ({ nombre: 'María Ejemplo', celular: '5555550100', correo: '', tenencia: 'propietario', razonSocial: '', puesto: '', escuela: '', alumno: '', nivel: '', dependenciaMotivo: '', ...x })
const BORRADOR = (x = {}) => ({ tipo: 'residente', d: D(x.d), unidad: { id: 'u102', clave: 'UNO-A-102' }, vehiculos: [{ marcaModelo: 'Nissan Versa', placas: 'ABC-123-D' }], tags: [{ numero: '10000881', vehiculo: '0' }], fiscales: null, ...x, ...(x.d ? { d: D(x.d) } : {}) })
const INE = { clase: 'ine', estado: 'listo', paginas: 2, hora: '29 dic 2026, 11:28' }
const COMP = { clase: 'comprobante_domicilio', estado: 'listo', paginas: null, hora: '29 dic 2026, 11:29' }
const CONTRATO = { clase: 'contrato_arrendamiento', estado: 'listo', paginas: 4, hora: '29 dic 2026, 11:31' }
const falta = (x) => ({ ...x, estado: 'falta' })
const como = (x, estado) => ({ ...x, estado })
const docs = (...filas) => ({ filas, adicionales: { items: [] } })
const ad = (items, nuevo) => ({ filas: [INE, COMP], adicionales: { items, ...(nuevo ? { nuevo } : {}) } })
const CARTA = { desc: 'Carta poder', paginas: 3, hora: '29 dic 2026, 11:35' }
const ACTA = { desc: 'Acta constitutiva', paginas: null, hora: '29 dic 2026, 11:37' }
const CINCO = [CARTA, ACTA, { desc: 'Identificación del apoderado', paginas: 2, hora: '29 dic 2026, 11:38' }, { desc: 'Poder notarial', paginas: null, hora: '29 dic 2026, 11:40' }, { desc: 'Credencial de la empresa', paginas: 1, hora: '29 dic 2026, 11:41' }]
const PROV = { tipo: 'proveedor', unidad: null, d: { nombre: 'Transportes Demo', tenencia: '' } }
const INQ = { d: { tenencia: 'inquilino' } }
const reemplazar = (page) => page.getByRole('button', { name: 'Reemplazar el comprobante' }).click()

const TRES = [[1366, 768], [1180, 820], [360, 740]]
const DOS = [[1366, 768], [360, 740]]
// [paso, borrador, docs, hacer, rechazo]
const CASOS = {
  '01-vacio': [TRES, 4, BORRADOR(), docs(falta(INE), falta(COMP))],
  '02-subiendo': [TRES, 4, BORRADOR(), docs(como(INE, 'subiendo'), falta(COMP))],
  '03-uno-subido': [TRES, 4, BORRADOR(), docs(INE, falta(COMP))],
  '04-completo': [TRES, 4, BORRADOR(), docs(INE, COMP)],
  '05-reemplazar': [TRES, 4, BORRADOR(), docs(INE, COMP), reemplazar],
  '06-error-y-reintento': [TRES, 4, BORRADOR(), docs(INE, como(COMP, 'error'))],
  '07-almacen-caido': [TRES, 4, BORRADOR(), { ...docs(INE, falta(COMP)), caido: true }],
  '08-subidas-ocupadas': [TRES, 4, BORRADOR(), docs(INE, como(COMP, 'ocupado'))],
  '09-ahora-inquilino': [TRES, 4, BORRADOR(INQ), docs(INE, COMP, falta(CONTRATO))],
  '10-ahora-propietario': [TRES, 4, BORRADOR(), docs(INE, COMP, como(CONTRATO, 'sobra'))],
  '11-resumen-al-volver-del-cobro': [TRES, 5, BORRADOR(), docs(INE, COMP)],
  '12-pasos-proveedor': [TRES, 3, BORRADOR({ tipo: 'proveedor', unidad: null, d: { nombre: 'Transportes Demo', tenencia: '' } }), docs()],
  '13-cobro-falta-documento': [TRES, null, BORRADOR(), docs(INE, COMP), 'cobro'],
  '14-vencido': [TRES, 4, BORRADOR(), docs(como(INE, 'vencido'), COMP)],
  '15-sin-tag-falta-documento': [DOS, 5, BORRADOR({ tags: [] }), docs(INE, COMP), null, ['ine']],
  '16-adicional-con-descripcion': [TRES, 4, BORRADOR(), ad([], { desc: 'Carta poder' })],
  '17-adicional-sin-descripcion': [DOS, 4, BORRADOR(), ad([], { error: true })],
  '18-adicional-subiendo': [TRES, 4, BORRADOR(), ad([], { desc: 'Carta poder', subiendo: true })],
  '19-adicional-reemplazar-quitar': [TRES, 4, BORRADOR(), ad([CARTA, ACTA]), (page) => page.getByRole('button', { name: 'Reemplazar Carta poder' }).click()],
  '20-adicionales-tope': [TRES, 4, BORRADOR(), ad(CINCO)],
  '21-proveedor-paso4': [TRES, 4, BORRADOR(PROV), { filas: [], adicionales: { items: [] } }],
  '22-proveedor-paso4-con-adicional': [DOS, 4, BORRADOR(PROV), { filas: [], adicionales: { items: [CARTA] } }],
  '23-ficha-adicionales': [TRES, null, BORRADOR(), ad([CARTA, ACTA]), 'ficha'],
}
const filtro = new RegExp(process.argv[2] ?? '')
const navegador = await chromium.launch()
const json = (r, estado, x) => r.fulfill({ status: estado, contentType: 'application/json', body: JSON.stringify(x) })
for (const [caso, [tamanos, paso, borrador, documentos, hacer, rechazo]] of Object.entries(CASOS)) {
  for (const [width, height] of tamanos) {
    const nombre = `${caso}-${width === 1180 ? 'ipad' : width}`
    if (!filtro.test(nombre)) continue
    const movil = width === 360
    const ctx = await navegador.newContext({ baseURL: 'http://localhost:5195', viewport: { width, height }, deviceScaleFactor: movil ? 2 : 1, isMobile: movil, hasTouch: width !== 1366, locale: 'es-MX', timezoneId: 'America/Monterrey', reducedMotion: 'reduce' })
    await ctx.addInitScript((m) => { window.MAQUETA = m }, { paso, borrador, docs: documentos, rechazo })
    const page = await ctx.newPage()
    page.on('pageerror', (e) => { console.log('ERROR', nombre, String(e).slice(0, 300)); process.exitCode = 1 })
    try {
      const api = new ApiFalsa()
      api.solicitudesPendientes = 0
      const papeles = new DocumentosFalsos(api)
      papeles.documentos = [doc('ine', { subidoEn: '2026-12-29T17:28:00.000Z' }), doc('comprobante_domicilio', { origen: 'pdf', paginas: null, subidoEn: '2026-12-29T17:29:00.000Z' })]
      await api.instalar(page)
      await papeles.instalar(page)
      await page.route(/\/api\/v1\/tickets$/, (r) => (r.request().method() === 'POST'
        ? json(r, 422, { codigo: 'DOCUMENTOS_REQUERIDOS', mensaje: 'Faltan documentos del titular.', detalles: { faltan: ['ine'] } })
        : r.fallback()))
      await page.goto('/entrar')
      await page.getByLabel('Usuario').fill(hacer === 'ficha' ? 'super.norte' : 'caja.norte')
      await page.getByLabel('Contraseña').fill(CONTRASENA)
      await page.getByRole('button', { name: /^Entrar/ }).click()
      await page.waitForURL('/')
      if (hacer === 'cobro') {
        await page.evaluate((b) => {
          const titular = { tipo: 'residente', nombre: b.d.nombre, celular: b.d.celular, tenencia: b.d.tenencia, unidadId: b.unidad.id }
          history.replaceState({ usr: { alta: { nombre: b.d.nombre, titular, vehiculos: [{ marcaModelo: 'Nissan Versa', placas: 'ABC-123-D' }], tags: [{ numero: '10000881', vehiculoIndice: 0 }], borrador: b } }, key: 'm', idx: 0 }, '', '/alta/cobrar')
        }, borrador)
        await page.reload()
        await page.locator('main h1').waitFor()
        await page.waitForTimeout(800)
        await page.getByRole('group', { name: /^Método/ }).getByRole('button', { name: 'Efectivo', exact: true }).click()
        await page.getByRole('button', { name: /^Confirmar/ }).last().click()
        await page.getByRole('button', { name: 'Volver a Documentos' }).first().waitFor()
      } else if (hacer === 'ficha') {
        await page.goto('/titular/maria/documentos')
        await page.getByRole('heading', { name: 'Adicionales (opcional) · 2 de 5' }).waitFor()
        await page.waitForTimeout(400)
      } else {
        await page.goto('/alta')
        await page.locator('main h1').waitFor()
        await page.waitForTimeout(600)
        if (typeof hacer === 'function') await hacer(page)
      }
      if (typeof hacer !== 'function') await page.evaluate(() => document.activeElement?.blur())
      await page.waitForTimeout(400)
      const r = await page.evaluate(() => ({
        desborde: [document.documentElement, document.querySelector('main')].map((e) => e.scrollWidth - e.clientWidth),
        chicos: innerWidth > 1200 ? [] : [...document.querySelectorAll('main button, main a, [role=toolbar] button, [aria-label="Atrás y Siguiente"] button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 43.5).map((b) => `${b.textContent.trim()} ${Math.round(b.getBoundingClientRect().height)}`),
      }))
      console.log(nombre, JSON.stringify(r))
      const crece = Math.max(0, await page.evaluate(() => Math.max(document.documentElement.scrollHeight - innerHeight, document.querySelector('main').scrollHeight - document.querySelector('main').clientHeight)))
      if (crece > 0 && typeof hacer !== 'function' && hacer !== 'cobro') { await page.setViewportSize({ width, height: height + crece }); await page.waitForTimeout(200) }
      await page.screenshot({ path: `docs/diseno/050/${nombre}.png` })
    } catch (e) { console.log('FALLO', nombre, String(e).slice(0, 500)); process.exitCode = 1 }
    await ctx.close()
  }
}
await navegador.close()
